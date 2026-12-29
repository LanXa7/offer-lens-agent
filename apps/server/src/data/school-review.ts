import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

export interface SchoolReviewQueue {
  requiredHumanReviews: number;
  verifiedCount: number;
  decisionFormat: { allowedValues: string[] };
  items: Array<{
    reviewId: string;
    resolver: string;
    rawName: string;
    standardName: string | null;
    rankBand: string | null;
    matchMethod: string;
    confidence: number;
    candidates: Array<{ standardName: string; rankBand: string; confidence: number }>;
  }>;
}

export interface SchoolReviewDecision {
  reviewId: string;
  resolver: string;
  rawName: string;
  proposedStandardName: string;
  proposedRankBand: string;
  matchMethod: string;
  confidence: string;
  candidateSummary: string;
  decision: string;
  correctedStandardName: string;
  notes: string;
  reviewer: string;
  reviewedAt: string;
}

const columns = [
  "reviewId",
  "resolver",
  "rawName",
  "proposedStandardName",
  "proposedRankBand",
  "matchMethod",
  "confidence",
  "candidateSummary",
  "decision",
  "correctedStandardName",
  "notes",
  "reviewer",
  "reviewedAt",
] as const;
const legacyColumns = [
  "reviewId",
  "decision",
  "correctedStandardName",
  "notes",
  "reviewer",
  "reviewedAt",
] as const;

function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let fields: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index]!;
    if (character === '"' && csv[index + 1] === '"' && quoted) {
      value += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      fields.push(value);
      value = "";
    } else if ((character === "\r" || character === "\n") && !quoted) {
      fields.push(value);
      rows.push(fields);
      fields = [];
      value = "";
      if (character === "\r" && csv[index + 1] === "\n") index += 1;
    } else {
      value += character;
    }
  }
  if (quoted) throw new Error("Review CSV contains an unterminated quoted field");
  if (value || fields.length > 0) {
    fields.push(value);
    rows.push(fields);
  }
  return rows;
}

function parseCsv(csv: string): SchoolReviewDecision[] {
  const rows = parseCsvRows(csv.replace(/^\uFEFF/, "")).filter((row) =>
    row.some((value) => value.trim() !== ""),
  );
  if (rows.length === 0) throw new Error("Review CSV is empty");
  const header = rows.shift()!;
  if (
    header.length !== columns.length ||
    columns.some((column, index) => header[index] !== column)
  ) {
    throw new Error(`Review CSV header must be ${columns.join(",")}`);
  }
  return rows.map((values, index) => {
    if (values.length !== columns.length)
      throw new Error(
        `Review CSV row ${index + 2} has ${values.length} fields, expected ${columns.length}`,
      );
    return Object.fromEntries(
      columns.map((column, columnIndex) => [column, values[columnIndex]!.trim()]),
    ) as unknown as SchoolReviewDecision;
  });
}

