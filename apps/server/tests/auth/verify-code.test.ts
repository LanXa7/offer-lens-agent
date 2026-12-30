import { describe, expect, it, vi } from "vitest"
import { verifyCode } from "../../src/auth/service"

const { transaction, consume } = vi.hoisted(() => ({
  transaction: vi.fn<(run: () => Promise<unknown>) => Promise<unknown>>((run) => run()),
  consume: vi.fn<() => Promise<number>>(),
}))

vi.mock("../../src/middleware/redis", () => ({
  redis: { exists: async () => false, get: async () => "012345", eval: consume },
}))
vi.mock("../../src/db", () => {
  const insert = {
    row: () => insert,
    onConflict: () => insert,
    doFakeUpdate: () => insert,
    returning: () => insert,
    execute: async () => ({ rows: [["42", "user@example.com"]] }),
  }
  return { sql: { execute: transaction, createInsert: () => insert } }
})

const input = { email: "user@example.com", code: "012345" }

describe("email login", () => {
  it("keeps the code available if the account transaction fails", async () => {
    transaction.mockRejectedValueOnce(new Error("database unavailable"))
    const sign = vi.fn<(id: string) => Promise<string>>()
    await expect(verifyCode(input, sign)).rejects.toThrow("database unavailable")
    expect(sign).not.toHaveBeenCalled()
    expect(consume).not.toHaveBeenCalled()
  })

  it("allows a retry after signing fails", async () => {
    const sign = vi
      .fn<(id: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error("sign failed"))
      .mockResolvedValue("jwt")
    await expect(verifyCode(input, sign)).rejects.toThrow("sign failed")
    expect(consume).not.toHaveBeenCalled()
    consume.mockResolvedValueOnce(1)
    await expect(verifyCode(input, sign)).resolves.toEqual({
      account: { id: "42", email: input.email },
      token: "jwt",
    })
    expect(sign).toHaveBeenCalledWith("42")
    expect(consume).toHaveBeenCalledTimes(1)
  })

  it("withholds the token if another request already consumed or replaced the code", async () => {
    consume.mockResolvedValueOnce(0)
    await expect(verifyCode(input, async () => "jwt")).rejects.toMatchObject({
      status: 401,
      code: "AUTH_CODE_INVALID",
    })
  })
})
