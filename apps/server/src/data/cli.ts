import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { importHistoricalApplications } from "./importer";
import { prepareHistoricalApplications } from "./pipeline";
import { loadSchoolStandardNames, prepareSchoolMappings } from "./school-resolver";
import { createReviewCsvIfMissing, validateSchoolReviewCsv } from "./school-review";

const command = process.argv[2];
const repositoryRoot = resolve(import.meta.dir, "../../../..");
const sourcePath = resolve(repositoryRoot, "data/application_details.json");
const additionalSourcePaths = [
  resolve(repositoryRoot, "data/school_rank.json"),
  resolve(repositoryRoot, "data/软科总榜单.csv"),
];
const outputDirectory = resolve(repositoryRoot, "data/derived");

if (
  command !== "prepare" &&
  command !== "import" &&
  command !== "resolve-schools" &&
  command !== "validate-school-reviews"
) {
  console.error(
    "Usage: bun run --cwd apps/server data:prepare|data:import|data:resolve-schools|data:validate-school-reviews",
  );
  process.exitCode = 2;
} else {
  try {
    if (command === "prepare") {
      const result = await prepareHistoricalApplications({
        sourcePath,
        additionalSourcePaths,
        outputDirectory,
      });
      console.log(`Prepared ${result.recordCount} HistoricalApplicationRecord rows`);
      console.log(`Dataset version ${result.datasetVersion}`);
      console.log(`Audit fields ${result.audit.fieldCount}`);
      const failures = result.audit.validationAssertions.filter((assertion) => !assertion.passed);
      if (failures.length > 0) {
        console.error(`Validation failures: ${failures.map((failure) => failure.name).join(", ")}`);
        process.exitCode = 1;
      }
    } else if (command === "resolve-schools") {
      const result = await prepareSchoolMappings({
        applicationPath: sourcePath,
        unitedStatesRankPath: additionalSourcePaths[0]!,
        chineseRankPath: additionalSourcePaths[1]!,
        outputDirectory,
      });
      console.log(`Resolved ${result.unitedStatesCount} United States school names`);
      console.log(`Resolved ${result.chineseCount} Chinese undergraduate school names`);
      console.log(
        "Wrote mapping, coverage, manifest, and stratified manual review queue under data/derived",
      );
      const csvPath = await createReviewCsvIfMissing(
        resolve(outputDirectory, "school-review-queue.json"),
      );
      console.log(`Editable review decisions ${csvPath}`);
    } else if (command === "validate-school-reviews") {
      const queuePath = resolve(outputDirectory, "school-review-queue.json");
      const csvPath = await createReviewCsvIfMissing(queuePath);
      const [queueJson, csv, knownStandardNames] = await Promise.all([
        readFile(queuePath, "utf8"),
        readFile(csvPath, "utf8"),
        loadSchoolStandardNames(additionalSourcePaths[0]!, additionalSourcePaths[1]!),
      ]);
      const queue = JSON.parse(queueJson);
      const report = validateSchoolReviewCsv(queue, csv, knownStandardNames);
      await writeFile(
        resolve(outputDirectory, "school-review-validation-report.json"),
        `${JSON.stringify(report, null, 2)}\n`,
        { encoding: "utf8", mode: 0o600 },
      );
      console.log(
        `Verified ${report.verifiedCount}/${report.requiredHumanReviews} required school reviews`,
      );
      console.log(`Pending ${report.pendingCount}; invalid entries ${report.invalidCount}`);
      if (report.invalidCount > 0) process.exitCode = 1;
    } else {
      const connectionString = process.env.DATABASE_URL;
      if (!connectionString)
        throw new Error("DATABASE_URL must be set before importing historical applications");
      const { Pool } = await import("pg");
      const manifest = JSON.parse(
        await readFile(resolve(outputDirectory, "manifest.json"), "utf8"),
      ) as {
        datasetVersion: string;
        recordCount: number;
        artifacts: { "historical-applications.jsonl": { sha256: string } };
      };
      const dataset = await readFile(
        resolve(outputDirectory, "historical-applications.jsonl"),
        "utf8",
      );
      const datasetHash = createHash("sha256").update(dataset).digest("hex");
      if (datasetHash !== manifest.artifacts["historical-applications.jsonl"].sha256) {
        throw new Error("Prepared dataset hash does not match manifest");
      }
      const records = dataset
        .trimEnd()
        .split("\n")
        .map((line) => JSON.parse(line));
      if (records.length !== manifest.recordCount)
        throw new Error("Prepared dataset record count does not match manifest");
      const pool = new Pool({ connectionString });
      try {
        const result = await importHistoricalApplications(pool, manifest.datasetVersion, records);
        console.log(`Imported ${result.recordCount} HistoricalApplicationRecord rows`);
        console.log(`Dataset version ${result.datasetVersion}`);
      } finally {
        await pool.end();
      }
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
