import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { prepareHistoricalApplications } from "../../src/data/pipeline";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("prepareHistoricalApplications", () => {
  it("writes a deterministic versioned dataset and audit without public free text", async () => {
    const directory = await mkdtemp(join(tmpdir(), "offer-lens-data-"));
    temporaryDirectories.push(directory);
    const sourcePath = join(directory, "source.json");
    const outputDirectory = join(directory, "derived");
    await writeFile(
      sourcePath,
      JSON.stringify([
        {
          id: 1,
          application_result: "Admit",
          admission_year: "2022",
          school_name: "MIT",
          additional_background_info: "private note",
        },
        {
          id: 2,
          application_result: "Waiting",
          admission_year: "2022",
          school_name: "MIT",
          additional_background_info: null,
        },
      ]),
    );

    const first = await prepareHistoricalApplications({ sourcePath, outputDirectory });
    const firstDataset = await readFile(
      join(outputDirectory, "historical-applications.jsonl"),
      "utf8",
    );
    const firstManifest = await readFile(join(outputDirectory, "manifest.json"), "utf8");
    const second = await prepareHistoricalApplications({ sourcePath, outputDirectory });

    expect(first.datasetVersion).toMatch(/^[a-f0-9]{64}$/);
    expect(second.datasetVersion).toBe(first.datasetVersion);
    expect(await readFile(join(outputDirectory, "historical-applications.jsonl"), "utf8")).toBe(
      firstDataset,
    );
    expect(await readFile(join(outputDirectory, "manifest.json"), "utf8")).toBe(firstManifest);
    expect(firstDataset).not.toContain("private note");
    expect(firstManifest).toContain("source.json");
    expect(first.audit.fields.map((field) => field.name)).toContain("additional_background_info");
    expect(first.audit.fields).toHaveLength(5);
  });
});
