import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

describe("AccountModelConfig schema mapping", () => {
  it("uses migration version 0004 after the historical-data migration", async () => {
    const migrationDirectory = new URL("../../src/db/migrations/", import.meta.url);
    const files = await readdir(migrationDirectory);

    expect(files).toContain("0002_historical_application_record.sql");
    expect(files).toContain("0004_account_model_config.sql");
    expect(files).not.toContain("0002_account_model_config.sql");
  });

  it("enforces one config per account and cascades account deletion through its FK", () => {
    const serverDirectory = fileURLToPath(new URL("../../", import.meta.url));
    const schemaSql = execFileSync("bun", ["src/db/migrate.ts", "print"], {
      cwd: serverDirectory,
      encoding: "utf8",
      env: {
        PATH: process.env.PATH ?? "",
        DATABASE_URL: "postgres://schema-test:unused@localhost:5432/unused",
      },
    });

    expect(schemaSql).toContain("create table ACCOUNT_MODEL_CONFIG");
    expect(schemaSql).toMatch(/unique\(ACCOUNT_ID\)/);
    expect(schemaSql).toMatch(
      /foreign key\(ACCOUNT_ID\)[\s\S]*references ACCOUNT\(ID\)[\s\S]*on delete cascade/i,
    );
  });
});
