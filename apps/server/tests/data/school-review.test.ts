import { describe, expect, it } from "vitest";
import {
  createSchoolReviewCsvTemplate,
  validateSchoolReviewCsv,
  type SchoolReviewQueue,
} from "../../src/data/school-review";

const queue: SchoolReviewQueue = {
  requiredHumanReviews: 3,
  verifiedCount: 0,
  decisionFormat: { allowedValues: ["correct", "incorrect", "ambiguous"] },
  items: [
    {
      reviewId: "review-001",
      standardName: "Massachusetts Institute of Technology",
    },
    { reviewId: "review-002", standardName: null },
    { reviewId: "review-003", standardName: null },
  ],
};

describe("school review decisions", () => {
  it("creates one editable decision row for each review queue item", () => {
    expect(createSchoolReviewCsvTemplate(queue)).toBe(
      "reviewId,decision,correctedStandardName,notes,reviewer,reviewedAt\n" +
        "review-001,,,,,\nreview-002,,,,,\nreview-003,,,,,\n",
    );
  });

  it("counts completed correct, incorrect, and ambiguous decisions after validating required fields", () => {
    const csv = [
      "reviewId,decision,correctedStandardName,notes,reviewer,reviewedAt",
      '"review-001",correct,,"Confirmed,\nstandard name",Ada,2026-12-29T10:00:00Z',
      "review-002,incorrect,Massachusetts Institute of Technology,Alias typo,Ada,2026-12-29T10:01:00Z",
      "review-003,ambiguous,,,Ada,2026-12-29T10:02:00Z",
    ].join("\n");

    const report = validateSchoolReviewCsv(queue, csv, ["Massachusetts Institute of Technology"]);

    expect(report).toMatchObject({ verifiedCount: 3, pendingCount: 0, invalidCount: 0 });
    expect(report.decisionCounts).toEqual({ correct: 1, incorrect: 1, ambiguous: 1 });
  });

  it("rejects unknown decisions, invalid corrections, and missing reviewer timestamps", () => {
    const csv = [
      "reviewId,decision,correctedStandardName,notes,reviewer,reviewedAt",
      "review-001,maybe,,,,",
      "review-002,incorrect,Made Up University,,Ada,2026-12-29T10:01:00Z",
      "review-003,ambiguous,,,,",
    ].join("\n");

    const report = validateSchoolReviewCsv(queue, csv, ["Massachusetts Institute of Technology"]);

    expect(report).toMatchObject({ verifiedCount: 0, pendingCount: 3, invalidCount: 3 });
    expect(report.errors).toHaveLength(4);
  });

  it("does not count a queue item with duplicate decision rows as verified", () => {
    const row = "review-001,correct,,,Ada,2026-12-29T10:00:00Z";
    const csv = [
      "reviewId,decision,correctedStandardName,notes,reviewer,reviewedAt",
      row,
      row,
    ].join("\n");

    const report = validateSchoolReviewCsv(queue, csv, ["Massachusetts Institute of Technology"]);

    expect(report).toMatchObject({ verifiedCount: 0, pendingCount: 3, invalidCount: 1 });
  });
});
