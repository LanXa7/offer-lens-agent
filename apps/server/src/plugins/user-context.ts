import { Elysia } from "elysia";
import { jwtPlugin } from "./jwt";

export type UserContext = {
  accountId: string;
} | null;

export function userContext() {
  return new Elysia({ name: "user-context" })
    .use(jwtPlugin())
    .derive("plugin", async ({ request, jwt }) => {
      const authorization = request.headers.get("authorization");
      const token = authorization?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
      const payload = token ? await jwt.verify(token) : false;

      return {
        userContext: payload && typeof payload.sub === "string" ? { accountId: payload.sub } : null,
      };
    });
}
