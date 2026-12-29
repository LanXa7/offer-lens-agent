import { describe, expect, it } from "vitest";
import {
  checksum,
  isMigrationFile,
  normalizeMigrationName,
  removeTsGrmDropStatements,
} from "../../src/db/migration-utils";

describe("migration utilities", () => {
  it("normalizes names and accepts only versioned SQL files", () => {
    expect(normalizeMigrationName("Add Candidate Profile")).toBe("add_candidate_profile");
    expect(isMigrationFile("0001_initial_schema.sql")).toBe(true);
    expect(isMigrationFile("draft.sql")).toBe(false);
    expect(() => normalizeMigrationName("---")).toThrow(
      "Migration name must include letters or numbers",
    );
  });

  it("strips schema drops and computes a stable checksum", () => {
    const schema = "drop table if exists CANDIDATE;\n\ncreate table CANDIDATE(ID bigint);\n";
    expect(removeTsGrmDropStatements(schema)).toBe("create table CANDIDATE(ID bigint);\n");
    expect(checksum("select 1")).toBe(checksum("select 1"));
  });
});
