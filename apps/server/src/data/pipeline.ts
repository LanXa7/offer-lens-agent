import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

export const DATA_PROCESSING_VERSION = "1.0.0";
export const FREE_TEXT_FIELD = "additional_background_info";

export type ApplicationRecord = Record<string, unknown> & { id: number | string };

export interface FieldAudit {
  name: string;
  observedTypes: Record<string, number>;
  missingCount: number;
  emptyStringCount: number;
  uniqueCount: number;
  frequentValues: Array<{ value: unknown; count: number }>;
  anomalies: string[];
  constant: boolean;
  lowVariance: boolean;
}

export interface HistoricalApplicationAudit {
  recordCount: number;
  fieldCount: number;
  fields: FieldAudit[];
  validationAssertions: Array<{ name: string; passed: boolean; evidence: string }>;
}

export interface PrepareHistoricalApplicationsOptions {
  sourcePath: string;
  additionalSourcePaths?: string[];
  outputDirectory: string;
}

export interface PrepareHistoricalApplicationsResult {
  datasetVersion: string;
  audit: HistoricalApplicationAudit;
  recordCount: number;
}

function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

function valueType(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function isMissing(value: unknown): boolean {
  return value === null || value === undefined;
}

function displayValue(value: unknown): string {
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

export function auditHistoricalApplications(
  records: ApplicationRecord[],
): HistoricalApplicationAudit {
  if (records.length === 0)
    throw new Error("Historical application input must contain at least one record");
  const fieldNames = [...new Set(records.flatMap((record) => Object.keys(record)))].sort();
  const fields = fieldNames.map((name): FieldAudit => {
    const values = records.map((record) => record[name]);
    const typeCounts = new Map<string, number>();
    const valueCounts = new Map<string, { value: unknown; count: number }>();
    let missingCount = 0;
    let emptyStringCount = 0;
    for (const value of values) {
      if (isMissing(value)) missingCount += 1;
      if (value === "") emptyStringCount += 1;
      typeCounts.set(valueType(value), (typeCounts.get(valueType(value)) ?? 0) + 1);
      if (!isMissing(value) && value !== "") {
        const key = JSON.stringify(value);
        const current = valueCounts.get(key);
        valueCounts.set(key, { value, count: (current?.count ?? 0) + 1 });
      }
    }
    const frequentValues =
      name === FREE_TEXT_FIELD
        ? []
        : [...valueCounts.values()]
            .sort(
              (left, right) =>
                right.count - left.count ||
                displayValue(left.value).localeCompare(displayValue(right.value)),
            )
            .slice(0, 10);
    const anomalies: string[] = [];
    if (emptyStringCount > 0) anomalies.push(`${emptyStringCount} empty strings`);
    const nonNullTypes = [...typeCounts.keys()].filter((type) => type !== "null");
    if (nonNullTypes.length > 1)
      anomalies.push(`mixed non-null JSON types: ${nonNullTypes.sort().join(", ")}`);
    const nonMissingCount = records.length - missingCount;
    const uniqueCount = valueCounts.size;
    const constant = nonMissingCount > 0 && uniqueCount === 1;
    const lowVariance = nonMissingCount > 0 && uniqueCount <= 2;
    return {
      name,
      observedTypes: Object.fromEntries(
        [...typeCounts.entries()].sort(([left], [right]) => left.localeCompare(right)),
      ),
      missingCount,
      emptyStringCount,
      uniqueCount,
      frequentValues,
      anomalies,
      constant,
      lowVariance,
    };
  });
  const hasUniqueIds = new Set(records.map((record) => String(record.id))).size === records.length;
  const allIdsPresent = records.every(
    (record) => record.id !== null && record.id !== undefined && String(record.id) !== "",
  );
  const hasKnownResult = records.every(
    (record) =>
      typeof record.application_result === "string" && record.application_result.length > 0,
  );
  const hasYearValues = records.every(
    (record) => record.admission_year !== null && record.admission_year !== undefined,
  );
  const hasSerializableIds = records.every(
    (record) => typeof record.id === "string" || typeof record.id === "number",
  );
  const validationAssertions = [
    {
      name: "record IDs are present",
      passed: allIdsPresent,
      evidence: `${records.length - records.filter((record) => record.id === null || record.id === undefined || String(record.id) === "").length}/${records.length} present`,
    },
    {
      name: "record IDs are unique",
      passed: hasUniqueIds,
      evidence: `${new Set(records.map((record) => String(record.id))).size}/${records.length} unique`,
    },
    {
      name: "application result labels are present",
      passed: hasKnownResult,
      evidence: `${records.filter((record) => typeof record.application_result === "string" && record.application_result.length > 0).length}/${records.length} present`,
    },
    {
      name: "admission years are present",
      passed: hasYearValues,
      evidence: `${records.filter((record) => record.admission_year !== null && record.admission_year !== undefined).length}/${records.length} present`,
    },
    {
      name: "record IDs have a supported scalar type",
      passed: hasSerializableIds,
      evidence: hasSerializableIds
        ? "all IDs are strings or numbers"
        : "unsupported ID value found",
    },
  ];
  return { recordCount: records.length, fieldCount: fields.length, fields, validationAssertions };
}

function cleanRecord(record: ApplicationRecord): Record<string, unknown> {
  const cleaned = Object.fromEntries(
    Object.entries(record).filter(([key]) => key !== FREE_TEXT_FIELD),
  );
  if (typeof cleaned.id !== "string") cleaned.id = String(cleaned.id);
  return cleaned;
}

function serializeJsonl(records: ApplicationRecord[]): string {
  return records.map((record) => JSON.stringify(cleanRecord(record))).join("\n") + "\n";
}

export async function prepareHistoricalApplications(
  options: PrepareHistoricalApplicationsOptions,
): Promise<PrepareHistoricalApplicationsResult> {
  const sourceBytes = await readFile(options.sourcePath);
  const sourceHash = sha256(sourceBytes);
  const additionalSourceFiles = await Promise.all(
    (options.additionalSourcePaths ?? []).map(async (path) => ({
      name: basename(path),
      sha256: sha256(await readFile(path)),
    })),
  );
  let parsed: unknown;
  try {
    parsed = JSON.parse(sourceBytes.toString("utf8"));
  } catch (error) {
    throw new Error(`Cannot parse ${options.sourcePath} as JSON`, { cause: error });
  }
  if (
    !Array.isArray(parsed) ||
    parsed.some((record) => record === null || typeof record !== "object" || Array.isArray(record))
  ) {
    throw new Error(`Expected ${options.sourcePath} to contain an array of application records`);
  }
  const records = parsed as ApplicationRecord[];
  if (records.some((record) => record.id === null || record.id === undefined)) {
    throw new Error("Every historical application record must have an id");
  }
  const audit = auditHistoricalApplications(records);
  const dataset = serializeJsonl(records);
  const publicRecordsOmitFreeText = !dataset.includes(`"${FREE_TEXT_FIELD}"`);
  audit.validationAssertions.push({
    name: "public records omit free text",
    passed: publicRecordsOmitFreeText,
    evidence: publicRecordsOmitFreeText
      ? "field excluded from every output record"
      : "field found in output",
  });
  const datasetHash = sha256(dataset);
  const auditJson = `${JSON.stringify(audit, null, 2)}\n`;
  const sourceFiles = [
    { name: basename(options.sourcePath), sha256: sourceHash },
    ...additionalSourceFiles,
  ];
  const sourceFingerprint = sha256(JSON.stringify(sourceFiles));
  const datasetVersion = sha256(`${DATA_PROCESSING_VERSION}:${sourceFingerprint}:${datasetHash}`);
  const manifest = {
    datasetVersion,
    processingVersion: DATA_PROCESSING_VERSION,
    recordCount: records.length,
    sourceFiles,
    artifacts: {
      "historical-applications.jsonl": { sha256: datasetHash, containsFreeText: false },
      "audit-report.json": { sha256: sha256(auditJson), containsFreeText: false },
    },
  };
  await mkdir(options.outputDirectory, { recursive: true });
  const outputs = [
    ["historical-applications.jsonl", dataset],
    ["audit-report.json", auditJson],
    ["manifest.json", `${JSON.stringify(manifest, null, 2)}\n`],
  ] as const;
  for (const [name, contents] of outputs) {
    const temporaryPath = join(options.outputDirectory, `.${name}.tmp`);
    await writeFile(temporaryPath, contents, { encoding: "utf8", mode: 0o600 });
    await rename(temporaryPath, join(options.outputDirectory, name));
  }
  return { datasetVersion, audit, recordCount: records.length };
}
