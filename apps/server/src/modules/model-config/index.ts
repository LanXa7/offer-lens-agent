import { Elysia } from "elysia";
import { AuthError } from "../../error/auth-error";
import { userContext } from "../../plugins/user-context";
import { ModelConfigModel, type ModelConfigModel as ModelConfigValues } from "./model";
import { modelConfigService } from "./service-instance";

function accountId(context: { userContext: { accountId: string } | null }): string {
  if (!context.userContext) throw new AuthError("请先登录", 401, "AUTH_REQUIRED");
  return context.userContext.accountId;
}

export function modelConfigModule() {
  return new Elysia({ prefix: "/model-config" })
    .use(userContext())
    .model(ModelConfigModel)
    .get("/", ({ userContext }) => modelConfigService.get(accountId({ userContext })))
    .put(
      "/",
      ({
        userContext,
        body,
      }: {
        userContext: { accountId: string } | null;
        body: ModelConfigValues["replace"];
      }) => modelConfigService.replace(accountId({ userContext }), body),
      { body: "replace" },
    )
    .post("/test", ({ userContext }) => modelConfigService.test(accountId({ userContext })))
    .delete("/", async ({ userContext }) => {
      await modelConfigService.delete(accountId({ userContext }));
      return { deleted: true as const };
    });
}
