import { Elysia } from "elysia";
import { AuthError } from "../../error/auth-error";
import { userContext } from "../../plugins/user-context";
import { AdvisorModel, type AdvisorModel as AdvisorInput } from "./model";
import type { AdvisorRunResult } from "./runtime";

type AskAdvisor = (
  accountId: string,
  question: string,
  signal?: AbortSignal,
) => Promise<AdvisorRunResult>;

async function askWithConfiguredModel(
  accountId: string,
  question: string,
  signal?: AbortSignal,
): Promise<AdvisorRunResult> {
  const { askConfiguredAdvisor } = await import("./service");
  return askConfiguredAdvisor(accountId, question, signal);
}

export function advisorModule(ask: AskAdvisor = askWithConfiguredModel) {
  return new Elysia({ prefix: "/advisor" })
    .use(userContext())
    .model(AdvisorModel)
    .post(
      "/ask",
      { body: "ask" },
      async ({
        userContext,
        body,
        request,
      }: {
        userContext: { accountId: string } | null;
        body: AdvisorInput["ask"];
        request: Request;
      }) => {
        if (!userContext) throw new AuthError("请先登录后再使用 Agent", 401, "AUTH_REQUIRED");
        return ask(userContext.accountId, body.question, request.signal);
      },
    );
}

export const advisorModuleInstance = advisorModule();
