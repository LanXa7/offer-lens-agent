import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"
import { deepseekProvider } from "@earendil-works/pi-ai/providers/deepseek"
import { dto } from "@ts-grm/core"
import { type } from "arktype"
import { sql } from "../../db"
import { AccountModelConfig } from "../../model/account"
import { nextId } from "../../shared/id"
import { BusinessError } from "../../error/business-error"
import { DeepSeekModelsResponse } from "./model"

const providerUrl = "https://api.deepseek.com"
const providerName = "deepseek" as const
const supportedModels = new Set(
  deepseekProvider()
    .getModels()
    .map(({ id }) => id),
)

export type ModelConfigInput = { provider: string; model: string; apiKey: string }
export type ModelConfigView = {
  provider: typeof providerName
  model: string
  maskedApiKey: string
} | null
export type StoredModelConfig = { model: string; encryptedApiKey: string }
export type RuntimeModelConfig = { provider: typeof providerName; model: string; apiKey: string }
export type Fetcher = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

const storedConfigView = dto.view(AccountModelConfig, (config) => [
  config.model,
  config.encryptedApiKey,
])

function encryptionKey(encodedKey: string): Buffer {
  const key = Buffer.from(encodedKey, "base64")
  if (
    key.length !== 32 ||
    key.toString("base64").replace(/=+$/, "") !== encodedKey.replace(/=+$/, "")
  ) {
    throw new BusinessError("MODEL_CONFIG_UNAVAILABLE", "模型配置加密未正确设置，请联系管理员")
  }
  return key
}

export function encryptApiKey(apiKey: string, encodedKey: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(encodedKey), iv)
  const ciphertext = Buffer.concat([cipher.update(apiKey, "utf8"), cipher.final()])
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".")
}

export function decryptApiKey(value: string, encodedKey: string): string {
  const [ivText, tagText, ciphertextText] = value.split(".")
  if (!ivText || !tagText || !ciphertextText) {
    throw new BusinessError("MODEL_CONFIG_UNAVAILABLE", "模型配置无法解密，请重新设置 API Key")
  }
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      encryptionKey(encodedKey),
      Buffer.from(ivText, "base64url"),
    )
    decipher.setAuthTag(Buffer.from(tagText, "base64url"))
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextText, "base64url")),
      decipher.final(),
    ]).toString("utf8")
  } catch {
    throw new BusinessError("MODEL_CONFIG_UNAVAILABLE", "模型配置无法解密，请重新设置 API Key")
  }
}

function maskedKey(apiKey: string): string {
  return `••••••••${apiKey.slice(-4)}`
}

function readApiKey(value: string): string {
  const key = value.trim()
  if (key.length < 12 || key.length > 512 || /\s/.test(key)) {
    throw new BusinessError("MODEL_API_KEY_INVALID", "API Key 格式无效")
  }
  return key
}

export class ModelConfigBusinessService {
  private static requireKey(): string {
    const encodedKey = process.env.MODEL_CONFIG_ENCRYPTION_KEY
    if (!encodedKey) {
      throw new BusinessError("MODEL_CONFIG_UNAVAILABLE", "模型配置加密未正确设置，请联系管理员")
    }
    encryptionKey(encodedKey)
    return encodedKey
  }

  static async get(accountId: string): Promise<ModelConfigView> {
    const config = await this.getRuntimeConfig(accountId)
    if (!config) return null
    return {
      provider: config.provider,
      model: config.model,
      maskedApiKey: maskedKey(config.apiKey),
    }
  }
  static async getRuntimeConfig(accountId: string): Promise<RuntimeModelConfig | null> {
    const record = await this.find(accountId)
    if (!record) return null
    return {
      provider: providerName,
      model: record.model,
      apiKey: decryptApiKey(record.encryptedApiKey, this.requireKey()),
    }
  }
  static async replace(accountId: string, input: ModelConfigInput): Promise<ModelConfigView> {
    if (input.provider !== providerName) {
      throw new BusinessError("MODEL_PROVIDER_INVALID", "目前仅支持 DeepSeek 服务商")
    }
    const model = input.model.trim()
    if (!supportedModels.has(model)) {
      throw new BusinessError("MODEL_NAME_INVALID", "请选择模型列表中可用于 Agent 的模型")
    }
    const apiKey = readApiKey(input.apiKey)
    const key = this.requireKey()
    const encryptedApiKey = encryptApiKey(apiKey, key)
    await this.save(accountId, { model, encryptedApiKey })
    return { provider: providerName, model, maskedApiKey: maskedKey(apiKey) }
  }

