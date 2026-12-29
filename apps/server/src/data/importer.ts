import type { Pool } from "pg";

const fields = [
  "id",
  "application_result",
  "admission_year",
  "admission_semester",
  "degree",
  "major",
  "school_name",
  "result_school_country",
  "undergraduate_school_rank",
  "undergraduate_school_name",
  "undergraduate_major",
  "undergraduate_gpa_rank",
  "graduate_school_name",
  "graduate_major",
  "graduate_gpa_rank",
  "graduate_school_rank",
  "specific_program_name",
  "t_individual_total",
  "g_individual_total",
] as const;

export type ImportRecord = Record<(typeof fields)[number], unknown>;

export async function importHistoricalApplications(
  pool: Pick<Pool, "connect">,
  datasetVersion: string,
  records: ImportRecord[],
): Promise<{ datasetVersion: string; recordCount: number }> {
  if (!datasetVersion || records.length === 0)
    throw new Error("A dataset version and at least one record are required");
  const client = await pool.connect();
  const columns = fields.map((field) => field.toUpperCase()).join(", ");
  const placeholders = fields.map((_, index) => `$${index + 1}`).join(", ");
  const updates = fields
    .slice(1)
    .map((field) => `${field.toUpperCase()} = excluded.${field.toUpperCase()}`)
    .join(", ");
  try {
    await client.query("begin");
    for (const record of records) {
      const values = fields.map((field) => {
        const value = record[field];
        return field === "id" && value !== undefined && value !== null
          ? Number(value)
          : (value ?? null);
      });
      if (!Number.isSafeInteger(Number(values[0])) || Number(values[0]) <= 0)
        throw new Error(`Invalid historical application id ${String(record.id)}`);
      await client.query(
        `insert into HISTORICAL_APPLICATION_RECORD (${columns}) values (${placeholders}) on conflict (ID) do update set ${updates}`,
        values,
      );
    }
    await client.query(
      `insert into HISTORICAL_APPLICATION_DATASET_VERSION (DATASET_NAME, DATASET_VERSION, RECORD_COUNT)
       values ('historical-applications', $1, $2)
       on conflict (DATASET_NAME) do update set DATASET_VERSION = excluded.DATASET_VERSION, RECORD_COUNT = excluded.RECORD_COUNT, IMPORTED_AT = now()`,
      [datasetVersion, records.length],
    );
    await client.query("commit");
    return { datasetVersion, recordCount: records.length };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
