# Historical application data pipeline

## Reproduction

Run `bun run --cwd apps/server data:prepare` from the repository root. The command reads the three files listed in `data/README.md` and writes deterministic, derived artifacts to `data/derived/`. It never opens an output stream to a source path. The manifest records each input SHA-256, the processing version, an output hash, and a dataset version derived from the source and output hashes. Re-running with unchanged inputs replaces artifacts with byte-identical contents. The `historical-applications.jsonl` output excludes `additional_background_info`. Source labels and other structured source values are retained without semantic normalization.

After applying the database migrations, run `DATABASE_URL=... bun run --cwd apps/server data:import`. The importer loads the prepared JSONL and manifest, upserts records by source ID, and updates `HISTORICAL_APPLICATION_DATASET_VERSION` in the same transaction. A failed row rolls the transaction back. Repeating an import updates the same IDs and version row rather than duplicating records. The source free-text field remains null in imported rows because the staging artifact excludes it.

The generated audit report profiles every observed field with JSON types, missing count, empty-string count, non-missing unique count, up to ten frequent values, anomalies, constant status, and low-variance status. Frequent values for the free-text field are always suppressed. The CLI fails on malformed JSON, a non-array input, non-object rows, or missing record IDs. It prints the dataset version for import inspection.

## Validation assertions

The executable audit checks that IDs are present and unique, result labels and admission years are populated, IDs use supported scalar types, and public records exclude free text. With the supplied input all six assertions pass. Result-label values are preserved, including `AD有奖`, `AD无奖`, `Offer`, `Reject`, and `Waiting`. This pipeline imposes no target semantics.

## Ranked quality findings

The counts below are from the supplied 9,191-row application file. “Missing” includes JSON null and absent values.

1. **Free-text background is sensitive and sparse.** 7,776 records are null, and 1,415 contain text. Impact: direct display or model context may expose personal details and the field is not consistently available. Handling: omit it from derived public records and retain it only in the immutable local source for controlled analysis.
2. **Graduate-school fields have very low coverage.** `graduate_school_name` is missing in 9,187 records, `graduate_major` in 8,696, and `graduate_gpa_rank` in 8,730. Impact: these fields cannot support broad comparisons. Handling: hide missing values and report denominators for any graduate-background analysis.
3. **GRE data is absent in about half the records.** `g_individual_total` is missing in 4,642 records and uses composite text among present values. Impact: numeric comparisons can silently discard many records or parse inconsistently. Handling: retain raw text and only derive components after a separately documented parser is validated.
4. **TOEFL data is absent in more than half the records.** `t_individual_total` is missing in 4,970 records and values may combine total and component scores. Impact: treating the whole string as a numeric total is unsafe. Handling: retain as text, keep missingness visible, and defer component extraction.
5. **Undergraduate GPA is a heterogeneous string.** 3,936 values are missing and 2,479 distinct non-missing strings occur. Impact: formats such as scale, percentile, and rank can be conflated. Handling: preserve original text and use a reviewed parser with explicit scale fields before numeric modeling.
6. **Target-school name is occasionally absent and highly diverse.** `school_name` is missing in 33 rows and has 1,371 distinct present values. Impact: string equality will undercount school matches and null school records cannot be grouped reliably. Handling: preserve source spelling, resolve through a reviewable school mapping, and keep unmatched cases explicit.
7. **Program names are incomplete and use short aliases.** `specific_program_name` is missing in 3,903 rows and has 1,266 distinct values. Frequent values include `CS` and `ECE`. Impact: program-level comparisons can combine aliases or lack usable program detail. Handling: retain raw program values and report missingness and match confidence.
8. **Undergraduate school identity is incomplete.** `undergraduate_school_name` is missing in 6,995 rows, while `undergraduate_school_rank` is missing in 1,014. Impact: school prestige comparisons have different populations depending on the selected field. Handling: do not infer school names from rank buckets and include per-field sample counts.
9. **Admission semester is overwhelmingly Fall.** 8,906 rows say `Fall`, 258 `Spring`, 26 `Summer`, and one is missing. Impact: semester-specific statistics outside Fall have small denominators. Handling: expose counts and suppress interpretations based on very small groups.
10. **The corpus covers one destination country.** Every row has `result_school_country` equal to `美国`. Impact: this dataset cannot support destination comparisons outside the United States. Handling: restrict evidence claims to US outcomes and label the source coverage.
11. **Admission year is stored as text and includes 17 values.** Impact: lexical sorting or unvalidated parsing can misorder or admit malformed years. Handling: preserve source text and validate a derived integer year at query boundaries.
12. **The source contains sparse nulls and empty strings.** Empty strings occur in `additional_background_info`, `graduate_major`, `graduate_school_rank`, and `undergraduate_school_name`. Impact: treating empty as meaningful differs from treating it as missing. Handling: preserve the original source and normalize empty strings to null only in documented derived views.

