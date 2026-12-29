import { describe, expect, it } from "vitest";
import {
  createSchoolMappingReport,
  resolveChineseUndergraduateSchools,
  resolveUnitedStatesSchools,
  stratifySchoolReviewQueue,
  type SchoolRecord,
} from "../../src/data/school-resolver";

const usSchools: SchoolRecord[] = [
  { standardName: "Massachusetts Institute of Technology", rankBand: "Top 10", aliases: ["MIT"] },
  {
    standardName: "University of California, Berkeley",
    rankBand: "Top 11-20",
    aliases: ["Berkeley", "UCB"],
  },
  {
    standardName: "University of California, Los Angeles",
    rankBand: "Top 11-20",
    aliases: ["UCLA"],
  },
];

describe("school resolvers", () => {
  it("resolves exact, normalized, and alias names while leaving ambiguous and unmatched names unresolved", () => {
    const result = resolveUnitedStatesSchools(
      [
        "Massachusetts Institute of Technology",
        " massachusetts-institute of technology ",
        "MIT",
        "University of California",
        "Unknown College",
      ],
      usSchools,
    );

    expect(
      result.map(({ matchMethod, standardName, reviewStatus }) => ({
        matchMethod,
        standardName,
        reviewStatus,
      })),
    ).toEqual([
      {
        matchMethod: "exact",
        standardName: "Massachusetts Institute of Technology",
        reviewStatus: "matched",
      },
      {
        matchMethod: "normalized",
        standardName: "Massachusetts Institute of Technology",
        reviewStatus: "matched",
      },
      {
        matchMethod: "alias",
        standardName: "Massachusetts Institute of Technology",
        reviewStatus: "matched",
      },
      { matchMethod: "ambiguous", standardName: null, reviewStatus: "needs-review" },
      { matchMethod: "unmatched", standardName: null, reviewStatus: "needs-review" },
    ]);
    expect(result[3]?.candidates).toHaveLength(2);
  });

  it("resolves Chinese and English university names from the Chinese catalog", () => {
    const schools: SchoolRecord[] = [
      { standardName: "浙江大学", rankBand: "4", aliases: ["Zhejiang University", "ZJU"] },
      { standardName: "北京大学", rankBand: "2", aliases: ["Peking University", "PKU"] },
    ];
    const result = resolveChineseUndergraduateSchools(
      ["浙江大学", "zju", "Peking University"],
      schools,
    );

    expect(result.map(({ standardName, matchMethod }) => [standardName, matchMethod])).toEqual([
      ["浙江大学", "exact"],
      ["浙江大学", "alias"],
      ["北京大学", "alias"],
    ]);
  });

  it("reports coverage and selects a repeatable stratified manual review queue", () => {
    const rows = resolveUnitedStatesSchools(
      ["MIT", "Unknown", "University of California", "UCLA"],
      usSchools,
    );
    const report = createSchoolMappingReport(rows, 2);
    const firstQueue = stratifySchoolReviewQueue(rows, 3, 42);
    const secondQueue = stratifySchoolReviewQueue(rows, 3, 42);

    expect(report.coverage).toEqual({
      total: 4,
      matched: 2,
      needsReview: 2,
      rate: 0.5,
      uniqueNames: 4,
    });
    expect(report.topUnmatchedOrAmbiguous).toHaveLength(2);
    expect(firstQueue).toEqual(secondQueue);
    expect(firstQueue).toHaveLength(3);
    expect(firstQueue.every((row) => row.reviewDecision === null)).toBe(true);
  });

  it("does not use low-confidence fuzzy candidates as a resolved school", () => {
    const result = resolveUnitedStatesSchools(["Massachusets Tech"], usSchools);

    expect(result[0]).toMatchObject({ standardName: null, reviewStatus: "needs-review" });
    expect(result[0]?.confidence).toBeLessThan(0.8);
    expect(resolveUnitedStatesSchools(["Program@MIT"], usSchools)[0]).toMatchObject({
      standardName: null,
      reviewStatus: "needs-review",
      candidates: [{ standardName: "Massachusetts Institute of Technology" }],
    });
  });

  it("reports record-weighted coverage and ranks unresolved mappings by frequency", () => {
    const rows = resolveUnitedStatesSchools(["Unknown", "MIT"], usSchools).map((row) => ({
      ...row,
      sourceCount: row.rawName === "Unknown" ? 2 : 1,
    }));

    expect(createSchoolMappingReport(rows).coverage).toEqual({
      total: 3,
      matched: 1,
      needsReview: 2,
      rate: 1 / 3,
      uniqueNames: 2,
    });
    expect(createSchoolMappingReport(rows).topUnmatchedOrAmbiguous[0]?.rawName).toBe("Unknown");
  });
});
