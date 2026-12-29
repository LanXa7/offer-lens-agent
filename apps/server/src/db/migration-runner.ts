export type Migration = {
  version: string;
  name: string;
  fileName: string;
  content: string;
  checksum: string;
};

export type MigrationQuery = (
  statement: string,
  values?: unknown[],
) => Promise<{ rows: Array<{ version: string; checksum: string }> }>;

const lockKey = "offer-lens:schema-migrations";

export async function applyMigrationBatch(
  query: MigrationQuery,
  migrations: Migration[],
): Promise<string[]> {
  const applied: string[] = [];

  await query("begin");
  try {
    await query("select pg_advisory_xact_lock(hashtext($1))", [lockKey]);
    await query(`
      create table if not exists schema_migrations (
        version text primary key,
        name text not null,
        checksum text not null,
        applied_at timestamptz not null default now()
      )
    `);

    const result = await query("select version, checksum from schema_migrations");
    const recorded = new Map(result.rows.map((row) => [row.version, row.checksum]));
    const knownVersions = new Set(migrations.map((migration) => migration.version));

    for (const version of recorded.keys()) {
      if (!knownVersions.has(version)) {
        throw new Error(`Applied migration file is missing: ${version}`);
      }
    }

    for (const migration of migrations) {
      const priorChecksum = recorded.get(migration.version);

      if (priorChecksum) {
        if (priorChecksum !== migration.checksum) {
          throw new Error(`Applied migration was modified: ${migration.fileName}`);
        }
        continue;
      }

      const hasSql = migration.content
        .split("\n")
        .some((line) => line.trim() && !line.trim().startsWith("--"));
      if (!hasSql) {
        throw new Error(`Migration contains no SQL statements: ${migration.fileName}`);
      }

      await query(migration.content);
      await query("insert into schema_migrations (version, name, checksum) values ($1, $2, $3)", [
        migration.version,
        migration.name,
        migration.checksum,
      ]);
      applied.push(migration.version);
    }

    await query("commit");
    return applied;
  } catch (error) {
    await query("rollback");
    throw error;
  }
}
