import { describe, expect, it, vi } from "vitest"
import { decryptApiKey, encryptApiKey } from "../../src/modules/model-config/service"

vi.mock("../../src/db", () => ({ sql: {} }))

const key = Buffer.alloc(32, 7).toString("base64")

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
