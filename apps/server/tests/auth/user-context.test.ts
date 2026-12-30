import { describe, expect, it } from "vitest"
import { Elysia } from "elysia"
import { errorPlugin } from "../../src/plugins/error"
import { jwtPlugin } from "../../src/plugins/jwt"
import { userContext } from "../../src/plugins/user-context"

describe("user context", () => {
  it("resolves an account identifier from a Bearer JWT header", async () => {
    const signer = new Elysia()
      .use(jwtPlugin())
      .get("/token", ({ jwt }) => jwt.sign({ sub: "12345" }))
    const tokenResponse = await signer.handle(new Request("http://localhost/token"))
    const token = await tokenResponse.text()
    const protectedRoute = new Elysia().use(userContext()).get("/me", ({ userContext, set }) => {
      if (!userContext) {
        set.status = 401
        return { error: "Unauthorized" }
      }
      return userContext
    })

    const response = await protectedRoute.handle(
      new Request("http://localhost/me", {
        headers: { authorization: `Bearer ${token}` },
      }),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ accountId: "12345" })
  })

  it("exposes a missing or invalid token as a null user context", async () => {
    const protectedRoute = new Elysia()
      .use(userContext())
      .get("/me", ({ userContext }) => ({ userContext }))
    const response = await protectedRoute.handle(new Request("http://localhost/me"))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ userContext: null })
  })

  it("rejects an invalid Bearer token only on routes covered by the guard", async () => {
    const app = new Elysia()
      .use(errorPlugin())
      .use(
        new Elysia()
          .use(userContext())
          .guard({ requireAccount: "请先登录后查看账号" })
          .get("/account", ({ accountId }) => ({ accountId })),
      )
      .get("/public", () => "public")
    const headers = { authorization: "Bearer invalid-token" }

    const account = await app.handle(new Request("http://localhost/account", { headers }))
    expect(account.status).toBe(401)
    expect(await account.json()).toEqual({
      success: false,
      error: { code: "AUTH_REQUIRED", message: "请先登录后查看账号" },
    })
    expect((await app.handle(new Request("http://localhost/public", { headers }))).status).toBe(200)
  })
})
