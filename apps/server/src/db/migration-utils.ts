import { createHash } from "node:crypto";

export function checksum(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

export function removeTsGrmDropStatements(schemaSql: string): string {
  return schemaSql
    .replace(/^\s*drop table if exists [^;]+;\s*$/gim, "")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .concat("\n");
}

export function isMigrationFile(fileName: string): boolean {
  return /^\d{4,}_[a-z0-9][a-z0-9_-]*\.sql$/.test(fileName);
}

export function normalizeMigrationName(name: string): string {
  const normalized = name
    .replace(/[^a-z0-9_-]+/gi, "_")
    .replace(/^[_-]+|[_-]+$/g, "")
    .toLowerCase();

  if (!normalized) {
    throw new Error("Migration name must include letters or numbers");
  }

  return normalized;
}
