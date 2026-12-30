import { describe, expect, it, vi } from "vitest"
import { authModule } from "../../src/auth"
import { AuthModel } from "../../src/auth/model"
import { normalizeEmail } from "../../src/auth/service"

vi.mock("../../src/middleware/redis", () => ({ redis: {} }))
vi.mock("../../src/db", () => ({ sql: {} }))

describe("email authentication models", () => {
  it("trims email whitespace, preserves local-part case, and lowercases the domain", () => {
    expect(normalizeEmail("  Alice@EXAMPLE.COM  ")).toBe("Alice@example.com")
    expect(normalizeEmail("alice@example.com")).toBe("alice@example.com")
  })

  it("preserves leading zeroes in verification codes", () => {
    const input = { email: "user@example.com", code: "001234" }

    expect(AuthModel.verifyCode(input)).toEqual(input)
  })

  it("accepts only six-digit numeric verification codes", async () => {
    const response = await authModule().handle(
      new Request("http://localhost/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "user@example.com", code: "12345" }),
      }),
    )

    expect(response.status).toBe(422)
  })
})
