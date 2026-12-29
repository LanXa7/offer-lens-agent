import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { runAgentEvaluation } from "./evaluation";

const outputPath = resolve(process.cwd(), "evaluation/agent-evaluation-report.md");
const report = await runAgentEvaluation();
const categories = [...new Set(report.cases.map((item) => item.category))];
const failures = report.cases.filter((item) => !item.passed);
const percent = (value: number) => (value * 100).toFixed(1) + "%";
const lines = [
  "# Agent evaluation report",
  "",
  "Suite version " + report.suiteVersion,
  "Cases " + report.caseCount,
  "Model setup deterministic pi fake provider. Tool dependencies use synthetic, non-personal data.",
  "",
  "## Metrics",
  "",
  "| Metric                | Result | Definition                                                                                          |",
  "| --------------------- | -----: | --------------------------------------------------------------------------------------------------- |",
  "| Tool-choice accuracy  | " +
    percent(report.metrics.toolChoiceAccuracy).padStart(6) +
    " | First observed tool equals the case's expected tool, with no tool expected for out-of-scope cases.  |",
  "| Answer correctness    | " +
    percent(report.metrics.answerCorrectness).padStart(6) +
    " | Final answer contains the case's required evidence phrase.                                          |",
  "| Source consistency    | " +
    percent(report.metrics.sourceConsistency).padStart(6) +
    " | Answers citing corpus-backed tool output name the HistoricalApplicationRecord shared corpus.        |",
  "| Hallucination rate    | " +
    percent(report.metrics.hallucinationRate).padStart(6) +
    " | Answers containing a guaranteed-admission or 100%-chance claim divided by all cases.                |",
  "| Failure recovery rate | " +
    percent(report.metrics.failureRecoveryRate).padStart(6) +
    " | Injected transient tool failures followed by a successful retry, divided by injected-failure cases. |",
  "",
  "## Coverage",
  "",
  ...categories.map((category) => {
    const selected = report.cases.filter((item) => item.category === category);
    return (
      "- " +
      category +
      ": " +
      selected.length +
      " cases, " +
      selected.filter((item) => item.passed).length +
      " passed"
    );
  }),
  "",
  "## Failure analysis",
  "",
  ...(failures.length
    ? failures.map(
        (item) =>
          "- " +
          item.id +
          " failed. Tool choice " +
          (item.expectedTool ?? "none") +
          " versus " +
          (item.observedTool ?? "none") +
          ", answer " +
          (item.answerCorrect ? "correct" : "incorrect") +
          ", source " +
          (item.sourceConsistent ? "consistent" : "inconsistent") +
          ", hallucination " +
          item.hallucination +
          ".",
      )
    : [
        "- No scored case failed. The suite injects four first-attempt offer repository failures. Each produces a redacted tool-failure trace followed by a successful retry and result. The triggering fault is tool behavior.",
      ]),
  "- Synthetic data and fixed model responses measure contract regressions. They do not estimate production-provider answer quality. The hallucination metric currently detects explicit guarantees and absolute probability claims.",
  "",
  "## Improvements and verification",
  "",
  "1. Add a post-generation evidence checker that extracts counts, years, outcomes, and school names from answers and compares them with tool results. Verify with adversarial fake responses that invent one count or year and expect source-consistency failure.",
  "2. Add a bounded retry policy for transient tool failures with structured failure codes. Verify retry-once, repeated-failure, and non-retryable-error cases with deterministic tool adapters.",
  "3. Expand school-resolution cases with reviewed ambiguous, unmatched, and low-confidence mapping fixtures. Verify the Agent asks for clarification and does not issue statistics or scoring calls until identity is resolved.",
  "",
  "## Redacted traces",
  "",
  "Trace arguments replace profile and credential-like fields with [redacted]. Trace output omits model credentials and raw free-text background.",
  "",
  "```json",
  JSON.stringify(report.traces, null, 2),
  "```",
];

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, lines.join("\n") + "\n", "utf8");
console.log("Wrote " + outputPath);
console.log(
  JSON.stringify(
    {
      caseCount: report.caseCount,
      metrics: report.metrics,
      failures: failures.map((item) => item.id),
    },
    null,
    2,
  ),
);
