import { describe, expect, it } from "vitest";
import { runAgentEvaluation } from "../../src/modules/advisor/evaluation";

describe("advisor evaluation suite", () => {
  it("runs a reproducible set of representative cases and calculates the agreed metrics", async () => {
    const first = await runAgentEvaluation();
    const second = await runAgentEvaluation();

    expect(first.cases).toHaveLength(28);
    expect(first.metrics.toolChoiceAccuracy).toBeGreaterThanOrEqual(0.9);
    expect(first.metrics.answerCorrectness).toBeGreaterThanOrEqual(0.9);
    expect(first.metrics.sourceConsistency).toBe(1);
    expect(first.metrics.hallucinationRate).toBe(0);
    expect(first.metrics.failureRecoveryRate).toBe(1);
    expect(first).toEqual(second);
  });

  it("redacts sensitive arguments from retained traces", async () => {
    const report = await runAgentEvaluation();
    const serialized = JSON.stringify(report.traces);

    expect(serialized).not.toContain("3.8/4.0");
    expect(serialized).not.toContain("private-notes");
    expect(serialized).not.toContain("api-secret");
    expect(serialized).toContain("[redacted]");
  });
});
