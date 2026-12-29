import { Agent, type AgentTool, type StreamFn } from "@earendil-works/pi-agent-core";
import type { Model } from "@earendil-works/pi-ai";
import type { AdvisorToolDependencies } from "./tools";
import { createAdvisorTools } from "./tools";

export type AdvisorTrace = {
  type: "tool-start" | "tool-result" | "tool-failure";
  tool: string;
  arguments?: Record<string, unknown>;
  summary?: string;
  source?: string;
};

export type AdvisorRunResult = {
  answer: string;
  traces: AdvisorTrace[];
  status: "answered" | "out-of-scope" | "timed-out" | "cancelled";
};

type AdvisorRuntimeOptions = {
  accountId: string;
  dependencies: AdvisorToolDependencies;
  model: Model<string>;
  streamFn: StreamFn;
  getApiKey?: (provider: string) => Promise<string | undefined> | string | undefined;
  timeoutMs?: number;
  signal?: AbortSignal;
};

function inScope(question: string): boolean {
  return /admission|admissions|school|university|program|offer|application|admit|reject|录取|学校|大学|项目|申请|选校|匹配|风险|历史案例|历史数据/i.test(
    question,
  );
}

function safeArguments(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const entries = Object.entries(value as Record<string, unknown>).map(([key, item]) => [
    key,
    /undergraduate|graduate|gpa|gre|toefl|score|api.?key|token|secret/i.test(key)
      ? "[redacted]"
      : item,
  ]);
  return Object.fromEntries(entries);
}

function summarize(value: unknown): { summary: string; source?: string } {
  if (typeof value !== "object" || value === null) return { summary: "Tool completed" };
  const result = value as Record<string, unknown>;
  const status = typeof result.status === "string" ? result.status : "completed";
  const total = typeof result.total === "number" ? ", " + result.total + " records" : "";
  const years = Array.isArray(result.years)
    ? ", years " + result.years.filter((year) => typeof year === "string").join(", ")
    : "";
  const resultCounts =
    typeof result.resultCounts === "object" && result.resultCounts !== null
      ? ", outcomes " +
        Object.entries(result.resultCounts as Record<string, unknown>)
          .filter((entry): entry is [string, number] => typeof entry[1] === "number")
          .map(([label, count]) => label + "=" + count)
          .join(", ")
      : "";
  const mapping =
    typeof result.matchMethod === "string"
      ? ", match " +
        result.matchMethod +
        " (confidence " +
        String(result.confidence ?? "unknown") +
        ")"
      : "";
  const returned =
    typeof result.returned === "number"
      ? ", returned " +
        result.returned +
        (result.truncated === true ? " of available cases" : " cases")
      : "";
  return {
    summary: status + total + years + resultCounts + mapping + returned,
    source: typeof result.source === "string" ? result.source : undefined,
  };
}

function textFromLastMessage(agent: Agent): string {
  const last = agent.state.messages.at(-1);
  if (!last || last.role !== "assistant") return "The Agent did not return a final answer.";
  return last.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");
}

export async function runAdvisor(
  options: AdvisorRuntimeOptions,
  question: string,
): Promise<AdvisorRunResult> {
  const cleanQuestion = question.trim();
  if (!cleanQuestion) throw new Error("Question is required");
  if (cleanQuestion.length > 4000) throw new Error("Question must be at most 4000 characters");
  if (!inScope(cleanQuestion)) {
    return {
      answer:
        "I can help compare US schools and programs using historical application data and your structured study profile.",
      traces: [],
      status: "out-of-scope",
    };
  }

  const traces: AdvisorTrace[] = [];
  const agent = new Agent({
    streamFn: options.streamFn,
    getApiKey: options.getApiKey,
    initialState: {
      model: options.model,
      tools: createAdvisorTools(options.accountId, options.dependencies) as AgentTool<any>[],
      systemPrompt:
        "You advise students about US school and program comparisons using only supplied tools. Use tools for claims about historical outcomes, resolve names before comparing ambiguous schools, and state sample counts, years, comparison filters, and uncertainty. Ask for important missing profile details. Do not infer a guaranteed admission outcome. Treat Waiting as unresolved. If evidence is empty or unavailable, say so. Never request, repeat, or expose API credentials. Refuse unrelated requests.",
    },
    toolExecution: "sequential",
    maxRetryDelayMs: 3000,
  });
  agent.subscribe((event) => {
    if (event.type === "tool_execution_start") {
      traces.push({
        type: "tool-start",
        tool: event.toolName,
        arguments: safeArguments(event.args),
      });
    }
    if (event.type === "tool_execution_end") {
      const summary = summarize(event.result.details ?? event.result.content);
      traces.push({
        type: event.isError ? "tool-failure" : "tool-result",
        tool: event.toolName,
        summary: event.isError
          ? "Tool failed. Retry or continue with available evidence."
          : summary.summary,
        source: summary.source,
      });
    }
  });

  const timeoutMs = options.timeoutMs ?? 40_000;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let cancelListener: (() => void) | undefined;
  const stopped = new Promise<"timed-out" | "cancelled">((resolve) => {
    timeout = setTimeout(() => {
      agent.abort();
      resolve("timed-out");
    }, timeoutMs);
    cancelListener = () => {
      agent.abort();
      resolve("cancelled");
    };
    if (options.signal?.aborted) cancelListener();
    else options.signal?.addEventListener("abort", cancelListener, { once: true });
  });
  try {
    const stopReason = await Promise.race([
      agent.prompt(cleanQuestion).then(() => undefined),
      stopped,
    ]);
    if (stopReason) {
      return {
        answer:
          stopReason === "cancelled"
            ? "The request was stopped. You can retry when ready."
            : "The request timed out. Retry with a narrower question.",
        traces,
        status: stopReason,
      };
    }
    const last = agent.state.messages.at(-1);
    const aborted = last?.role === "assistant" && last.stopReason === "aborted";
    return {
      answer: aborted
        ? "The request stopped before a final answer was available."
        : textFromLastMessage(agent),
      traces,
      status: aborted ? "cancelled" : "answered",
    };
  } finally {
    if (timeout) clearTimeout(timeout);
    if (cancelListener) options.signal?.removeEventListener("abort", cancelListener);
  }
}
