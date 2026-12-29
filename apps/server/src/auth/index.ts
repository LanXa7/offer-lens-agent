import { Elysia } from "elysia";
import { errorPlugin } from "../plugins/error";
import { jwtPlugin } from "../plugins/jwt";
import { requestCode, verifyCode } from "./service";
import { AuthModel } from "./model";

export function authModule() {
  return new Elysia({ prefix: "/auth" })
    .use(errorPlugin())
    .use(jwtPlugin())
    .model(AuthModel)
    .post("/code", { body: "requestCode" }, async ({ body }) => {
      await requestCode(body);
      return { status: "sent" as const };
    })
    .post("/verify", { body: "verifyCode" }, async ({ body, jwt }) => {
      const account = await verifyCode(body);
      const token = await jwt.sign({ sub: account.id });
      return { account, token };
    });
}
