import { describe, expect, it } from "vitest";
import { isOversizedResponse, uncertaintyLabel, type AdvisorResponse } from "./advisor-chat";

describe("advisor chat response handling", () => {
  it("marks an oversized response for safe rendering", () => {
    const response: AdvisorResponse = {
      answer: "a".repeat(24_001),
      traces: [],
      status: "answered",
    };
    expect(isOversizedResponse(response)).toBe(true);
  });

  it("keeps ordinary responses below the display limit", () => {
    expect(isOversizedResponse({ answer: "建议比较项目", traces: [], status: "answered" })).toBe(
      false,
    );
  });

  it("labels incomplete and out-of-scope answers", () => {
    expect(uncertaintyLabel("timed-out")).toContain("超时");
    expect(uncertaintyLabel("cancelled")).toContain("中断");
    expect(uncertaintyLabel("out-of-scope")).toContain("范围");
    expect(uncertaintyLabel("answered")).toContain("不能保证");
  });
});
