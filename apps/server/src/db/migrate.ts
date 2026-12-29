import { basename, join } from "node:path";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { pool } from "./index";
import { createSchemaWithComments } from "./column-comments";
import { applyMigrationBatch, type Migration } from "./migration-runner";
import {
  checksum,
  isMigrationFile,
  normalizeMigrationName,
  removeTsGrmDropStatements,
} from "./migration-utils";

const migrationsDirectory = join(import.meta.dir, "migrations");

async function loadMigrations(): Promise<Migration[]> {
  await mkdir(migrationsDirectory, { recursive: true });
  const fileNames = (await readdir(migrationsDirectory)).filter(isMigrationFile).sort();

  return Promise.all(
    fileNames.map(async (fileName) => {
      const content = await readFile(join(migrationsDirectory, fileName), "utf8");
      const version = basename(fileName, ".sql");
      const [, name] = version.match(/^\d+_(.+)$/) ?? [];
      if (!name) {
        throw new Error(`Invalid migration file name: ${fileName}`);
      }

      return { version, name, fileName, content, checksum: checksum(content) };
    }),
  );
}

export async function generateMigration(name = "migration"): Promise<string> {
  await mkdir(migrationsDirectory, { recursive: true });
  const fileNames = (await readdir(migrationsDirectory)).filter(isMigrationFile).sort();
  const nextVersion = String(
    fileNames.reduce((max, fileName) => {
      const version = Number.parseInt(fileName.split("_")[0], 10);
      return Math.max(max, version);
    }, 0) + 1,
  ).padStart(4, "0");
  const fileName = `${nextVersion}_${normalizeMigrationName(name)}.sql`;
  const path = join(migrationsDirectory, fileName);
  const { schema, comments } = await createSchemaWithComments();
  const header =
    fileNames.length === 0
      ? "-- Generated from ts-grm schema. Review before applying.\n"
      : "-- Review and add PostgreSQL statements.\n";
  const schemaSql = fileNames.length === 0 ? removeTsGrmDropStatements(schema.toString()) : "";
  const content = [header + schemaSql, ...comments].filter(Boolean).join("\n").concat("\n");

  await writeFile(path, content, { flag: "wx" });
  return path;
}

export async function printSchema(): Promise<string> {
  const { schema, comments } = await createSchemaWithComments();
  return [schema.toString(), ...comments].filter(Boolean).join("\n");
}

export async function applyMigrations(): Promise<string[]> {
  const migrations = await loadMigrations();
  const client = await pool.connect();

  try {
    return await applyMigrationBatch(async (statement, values) => {
      const result = await client.query(statement, values as unknown[] | undefined);
      return { rows: result.rows as Array<{ version: string; checksum: string }> };
    }, migrations);
  } finally {
    client.release();
  }
}

export async function migrationStatus(): Promise<{ applied: string[]; pending: string[] }> {
  const migrations = await loadMigrations();
  const table = await pool.query<{ exists: boolean }>(
    "select to_regclass('public.schema_migrations') is not null as exists",
  );
  if (!table.rows[0]?.exists) {
    return { applied: [], pending: migrations.map((migration) => migration.version) };
  }

  const result = await pool.query<{ version: string; checksum: string }>(
    "select version, checksum from schema_migrations",
  );
  const recorded = new Map(result.rows.map((row) => [row.version, row.checksum]));
  const knownVersions = new Set(migrations.map((migration) => migration.version));
  const applied: string[] = [];
  const pending: string[] = [];

  for (const version of recorded.keys()) {
    if (!knownVersions.has(version)) {
      throw new Error(`Applied migration file is missing: ${version}`);
    }
  }

  for (const migration of migrations) {
    const priorChecksum = recorded.get(migration.version);
    if (priorChecksum && priorChecksum !== migration.checksum) {
      throw new Error(`Applied migration was modified: ${migration.fileName}`);
    }
    (priorChecksum ? applied : pending).push(migration.version);
  }

  return { applied, pending };
}

async function runCli() {
  const command = Bun.argv[2] ?? "status";

  if (command === "generate") {
    const nameIndex = Bun.argv.indexOf("--name");
    const path = await generateMigration(nameIndex === -1 ? "migration" : Bun.argv[nameIndex + 1]);
    console.info(`Generated migration: ${path}`);
    return;
  }

  if (command === "apply") {
    const applied = await applyMigrations();
    console.info(applied.length ? `Applied: ${applied.join(", ")}` : "No pending migrations.");
    return;
  }

  if (command === "status") {
    const status = await migrationStatus();
    console.info(`Applied: ${status.applied.join(", ") || "none"}`);
    console.info(`Pending: ${status.pending.join(", ") || "none"}`);
    return;
  }

  if (command === "print") {
    console.info(await printSchema());
    return;
  }

  throw new Error(`Unknown database command: ${command}`);
}

if (import.meta.main) {
  runCli()
    .catch((error) => {
      console.error("Database migration failed.");
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