  static async listModels(value: string, fetcher: Fetcher = fetch) {
    const apiKey = readApiKey(value)
    let payload: unknown
    try {
      const response = await fetcher(`${providerUrl}/models`, {
        method: "GET",
        headers: { authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(10_000),
      })
      if (!response.ok) {
        throw new BusinessError(
          "MODEL_PROVIDER_REJECTED",
          `获取模型列表失败（HTTP ${response.status}），请检查 API Key 后重试`,
        )
      }
      payload = await response.json()
    } catch (error) {
      if (error instanceof BusinessError) throw error
      throw new BusinessError("MODEL_PROVIDER_UNAVAILABLE", "无法获取模型列表，请稍后重试")
    }

    const result = DeepSeekModelsResponse(payload)
    if (result instanceof type.errors) {
      throw new BusinessError("MODEL_PROVIDER_UNAVAILABLE", "模型列表响应格式无效，请稍后重试")
    }
    const models = result.data
      .filter(({ id }) => supportedModels.has(id))
      .map(({ id, name }) => ({ id, name: name ?? id }))
    if (models.length === 0) {
      throw new BusinessError("MODEL_LIST_EMPTY", "DeepSeek 未返回可用于 Agent 的模型")
    }
    return { models }
  }

  static async test(
    accountId: string,
    fetcher: Fetcher = fetch,
  ): Promise<{ ok: true; message: string }> {
    const config = await this.getRuntimeConfig(accountId)
    if (!config) throw new BusinessError("MODEL_CONFIG_MISSING", "请先保存模型服务配置")
    let response: Response
    try {
      response = await fetcher(`${providerUrl}/chat/completions`, {
        method: "POST",
        headers: { authorization: `Bearer ${config.apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          model: config.model,
          messages: [{ role: "user", content: "Reply with OK." }],
          max_tokens: 2,
        }),
        signal: AbortSignal.timeout(10_000),
      })
    } catch {
      throw new BusinessError("MODEL_PROVIDER_UNAVAILABLE", "无法连接模型服务，请检查网络后重试")
    }
    if (!response.ok) {
      throw new BusinessError(
        "MODEL_PROVIDER_REJECTED",
        `服务商验证失败（HTTP ${response.status}），请检查 API Key 和模型名称`,
      )
    }
    return { ok: true, message: "模型服务连接成功" }
  }
  static async delete(accountId: string): Promise<void> {
    await sql.createDelete(AccountModelConfig, (config) => config.accountId.eq(accountId)).execute()
  }

  private static async find(accountId: string): Promise<StoredModelConfig | undefined> {
    return (
      (await sql
        .createQuery(AccountModelConfig, (q, config) => {
          q.where(config.accountId.eq(accountId))
          return q.select(config.fetch(storedConfigView))
        })
        .fetchOptional()) ?? undefined
    )
  }

  private static async save(accountId: string, value: StoredModelConfig): Promise<void> {
    // ts-grm 0.0.15 validates conflict keys against the relation name at runtime,
    // but exposes only the derived foreign key name in its insert types.
    const accountKey = "account" as "accountId"
    await sql.execute(() =>
      sql
        .createInsert(
          AccountModelConfig,
          "id",
          accountKey,
          "provider",
          "model",
          "encryptedApiKey",
          "updatedAt",
        )
        .row(nextId(), accountId, providerName, value.model, value.encryptedApiKey, new Date())
        .onConflict(accountKey)
        .doUpdate((u) => {
          u.update("provider", u.new.provider)
          u.update("model", u.new.model)
          u.update("encryptedApiKey", u.new.encryptedApiKey)
          u.update("updatedAt", u.new.updatedAt)
        })
        .execute(),
    )
  }
}
