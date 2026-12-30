import { Elysia } from "elysia"
import { userContext } from "../../plugins/user-context"
import { ModelConfigModel } from "./model"
import { ModelConfigBusinessService } from "./service"

export function modelConfigModule() {
  return new Elysia({ prefix: "/model-config" })
    .use(userContext())
    .guard({ requireAccount: true })
    .model(ModelConfigModel)
    .get("/", ({ accountId }) => ModelConfigBusinessService.get(accountId))
    .put("/", { body: "replace" }, ({ accountId, body }) =>
      ModelConfigBusinessService.replace(accountId, body),
    )
    .post("/models", { body: "listModels" }, ({ body }) =>
      ModelConfigBusinessService.listModels(body.apiKey),
    )
    .post("/test", ({ accountId }) => ModelConfigBusinessService.test(accountId))
    .delete("/", async ({ accountId }) => {
      await ModelConfigBusinessService.delete(accountId)
      return { deleted: true as const }
    })
}
