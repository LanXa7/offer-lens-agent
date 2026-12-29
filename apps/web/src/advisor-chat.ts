export type AdvisorTrace = {
  type: "tool-start" | "tool-result" | "tool-failure";
  tool: string;
  arguments?: Record<string, unknown>;
  summary?: string;
  source?: string;
};

export type AdvisorResponse = {
  answer: string;
  traces: AdvisorTrace[];
  status: "answered" | "out-of-scope" | "timed-out" | "cancelled";
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  traces?: AdvisorTrace[];
  status?: AdvisorResponse["status"];
  oversized?: boolean;
};

export const MAX_RENDERED_RESPONSE_CHARS = 24_000;

export function isOversizedResponse(response: AdvisorResponse): boolean {
  return (
    response.answer.length +
      response.traces.reduce((total, trace) => total + JSON.stringify(trace).length, 0) >
    MAX_RENDERED_RESPONSE_CHARS
  );
}

export function uncertaintyLabel(status: AdvisorResponse["status"]): string | undefined {
  if (status === "timed-out") return "响应超时，未形成完整结论";
  if (status === "cancelled") return "响应已中断，未形成完整结论";
  if (status === "out-of-scope") return "此问题超出当前建议范围";
  return "历史样本仅作参考，不能保证个人录取结果。";
}