## Unclear source definitions

- `application_result` has five original labels, but the source does not define whether `AD有奖` and `AD无奖` mean admission with and without funding, or whether `Offer` overlaps either category. Preserve the labels and report counts without merging them.
- `undergraduate_school_rank` and `graduate_school_rank` contain descriptive buckets, but the source does not provide a complete ordering or explain how overseas and domestic categories compare. Preserve their text and avoid treating them as numeric ranks.
- `undergraduate_gpa_rank`, `graduate_gpa_rank`, `t_individual_total`, and `g_individual_total` contain combined score/rank strings with `||` separators in some rows. The source does not define component order, units, or empty-component meaning. Keep raw values until those definitions are reviewed.

## Field dictionary and storage

`apps/server/src/db/migrations/0002_historical_application_record.sql` defines the PostgreSQL `HISTORICAL_APPLICATION_RECORD` table. Source values are stored as text except the numeric source ID. This keeps original labels and composite score strings intact. The table has no account or applicant foreign key because imported records do not identify a student. `ADDITIONAL_BACKGROUND_INFO` is restricted to controlled local analysis and must not be selected into OfferCard or external model context.

| Field | Source type | Meaning / handling |
| --- | --- | --- |
| `id` | number | Source record identifier, unique and required. Stored as bigint. |
| `application_result` | string | Original outcome label, preserved verbatim. |
| `admission_year` | string | Source admission cycle year. Parse only after validation. |
| `admission_semester` | string or null | Source term label. |
| `degree` | string | Source degree/program-level label. |
| `major` | string or null | Target major label. |
| `school_name` | string or null | Target school source name. Resolve separately. |
| `result_school_country` | string | Target school country label. |
| `undergraduate_school_rank` | string or null | Source undergraduate school category. |
| `undergraduate_school_name` | string or null | Source undergraduate school name. |
| `undergraduate_major` | string or null | Undergraduate major text. |
| `undergraduate_gpa_rank` | string or null | Composite GPA/rank source text. |
| `graduate_school_name` | string or null | Graduate school name. |
| `graduate_major` | string or null | Graduate major text. |
| `graduate_gpa_rank` | string or null | Graduate GPA/rank source text. |
| `graduate_school_rank` | string or null | Source graduate school category. |
| `specific_program_name` | string or null | Program label, sometimes abbreviated. |
| `t_individual_total` | string or null | Composite TOEFL score source text. |
| `g_individual_total` | string or null | Composite GRE score source text. |
| `additional_background_info` | string or null | Free text, excluded from derived public records and model context. |

## Cleaning and reusable tool contracts

- Preserve the source files and their values. Treat JSON null and missing keys as missing. Do not rewrite the source.
- Normalize empty strings to missing only in derived consumer views, while retaining their counts in audit output.
- Do not infer numeric GPA or test-score components from composite strings without a validated parser. Preserve outcome labels as stored.
- Exclude free text from OfferCard records and external model context. Do not emit it in frequent-value summaries.
- Include dataset version, sample count, and year coverage in data answers. Paginate or cap query results, validate filters, and return an explicit empty result when no rows match.

| Tool contract | Inputs | Output and limits | Failure behavior |
| --- | --- | --- | --- |
| `searchHistoricalApplications` | Optional school, program, degree, major, year, and result filters, `limit` 1–100, and `cursor` | Selected structured fields, opaque next cursor, dataset version, total matched count where available. Never returns free text. | Reject invalid filters or limits. Return an empty page when there are no matches. |
| `getHistoricalApplicationStatistics` | Required grouping field from an allowlist and optional school, program, year, or result filters | Group counts, denominator, year coverage, and dataset version. | Reject unsupported grouping fields. Return empty groups with zero count when no rows match. |
| `resolveHistoricalSchool` | Raw school name and optional country scope | Raw and standard names, match method, confidence, review status, and rank band when available. | Return unmatched or ambiguous status without selecting a low-confidence candidate silently. |

## Import inspection

`data/derived/manifest.json` and `HISTORICAL_APPLICATION_DATASET_VERSION` provide file and database import identities. Compare `datasetVersion` to determine whether inputs or processing changed. The importer uses `id` as the stable key and an upsert within a transaction so a retry does not duplicate rows. The original result labels remain untouched in storage.