function escapeCsv(value: string): string {
  return /[\",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function createSchoolReviewCsvTemplate(
  queue: SchoolReviewQueue,
  decisions = new Map<string, Partial<SchoolReviewDecision>>(),
): string {
  const header = columns.join(",");
  const rows = queue.items.map((item) => {
    const decision = decisions.get(item.reviewId);
    const candidateSummary = item.candidates
      .map(
        (candidate) =>
          candidate.standardName +
          " (" +
          candidate.rankBand +
          ", " +
          Math.round(candidate.confidence * 100) +
          "%)",
      )
      .join("; ");
    return [
      item.reviewId,
      item.resolver,
      item.rawName,
      item.standardName ?? "",
      item.rankBand ?? "",
      item.matchMethod,
      String(item.confidence),
      candidateSummary,
      decision?.decision ?? "",
      decision?.correctedStandardName ?? "",
      decision?.notes ?? "",
      decision?.reviewer ?? "",
      decision?.reviewedAt ?? "",
    ]
      .map(escapeCsv)
      .join(",");
  });
  return `${[header, ...rows].join("\n")}\n`;
}

export function validateSchoolReviewCsv(
  queue: SchoolReviewQueue,
  csv: string,
  knownStandardNames: string[],
) {
  const decisions = parseCsv(csv);
  const queueById = new Map(queue.items.map((item) => [item.reviewId, item]));
  const knownNames = new Set(knownStandardNames);
  const seenIds = new Set<string>();
  const errors: Array<{ reviewId: string; message: string }> = [];
  const validDecisions: SchoolReviewDecision[] = [];
  for (const row of decisions) {
    const issue = (message: string) =>
      errors.push({ reviewId: row.reviewId || "(missing)", message });
    if (!queueById.has(row.reviewId)) {
      issue("Review ID does not exist in the current queue");
      continue;
    }
    if (seenIds.has(row.reviewId)) {
      issue("Review ID appears more than once");
      continue;
    }
    seenIds.add(row.reviewId);
    if (
      !row.decision &&
      !row.correctedStandardName &&
      !row.notes &&
      !row.reviewer &&
      !row.reviewedAt
    )
      continue;
    if (!queue.decisionFormat.allowedValues.includes(row.decision)) {
      issue(`Decision must be one of ${queue.decisionFormat.allowedValues.join(", ")}`);
      continue;
    }
    if (!row.reviewer) issue("Reviewer is required");
    if (
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(row.reviewedAt) ||
      Number.isNaN(Date.parse(row.reviewedAt))
    ) {
      issue("reviewedAt must be a valid ISO-8601 UTC timestamp");
    }
    if (row.decision === "correct") {
      if (!queueById.get(row.reviewId)!.standardName)
        issue("A correct decision requires an existing standard mapping");
      if (row.correctedStandardName)
        issue("Leave correctedStandardName empty for a correct decision");
    }
    if (row.decision === "incorrect") {
      if (!row.correctedStandardName) issue("An incorrect decision requires correctedStandardName");
      else if (!knownNames.has(row.correctedStandardName))
        issue("correctedStandardName must match a known standard school name");
    }
    if (row.decision === "ambiguous" && row.correctedStandardName) {
      issue("Leave correctedStandardName empty for an ambiguous decision");
    }
    if (row.decision === "out-of-catalog" && row.correctedStandardName) {
      issue("Leave correctedStandardName empty for an out-of-catalog decision");
    }
    const rowErrors = errors.filter((error) => error.reviewId === row.reviewId);
    if (rowErrors.length === 0) validDecisions.push(row);
  }
  const invalidReviewIds = new Set(errors.map((error) => error.reviewId));
  const verifiedDecisions = validDecisions.filter((row) => !invalidReviewIds.has(row.reviewId));
  const decisionCounts = { correct: 0, incorrect: 0, ambiguous: 0, "out-of-catalog": 0 };
  for (const row of verifiedDecisions) {
    decisionCounts[row.decision as keyof typeof decisionCounts] += 1;
  }
  const verifiedCount = verifiedDecisions.length;
  return {
    requiredHumanReviews: queue.requiredHumanReviews,
    queueSize: queue.items.length,
    verifiedCount,
    pendingCount: Math.max(queue.items.length - verifiedCount, 0),
    invalidCount: invalidReviewIds.size,
    decisionCounts,
    errors,
  };
}

export async function createReviewCsvIfMissing(queuePath: string): Promise<string> {
  const outputDirectory = join(queuePath, "..");
  const csvPath = join(outputDirectory, "school-review-decisions.csv");
  const queue = JSON.parse(await readFile(queuePath, "utf8")) as SchoolReviewQueue;
  try {
    const existingCsv = await readFile(csvPath, "utf8");
    const rows = parseCsvRows(existingCsv.replace(/^\uFEFF/, "")).filter((row) =>
      row.some((value) => value.trim() !== ""),
    );
    if (rows.length === 0) throw new Error("School review CSV is empty");
    const header = rows.shift()!;
    if (
      header.length === columns.length &&
      columns.every((column, index) => header[index] === column)
    ) {
      return csvPath;
    }
    if (
      header.length !== legacyColumns.length ||
      legacyColumns.some((column, index) => header[index] !== column)
    ) {
      throw new Error(
        "School review CSV has an unsupported header. Restore the generated template before continuing.",
      );
    }
    const queueIds = new Set(queue.items.map((item) => item.reviewId));
    const decisions = new Map<string, Partial<SchoolReviewDecision>>();
    for (const [index, values] of rows.entries()) {
      if (values.length !== legacyColumns.length) {
        throw new Error(
          "Legacy school review CSV row " + (index + 2) + " has an unexpected field count",
        );
      }
      const [reviewId, decision, correctedStandardName, notes, reviewer, reviewedAt] = values;
      if (!queueIds.has(reviewId!))
        throw new Error("Legacy school review CSV contains unknown review ID " + reviewId);
      if (decisions.has(reviewId!))
        throw new Error("Legacy school review CSV contains duplicate review ID " + reviewId);
      decisions.set(reviewId!, { decision, correctedStandardName, notes, reviewer, reviewedAt });
    }
    const temporaryPath = csvPath + ".tmp";
    await writeFile(temporaryPath, createSchoolReviewCsvTemplate(queue, decisions), {
      encoding: "utf8",
      mode: 0o600,
    });
    await rename(temporaryPath, csvPath);
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
    await writeFile(csvPath, createSchoolReviewCsvTemplate(queue), {
      encoding: "utf8",
      mode: 0o600,
      flag: "wx",
    });
  }
  return csvPath;
}
