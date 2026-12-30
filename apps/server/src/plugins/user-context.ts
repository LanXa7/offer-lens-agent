import { Elysia } from "elysia"
import { AuthError } from "../error"
import { jwtPlugin } from "./jwt"

export function userContext() {
  return new Elysia({ name: "user-context" })
    .use(jwtPlugin())
    .derive("plugin", async ({ request, jwt }) => {
      const authorization = request.headers.get("authorization")
      const token = authorization?.match(/^Bearer\s+([^\s]+)$/i)?.[1]
      const payload = token ? await jwt.verify(token) : false

      return {
        userContext: payload && typeof payload.sub === "string" ? { accountId: payload.sub } : null,
      }
    })
    .macro({
      requireAccount: (requirement: true | string) => ({
        derive({ userContext }) {
          if (!userContext?.accountId) {
            throw new AuthError(
              requirement === true ? "请先登录" : requirement,
              401,
              "AUTH_REQUIRED",
            )
          }

          return { accountId: userContext.accountId }
        },
      }),
    })
}
