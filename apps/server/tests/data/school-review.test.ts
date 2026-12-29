import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  createReviewCsvIfMissing,
  createSchoolReviewCsvTemplate,
  validateSchoolReviewCsv,
  type SchoolReviewQueue,
} from "../../src/data/school-review";

const queue: SchoolReviewQueue = {
  requiredHumanReviews: 3,
  verifiedCount: 0,
  decisionFormat: { allowedValues: ["correct", "incorrect", "ambiguous", "out-of-catalog"] },
  items: [
    {
      reviewId: "review-001",
      resolver: "united-states",
      rawName: "MIT",
      standardName: "Massachusetts Institute of Technology",
      rankBand: "Top 10",
      matchMethod: "alias",
      confidence: 0.95,
      candidates: [
        {
          standardName: "Massachusetts Institute of Technology",
          rankBand: "Top 10",
          confidence: 0.95,
        },
      ],
    },
    {
      reviewId: "review-002",
      resolver: "united-states",
      rawName: "Massachusets Tech",
      standardName: null,
      rankBand: null,
      matchMethod: "unmatched",
      confidence: 0.72,
      candidates: [
        {
          standardName: "Massachusetts Institute of Technology",
          rankBand: "Top 10",
          confidence: 0.72,
        },
      ],
    },
    {
      reviewId: "review-003",
      resolver: "chinese-undergraduate",
      rawName: "University of California",
      standardName: null,
      rankBand: null,
      matchMethod: "ambiguous",
      confidence: 0.5,
      candidates: [
        { standardName: "California Institute of Technology", rankBand: "Top 10", confidence: 0.5 },
        {
          standardName: "University of California, Berkeley",
          rankBand: "Top 11-20",
          confidence: 0.5,
        },
      ],
    },
    {
      reviewId: "review-004",
      resolver: "chinese-undergraduate",
      rawName: "University of Oregon",
      standardName: null,
      rankBand: null,
      matchMethod: "unmatched",
      confidence: 0,
      candidates: [],
    },
  ],
};
const header =
  "reviewId,resolver,rawName,proposedStandardName,proposedRankBand,matchMethod,confidence,candidateSummary,decision,correctedStandardName,notes,reviewer,reviewedAt";

function csvCell(value: string): string {
  return /[,"\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
}

function decisionRow(
  reviewId: string,
  decision: string,
  correctedStandardName: string,
  notes: string,
  reviewer: string,
  reviewedAt: string,
): string {
  const values = [
    reviewId,
    "edited-resolver",
    "edited raw name",
    "Edited proposal",
    "Edited rank",
    "edited-method",
    "0",
    "Edited candidates",
    decision,
    correctedStandardName,
    notes,
    reviewer,
    reviewedAt,
  ];
  return values.map(csvCell).join(",");
}

describe("school review decisions", () => {
  it("creates one self-contained editable row for every review queue item", () => {
    const template = createSchoolReviewCsvTemplate(queue);

    expect(template.split("\n")[0]).toBe(header);
    expect(template).toContain(
      "review-001,united-states,MIT,Massachusetts Institute of Technology,Top 10,alias,0.95",
    );
    expect(template).toContain(
      '"California Institute of Technology (Top 10, 50%); University of California, Berkeley (Top 11-20, 50%)"',
    );
    expect(template.split("\n")).toHaveLength(6);
  });

  it("counts completed decisions using the queue and ignores edited context columns", () => {
    const csv = [
      header,
      decisionRow(
        "review-001",
        "correct",
        "",
        "Confirmed,\nstandard name",
        "Ada",
        "2026-12-29T10:00:00Z",
      ),
      decisionRow(
        "review-002",
        "incorrect",
        "Massachusetts Institute of Technology",
        "Alias typo",
        "Ada",
        "2026-12-29T10:01:00Z",
      ),
      decisionRow("review-003", "ambiguous", "", "", "Ada", "2026-12-29T10:02:00Z"),
      decisionRow(
        "review-004",
        "out-of-catalog",
        "",
        "Foreign school outside the Soft科 list",
        "Ada",
        "2026-12-29T10:03:00Z",
      ),
    ].join("\n");

    const report = validateSchoolReviewCsv(queue, csv, ["Massachusetts Institute of Technology"]);

    expect(report).toMatchObject({ verifiedCount: 4, pendingCount: 0, invalidCount: 0 });
    expect(report.decisionCounts).toEqual({
      correct: 1,
      incorrect: 1,
      ambiguous: 1,
      "out-of-catalog": 1,
    });
  });

  it("rejects unknown decisions, invalid corrections, and missing reviewer timestamps", () => {
    const csv = [
      header,
      decisionRow("review-001", "maybe", "", "", "", ""),
      decisionRow(
        "review-002",
        "incorrect",
        "Made Up University",
        "",
        "Ada",
        "2026-12-29T10:01:00Z",
      ),
      decisionRow("review-003", "ambiguous", "", "", "", ""),
    ].join("\n");

    const report = validateSchoolReviewCsv(queue, csv, ["Massachusetts Institute of Technology"]);

    expect(report).toMatchObject({ verifiedCount: 0, pendingCount: 4, invalidCount: 3 });
    expect(report.errors).toHaveLength(4);
  });

  it("does not count a queue item with duplicate decision rows as verified", () => {
    const row = decisionRow("review-001", "correct", "", "", "Ada", "2026-12-29T10:00:00Z");
    const csv = [header, row, row].join("\n");

    const report = validateSchoolReviewCsv(queue, csv, ["Massachusetts Institute of Technology"]);

    expect(report).toMatchObject({ verifiedCount: 0, pendingCount: 4, invalidCount: 1 });
  });

  it("requires an out-of-catalog decision to leave correctedStandardName empty", () => {
    const csv = [
      header,
      decisionRow(
        "review-004",
        "out-of-catalog",
        "Massachusetts Institute of Technology",
        "Outside Soft科 catalog",
        "Ada",
        "2026-12-29T10:04:00Z",
      ),
    ].join("\n");

    const report = validateSchoolReviewCsv(queue, csv, ["Massachusetts Institute of Technology"]);

    expect(report).toMatchObject({ verifiedCount: 0, pendingCount: 4, invalidCount: 1 });
    expect(report.errors[0]?.message).toContain("out-of-catalog");
  });

  it("migrates an existing decision CSV while preserving reviewer-entered values", async () => {
    const directory = await mkdtemp(join(tmpdir(), "offer-lens-school-review-"));
    const queuePath = join(directory, "school-review-queue.json");
    const csvPath = join(directory, "school-review-decisions.csv");
    try {
      await writeFile(queuePath, JSON.stringify(queue));
      await writeFile(
        csvPath,
        "reviewId,decision,correctedStandardName,notes,reviewer,reviewedAt\n" +
          "review-001,correct,,,Ada,2026-12-29T10:00:00Z\n",
      );

      await createReviewCsvIfMissing(queuePath);
      const migrated = await readFile(csvPath, "utf8");

      expect(migrated.split("\n")[0]).toBe(header);
      expect(migrated).toContain(
        "review-001,united-states,MIT,Massachusetts Institute of Technology,Top 10,alias,0.95",
      );
      expect(migrated).toContain(",correct,,,Ada,2026-12-29T10:00:00Z");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
