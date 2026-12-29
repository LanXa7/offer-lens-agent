# AI collaboration and handoff

This record describes collaboration evidence available in the repository and in the handoff session for ticket #12. The implementation spans the seven challenge areas: profiling and quality analysis, cleaning and validation, school resolution, admission-risk modeling, historical Offer browsing, student profile and model configuration, and the evidence-backed Agent with evaluation. The delivered interfaces and repeatable commands are listed in [README.md](README.md).

## Work split and human review

| Workstream | AI-assisted work represented in the repository | Human review or decision |
| --- | --- | --- |
| Scope and architecture | Convert the supplied challenge requirements into product notes and implementation slices | Keep the supplied Vue, Elysia, Eden, PostgreSQL, TypeScript, and Python stack; restrict evidence to US outcomes |
| Data audit and ingestion | Implement profiling, derived-data preparation, manifests, importer, and assertions | Preserve source files and source labels; inspect field meanings and privacy handling |
| School matching | Implement mapping coverage and review queues for overseas and Chinese school sources | Review candidate policy and record decisions in the review CSV |
| Student features | Implement profile/application and encrypted provider configuration modules, plus Offer-card API and UI | Review account ownership, credential lifecycle, and visible fields |
| Modeling | Implement offline targets, temporal evaluation, and internal scorer | Review label assumptions, leakage exclusions, evaluation gate, and limitations |
| Agent and evaluation | Implement tools, typed service, deterministic evaluation suite, and report | Review data boundaries, failure behavior, evidence claims, and synthetic-test limitations |
| Handoff | Summarize the actual commands and artifacts present in this checkout | Verify the commands locally and keep trace provenance explicit |

## Key prompts in the supplied task record

The following are verbatim excerpts from the supplied ticket/spec and user stories in this session. They are recorded as task prompts, not as invented model conversations. The repository does not contain provider transcripts for implementation work.

1. “Provide the required AI collaboration evidence and a handoff that lets another developer run and verify the complete system.” Intent: make the project reproducible and auditable. Result: this file and the README handoff section.
2. “Write AI_COLLAB.md with task split, at least five key prompts, output review, at least three corrected or rejected AI outputs, capability boundaries, recovery approach, reproducibility details, and retrospective.” Intent: ensure the handoff covers evidence and review. Result: the sections below; output corrections are limited to decisions evidenced by checked-in requirements and artifacts.
3. “Keep all original data files immutable. Versioned imports populate PostgreSQL and separate derived outputs under a dedicated data directory. Import manifests include input hashes and processing versions.” Intent: preserve provenance and allow deterministic regeneration. Result: docs/data-pipeline.md, data/derived/manifest.json, and preparation/import implementation.
4. “The free-text background field remains local to analysis and is excluded from public cards and external model context.” Intent: minimize disclosure of applicant details. Result: prepared public records omit the field and card/tool projections use structured fields only.
5. “Treat Waiting as unresolved and reported separately so pending applications do not become incorrect negative examples.” Intent: avoid mislabeling pending applications. Result: training excludes Waiting from both supervised targets and preserves source labels in reports.
6. “I want school-name ambiguity and low-confidence matches surfaced for review so that the system does not silently assign the wrong school.” Intent: make uncertain mapping inspectable. Result: resolver statuses, review queue, decision CSV, and validation report.
7. “I want the Agent to show live tool activity, arguments, source summaries, and failures so that I can see how an answer was produced.” Intent: expose bounded evidence and recovery state. Result: tool event models and redacted deterministic evaluation traces.

## Output review and corrections

These entries describe material decisions that can be verified in checked-in files. They do not claim access to unrecorded provider conversations.

| Proposed or underspecified output | Review decision and evidence | Verification |
| --- | --- | --- |
| Treat the application corpus as general international admissions evidence | Restricted claims and supported destinations to the US because every supplied record has result_school_country equal to 美国. | docs/data-pipeline.md ranked finding 10; docs/admission-risk-model.md limitations |
| Put raw background text into cards or model prompts to improve personalization | Rejected. The field is sparse and sensitive, so preparation excludes it from JSONL, OfferCard, and external model context. | docs/data-pipeline.md privacy finding and tool contract; prepared JSONL schema; data and Offer-card tests |
| Encode Waiting as a negative training example | Rejected. It remains unresolved and is excluded from binary and category training targets. | docs/admission-risk-model.md target definition; apps/server/modeling/train.py |
| Treat AD有奖, AD无奖, and Offer as clearly defined, interchangeable labels | Not accepted as a source fact. The binary any-admission target groups these labels as a documented working assumption, while storage and reports preserve original labels and the category model keeps resolved categories separate. | docs/data-pipeline.md unclear definitions; docs/admission-risk-model.md target section |
| Present a score as a reach/match/safety decision | Rejected because the current baseline supports an admission-reference estimate only. A gate controls availability and the report documents weak temporal discrimination and the corpus limitations. | docs/admission-risk-model.md; generated data/derived/admission-risk/report.json |

## Capability and privacy boundaries

- The Agent runtime is the installed pi SDK with explicit, read-only business tools. Historical records are shared corpus data, not owned by student accounts.
- Profile lookup is account-scoped in Elysia. Full profile data is not placed in an external model prompt. Model configuration is account-scoped and the stored provider key is encrypted with MODEL_CONFIG_ENCRYPTION_KEY; APIs and logs expose a mask, not plaintext.
- Raw additional_background_info remains in local immutable source data. It is excluded from generated public JSONL, Offer cards, model features, Agent case results, and external model context. Tool traces redact profile and credential-like values.
- The supplied outcomes cover US applications, are self-selected, and have concentrated historical cycles. Estimates are references to historical outcomes, not admission guarantees or validated reach/match/safety bands.
- Deterministic evaluation uses synthetic data and a fake provider. Its metrics measure contract regressions, not answer quality from a live provider.

