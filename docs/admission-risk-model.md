# Admission-risk baseline

## Reproduction

Install the locked Python environment from the repository root and use these direct commands when working with the model project:

```sh
uv sync --locked
uv run --project . python -m unittest discover -s apps/server/modeling/tests -v
uv run --project . python apps/server/modeling/train.py
uv run --project . python apps/server/modeling/service.py
```

The equivalent Bun entry points are `bun run --cwd apps/server model:test`, `bun run --cwd apps/server model:train`, and `bun run --cwd apps/server model:serve`. Each uses `uv run` with the root `pyproject.toml` and `uv.lock`. The trainer reads only `data/derived/historical-applications.jsonl` and its manifest, leaves source and prepared artifacts intact, and writes versioned model inputs and outputs under `data/derived/admission-risk/`. The scorer listens at `127.0.0.1:8091` by default. Set `MODEL_HOST`, `MODEL_PORT`, or `ADMISSION_RISK_SERVICE_URL` to adjust local deployment configuration.

The project supports Python 3.9 and newer versions below 4.0. The model uses only the standard library, so runtime and development dependency groups are intentionally empty. The trainer uses deterministic batch logistic regression with fixed iteration and regularization settings. Re-running unchanged inputs produces byte-identical JSON outputs. The report records the prepared dataset version and SHA-256 of the JSONL input.

## Targets and validation

The source labels are retained verbatim. `Offer` and labels beginning with `AD` are positive for the binary any-admission comparison, `Reject` is negative, and `Waiting` is unresolved and excluded from both supervised targets. Unknown labels fail training. The result-category comparison retains observed resolved labels as separate categories. This is an explicit working assumption because the source does not define whether the AD variants overlap `Offer`.

The temporal split trains on admission years through 2022 and tests on 2023 onward. The current prepared data has 7,656 resolved training records and 1,266 resolved temporal holdout records. Every input feature is an application-context field that can be known before the outcome. `application_result`, source record `id`, and `additional_background_info` are excluded. Free text is already absent from the prepared JSONL, and the trainer fails if that field is present with a non-null value.

All categorical values are treated as strings. Missing and empty values become the explicit `__MISSING__` category. Training categories with fewer than ten observations are omitted from the learned vocabulary, which leaves unseen or rare categories with no category-specific coefficient. The optimizer uses an unweighted logistic loss. Class prevalence, PR-AUC, the threshold-0.5 confusion matrix, Brier score, and calibration bins are reported so imbalance remains visible. The category comparison reports per-label prevalence, accuracy, and a confusion matrix. Its holdout accuracy is 0.517, with confusion counts preserved in the generated report. The weak category performance is visible and does not change the binary target results.

## Observed temporal holdout

The binary target has prevalence 0.679, ROC-AUC 0.625, PR-AUC 0.775, and Brier score 0.210. At threshold 0.5 the confusion counts are TN 1, FP 406, FN 0, TP 859. Calibration bins contain 226 rows from 0.4–0.6 with mean score 0.560 and observed admission rate 0.558, 1,031 rows from 0.6–0.8 with mean score 0.694 and observed rate 0.702, and 9 rows from 0.8–1.0 with mean score 0.806 and observed rate 1.0. Empty bins are emitted explicitly.

Scoring is enabled only when the temporal holdout has at least 100 resolved examples, ROC-AUC is at least 0.55, and Brier score is at most 0.25. These thresholds are a minimal operational gate rather than evidence of broad generalization. Results remain historical references, not guarantees or validated risk bands. Data is self-selected, outcomes have unclear definitions, groups may be unrepresentative, and source years are concentrated in 2018–2023.

## Internal HTTP contract

`POST /v1/score` accepts `{ "modelVersion": "admission-risk-logistic-v1", "application": { ...structured application fields... } }`. The model version may be omitted to request the active version. It returns either `status: scored` with the admission-reference probability, confidence (`low` or `moderate`), model version, and temporal holdout evidence, or `status: refused` with a reason. Missing or non-US destinations, unsupported versions, invalid application objects, fewer than three supplied feature values, entirely out-of-vocabulary supplied profiles, and a failed validation gate are refused. Confidence describes category coverage only. It is moderate when at least three supplied values match trained categories and at least five values were supplied, otherwise it is low. The response includes both counts. Scores are not emitted when the service cannot validate the request.

Elysia calls this service through the typed admission-risk adapter. Connection errors, timeout, malformed responses, and invalid probabilities return `status: unavailable` with `fallback: historical_statistics`, allowing existing historical statistics to remain the evidence path.
