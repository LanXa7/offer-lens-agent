import { describe, expect, it } from "vitest";
import { Elysia } from "elysia";
import { jwtPlugin } from "../../src/plugins/jwt";
import { userContext } from "../../src/plugins/user-context";

describe("user context", () => {
  it("resolves an account identifier from a Bearer JWT header", async () => {
    const signer = new Elysia()
      .use(jwtPlugin())
      .get("/token", ({ jwt }) => jwt.sign({ sub: "12345" }));
    const tokenResponse = await signer.handle(new Request("http://localhost/token"));
    const token = await tokenResponse.text();
    const protectedRoute = new Elysia().use(userContext()).get("/me", ({ userContext, set }) => {
      if (!userContext) {
        set.status = 401;
        return { error: "Unauthorized" };
      }
      return userContext;
    });

    const response = await protectedRoute.handle(
      new Request("http://localhost/me", {
        headers: { authorization: `Bearer ${token}` },
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ accountId: "12345" });
  });

  it("exposes a missing or invalid token as a null user context", async () => {
    const protectedRoute = new Elysia()
      .use(userContext())
      .get("/me", ({ userContext }) => ({ userContext }));
    const response = await protectedRoute.handle(new Request("http://localhost/me"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ userContext: null });
  });
});
