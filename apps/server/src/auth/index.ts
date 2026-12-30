import { Elysia } from "elysia"
import { jwtPlugin } from "../plugins/jwt"
import { requestCode, verifyCode } from "./service"
import { AuthModel } from "./model"

export function authModule() {
  return new Elysia({ prefix: "/auth" })
    .use(jwtPlugin())
    .model(AuthModel)
    .post("/code", { body: "requestCode" }, async ({ body }) => {
      await requestCode(body)
      return { status: "sent" as const }
    })
    .post("/verify", { body: "verifyCode" }, async ({ body, jwt }) => {
      return verifyCode(body, (id) => jwt.sign({ sub: id }))
    })
}
