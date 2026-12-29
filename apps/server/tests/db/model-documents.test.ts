import { describe, expect, it } from "vitest";
import { readEntityDescriptions } from "../../src/db/model-documents";

describe("ts-grm model JSDoc", () => {
  it("extracts property descriptions and excludes JSDoc tags", () => {
    const source = [
      "import { model, prop } from '@ts-grm/core';",
      "export const Candidate = model('Candidate', 'id', class {",
      "/** Applicant identifier.",
      " * @example 42",
      " */",
      "id = prop.i64();",
      "});",
    ].join("\n");

    expect(readEntityDescriptions(source).get("Candidate")?.get("id")).toBe(
      "Applicant identifier.",
    );
  });

  it("requires a JSDoc description for every persisted property", () => {
    const source = [
      "import { model, prop } from '@ts-grm/core';",
      "export const Candidate = model('Candidate', 'id', class {",
      "id = prop.i64();",
      "});",
    ].join("\n");

    expect(() => readEntityDescriptions(source, "candidate.ts")).toThrow(
      "candidate.ts: Candidate.id must have a JSDoc description",
    );
  });
});
