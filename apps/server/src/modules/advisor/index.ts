import { Elysia } from "elysia"
import { userContext } from "../../plugins/user-context"
import { AdvisorModel } from "./model"
import type { AdvisorRunResult } from "./runtime"

type AskAdvisor = (
  accountId: string,
  question: string,
  signal?: AbortSignal,
) => Promise<AdvisorRunResult>

async function askWithConfiguredModel(
  accountId: string,
  question: string,
  signal?: AbortSignal,
): Promise<AdvisorRunResult> {
  const { askConfiguredAdvisor } = await import("./service")
  return askConfiguredAdvisor(accountId, question, signal)
}

export function advisorModule(ask: AskAdvisor = askWithConfiguredModel) {
  return new Elysia({ prefix: "/advisor" })
    .use(userContext())
    .model(AdvisorModel)
    .post(
      "/ask",
      { body: "ask", requireAccount: "请先登录后再使用 Agent" },
      ({ accountId, body, request }) => ask(accountId, body.question, request.signal),
    )
}
