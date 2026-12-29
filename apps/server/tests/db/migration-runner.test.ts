import { describe, expect, it } from "vitest";
import { applyMigrationBatch, type MigrationQuery } from "../../src/db/migration-runner";

describe("applyMigrationBatch", () => {
  it("applies pending migrations inside one transaction", async () => {
    const calls: Array<{ statement: string; values?: unknown[] }> = [];
    const query: MigrationQuery = async (statement, values) => {
      calls.push({ statement, values });
      return { rows: [] };
    };

    const applied = await applyMigrationBatch(query, [
      {
        version: "0001_initial_schema",
        name: "initial_schema",
        fileName: "0001_initial_schema.sql",
        content: "create table CANDIDATE(ID bigint);",
        checksum: "sum-1",
      },
    ]);

    expect(applied).toEqual(["0001_initial_schema"]);
    expect(calls[0]?.statement).toBe("begin");
    expect(calls.at(-1)?.statement).toBe("commit");
    expect(calls.some(({ statement }) => statement === "create table CANDIDATE(ID bigint);")).toBe(
      true,
    );
  });

  it("rolls back a migration with no SQL", async () => {
    const statements: string[] = [];
    const query: MigrationQuery = async (statement) => {
      statements.push(statement);
      return { rows: [] };
    };

    await expect(
      applyMigrationBatch(query, [
        {
          version: "0001_empty",
          name: "empty",
          fileName: "0001_empty.sql",
          content: "-- intentionally empty\n",
          checksum: "sum-1",
        },
      ]),
    ).rejects.toThrow("Migration contains no SQL statements: 0001_empty.sql");
    expect(statements.at(-1)).toBe("rollback");
  });
});