## Recovery and reproducibility

Preparation writes derived artifacts separately and records source hashes. Re-running with the same inputs is expected to produce byte-identical outputs. Import uses source IDs as upsert keys and updates the dataset version in one transaction, so a failed import rolls back and a retry does not duplicate records. School-review decisions are validated before use. Model outputs include the input dataset version and hash. The Agent has a request timeout and deterministic failure-injection coverage. If scoring is unavailable or invalid, the Agent uses historical statistics. Evaluation can be rerun without live credentials. A live Agent smoke test requires a locally configured provider key.

The repository records package versions in bun.lock, model settings in apps/server/modeling/train.py, mapping inputs in generated manifests, and the deterministic evaluation suite version in apps/server/evaluation/agent-evaluation-report.md. The reproducible review validator currently reports 0/30 human reviews completed, so that challenge deliverable remains pending. Do not edit source datasets to fix a pipeline result. Correct the parser or review data, regenerate derived outputs, and compare manifests.

For the uv-managed model workflow, `pyproject.toml` supports Python 3.9 through Python 3.x below 4.0. The Python model uses only the standard library, so its runtime dependencies and `dev` dependency group are explicitly empty. `uv.lock` locks that environment. From the repository root, run `uv sync --locked`, then use `bun run --cwd apps/server model:test`, `bun run --cwd apps/server model:train`, or `bun run --cwd apps/server model:serve`. Each model script invokes Python through `uv run`. Validation in the ticket-15 checkout used a fresh temporary uv environment. Five Python unit tests passed, training ran twice with byte-identical SHA-256 hashes for all four generated artifacts, a scorer invocation returned `status: scored`, the HTTP service returned a refusal for an out-of-scope destination, and both TypeScript admission-risk adapter tests passed. The original source dataset and prepared JSONL/manifest hashes were unchanged.

## Redacted tool trace and provenance

The trace below is the actual local handoff-session inspection, not a pi/provider conversation. Shell tool parameters are safe read-only repository commands. The outputs exposed file names, docs, package scripts, and commit metadata only. No credentials or source free-text values were printed. The deterministic Agent traces live in apps/server/evaluation/agent-evaluation-report.md and are synthetic test fixtures, not evidence of a live provider exchange.

| Tool call | Safe parameters and purpose | Result | Failure or correction |
| --- | --- | --- | --- |
| exec_command | pwd, git status --short --branch, rg --files; inspect worktree state and handoff files | Worktree /private/tmp/offer-lens-issue-10 on ticket-10-handoff; existing AI_COLLAB.md and README found | None |
| exec_command | Read supplied ticket/spec, root and package AGENTS, README, existing collaboration record, pipeline/model docs, package manifests, env example, evaluation report, product docs, migration/artifact paths | Confirmed acceptance criteria, actual scripts, environment variable names, migrations, metrics, and trace provenance | Corrected README setup to use .env.dev because server scripts explicitly load that path |
| exec_command | git log --oneline --reverse 10cab86~15..10cab86 | Confirmed workstream commits for encrypted configuration, profiles, resolver/review, model, Offer cards, Agent, and evaluation | Used commits as corroboration, not as prompt evidence |
| exec_command / apply_patch | First attempt to write docs through an incorrectly delimited JS template literal; then applied doc patches | First attempt failed with a JavaScript syntax error; subsequent patches created the two documentation files | Rewrote patch payload without conflicting delimiters and continued |
| exec_command | bun install --frozen-lockfile | Initial attempt failed with EPERM writing the default /Users/lanxa7/.bun/install/cache directory | Retried as env BUN_INSTALL_CACHE_DIR=/private/tmp/offer-lens-bun-cache bun install --frozen-lockfile; exit 0, no dependency changes |
| exec_command | bun run fmt:check, bun run lint, bun run typecheck, bun run build:web, bun run test, agent:evaluate, and model:train | Format, typecheck, web build, 58 server/web tests, 28-case evaluation, and Python training passed | Lint exited 1 on existing issues in advisor/evaluation.ts and test mocks, unrelated to these docs-only edits |
| exec_command | shasum -a 256 on the three source datasets; run data:prepare, data:resolve-schools, data:validate-school-reviews; hash sources again | Prepare reported 9,191 records and 20 audit fields; resolver processed 1,369 US and 645 Chinese names; source hashes were identical before and after | Validation accurately reported 0/30 required human reviews, 30 pending, zero invalid. README and this record state that outstanding status |
| exec_command | git diff --check, git status, and diff inspection | Only AI_COLLAB.md and README.md are modified; no generated data or evaluator report changes | None |

No external model call occurred in this documentation session. The evaluation report has 28 deterministic cases, 100% contract metrics as defined there, and four injected transient tool failures that retried successfully. Its example names and counts are fixtures. The first Bun cache permission error and the patch-payload syntax error are recorded above rather than presented as Agent/provider failures.

## Retrospective

The strongest handoff evidence is executable behavior plus generated artifacts, not claims about unseen AI output. The evaluation report itself names limitations: its evidence phrase check is narrow, the hallucination metric detects only explicit guarantees and absolute probabilities, and ambiguous/unmatched resolver fixtures should be expanded. Historical labels and composite academic fields remain semantically uncertain. A future maintainer should preserve that uncertainty in UI and reports, add broader evidence-consistency adversarial tests, and keep the 30-case manual mapping review auditable.
