import { Elysia } from "elysia";
import { AuthError } from "../../error/auth-error";
import { userContext } from "../../plugins/user-context";
import { ModelConfigModel, type ModelConfigModel as ModelConfigValues } from "./model";
import { ModelConfigBusinessService } from "./service";

function accountId(context: { userContext: { accountId: string } | null }): string {
  if (!context.userContext) throw new AuthError("请先登录", 401, "AUTH_REQUIRED");
  return context.userContext.accountId;
}

export function modelConfigModule() {
  return new Elysia({ prefix: "/model-config" })
    .use(userContext())
    .model(ModelConfigModel)
    .get("/", ({ userContext }) => ModelConfigBusinessService.get(accountId({ userContext })))
    .put(
      "/",
      ({
        userContext,
        body,
      }: {
        userContext: { accountId: string } | null;
        body: ModelConfigValues["replace"];
      }) => ModelConfigBusinessService.replace(accountId({ userContext }), body),
      { body: "replace" },
    )
    .post("/test", ({ userContext }) => ModelConfigBusinessService.test(accountId({ userContext })))
    .delete("/", async ({ userContext }) => {
      await ModelConfigBusinessService.delete(accountId({ userContext }));
      return { deleted: true as const };
    });
}
