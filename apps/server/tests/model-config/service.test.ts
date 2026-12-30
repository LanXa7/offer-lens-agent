import { describe, expect, it, vi } from "vitest"
import { Elysia } from "elysia"
import type { Pool } from "pg"
import { modelConfigModule } from "../../src/modules/model-config"
import {
  decryptApiKey,
  encryptApiKey,
  ModelConfigBusinessService,
} from "../../src/modules/model-config/service"
import { errorPlugin } from "../../src/plugins/error"
import { jwtPlugin } from "../../src/plugins/jwt"

const { query } = vi.hoisted(() => ({
  query: vi.fn<
    (
      _statement: string | { text: string; values: unknown[] },
    ) => Promise<{ rowCount: number; rows: string[][] }>
  >(async (_statement: string | { text: string; values: unknown[] }) => ({
    rowCount: 1,
    rows: [] as string[][],
  })),
}))

vi.mock("../../src/db", async () => {
  const { newSqlClient, Postgres17Driver } = await import("@ts-grm/sql")
  const pool = { connect: async () => ({ query, release() {} }) } as unknown as Pool
  return { sql: newSqlClient(new Postgres17Driver(pool), {}) }
})

const key = Buffer.alloc(32, 7).toString("base64")

it.each(["deepseek-flash", "deepseek-v4-pro"])(
  "saves %s for the authenticated account",
  async (model) => {
    vi.stubEnv("MODEL_CONFIG_ENCRYPTION_KEY", key)
    try {
      const app = new Elysia().use(errorPlugin()).use(modelConfigModule())
      const signer = new Elysia()
        .use(jwtPlugin())
        .get("/token", ({ jwt }) => jwt.sign({ sub: "123" }))
      const token = await (await signer.handle(new Request("http://localhost/token"))).text()
      const apiKey = "fixture-provider-key"
      const response = await app.handle(
        new Request("http://localhost/model-config", {
          method: "PUT",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: JSON.stringify({ provider: "deepseek", model, apiKey }),
        }),
      )

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({
        provider: "deepseek",
        model,
        maskedApiKey: "••••••••-key",
      })
      const insert = query.mock.calls
        .map(([statement]) => statement)
        .find((s) => typeof s !== "string")
      expect(insert?.text).toMatch(/on conflict\s*\(\s*account_id\s*\)\s*do update set/i)
      expect(insert?.text).toMatch(/encrypted_api_key = excluded\.encrypted_api_key/i)
      expect(insert?.values[1]).toBe("123")
      expect(insert?.values[3]).toBe(model)
      expect(decryptApiKey(String(insert?.values[4]), key)).toBe(apiKey)
    } finally {
      vi.unstubAllEnvs()
    }
  },
)

it("rejects an unsupported DeepSeek model before writing to the database", async () => {
  await expect(
    ModelConfigBusinessService.replace("123", {
      provider: "deepseek",
      model: "unsupported-model",
      apiKey: "fixture-provider-key",
    }),
  ).rejects.toMatchObject({ code: "MODEL_NAME_INVALID" })
  expect(query).not.toHaveBeenCalled()
})

it("lists the models available from DeepSeek for the supplied key without saving it", async () => {
  const apiKey = "fixture-provider-key"
  const fetcher = vi.fn<() => Promise<Response>>(async () =>
    Response.json({
      object: "list",
      data: [
        { id: "deepseek-v4-pro", name: "DeepSeek-V4-Pro", context_window: 1048576 },
        { id: "unsupported-model", name: "Unsupported model" },
      ],
    }),
  )

  await expect(ModelConfigBusinessService.listModels(apiKey, fetcher)).resolves.toEqual({
    models: [{ id: "deepseek-v4-pro", name: "DeepSeek-V4-Pro" }],
  })
  expect(fetcher).toHaveBeenCalledWith("https://api.deepseek.com/models", {
    method: "GET",
    headers: { authorization: `Bearer ${apiKey}` },
    signal: expect.any(AbortSignal),
  })
  expect(query).not.toHaveBeenCalled()
})

it("reports a rejected DeepSeek API key when loading models", async () => {
  const fetcher = vi.fn<() => Promise<Response>>(async () => new Response(null, { status: 401 }))
  await expect(
    ModelConfigBusinessService.listModels("fixture-provider-key", fetcher),
  ).rejects.toMatchObject({
    code: "MODEL_PROVIDER_REJECTED",
    message: expect.stringContaining("HTTP 401"),
  })
})

it("tests the configured model through the DeepSeek chat completions endpoint", async () => {
  vi.stubEnv("MODEL_CONFIG_ENCRYPTION_KEY", key)
  try {
    const apiKey = "fixture-provider-key"
    query.mockResolvedValueOnce({
      rowCount: 1,
      rows: [["deepseek-flash", encryptApiKey(apiKey, key)]],
    })
    const fetcher = vi.fn<(url: string | URL | Request, init?: RequestInit) => Promise<Response>>(
      async (url: string | URL | Request, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body))
        const valid =
          url === "https://api.deepseek.com/chat/completions" &&
          init?.method === "POST" &&
          body.model === "deepseek-flash"
        return new Response(null, { status: valid ? 200 : 404 })
      },
    )

    await expect(ModelConfigBusinessService.test("123", fetcher)).resolves.toMatchObject({
      ok: true,
    })
    expect(fetcher).toHaveBeenCalledOnce()
  } finally {
    vi.unstubAllEnvs()
  }
})

describe("model provider credential encryption", () => {
  it("encrypts API keys with authenticated encryption", () => {
    const encrypted = encryptApiKey("secret-token", key)
    expect(encrypted).not.toContain("secret-token")
    expect(decryptApiKey(encrypted, key)).toBe("secret-token")
  })

  it("rejects an invalid deployment encryption key", () => {
    expect(() => encryptApiKey("secret", "bad-key")).toThrow("模型配置加密未正确设置，请联系管理员")
  })

  it("rejects tampered ciphertext", () => {
    const encrypted = encryptApiKey("secret-token", key)
    const tampered = `${encrypted.slice(0, -1)}x`
    expect(() => decryptApiKey(tampered, key)).toThrow("模型配置无法解密，请重新设置 API Key")
  })
})
