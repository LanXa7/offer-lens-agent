import { describe, expect, it, vi } from "vitest";
import { importHistoricalApplications } from "../../src/data/importer";

describe("importHistoricalApplications", () => {
  it("upserts the batch and records its version in one transaction", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const release = vi.fn();
    const pool = { connect: vi.fn().mockResolvedValue({ query, release }) };
    const result = await importHistoricalApplications(pool as never, "version-1", [
      { id: "17", application_result: "Waiting", admission_year: "2021" },
    ] as never);

    expect(result).toEqual({ datasetVersion: "version-1", recordCount: 1 });
    expect(query.mock.calls.map(([statement]) => String(statement))).toEqual([
      "begin",
      expect.stringContaining("on conflict (ID) do update"),
      expect.stringContaining("HISTORICAL_APPLICATION_DATASET_VERSION"),
      "commit",
    ]);
    expect(release).toHaveBeenCalledOnce();
  });

  it("rolls back a batch containing an invalid record id", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const release = vi.fn();
    const pool = { connect: vi.fn().mockResolvedValue({ query, release }) };

    await expect(
      importHistoricalApplications(pool as never, "version-1", [{ id: "not-a-number" }] as never),
    ).rejects.toThrow("Invalid historical application id");
    expect(query.mock.calls.map(([statement]) => String(statement))).toEqual(["begin", "rollback"]);
    expect(release).toHaveBeenCalledOnce();
  });
});
