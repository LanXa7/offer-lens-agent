import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { dto } from "@ts-grm/core";
import { AccountModelConfig } from "../../model/account";
import { nextId } from "../../shared/id";
import { BusinessError } from "../../error/business-error";
const getSql = async () => (await import("../../db")).sql;

const providerUrl = "https://api.deepseek.com/chat/completions";
const providerName = "deepseek" as const;

export type ModelConfigInput = { provider: string; model: string; apiKey: string };
export type ModelConfigView = {
  provider: typeof providerName;
  model: string;
  maskedApiKey: string;
} | null;
export type StoredModelConfig = { model: string; encryptedApiKey: string };
export type RuntimeModelConfig = { provider: typeof providerName; model: string; apiKey: string };
export type Fetcher = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

const storedConfigView = dto.view(AccountModelConfig, (config) => [
  config.model,
  config.encryptedApiKey,
]);

function encryptionKey(encodedKey: string): Buffer {
  const key = Buffer.from(encodedKey, "base64");
  if (
    key.length !== 32 ||
    key.toString("base64").replace(/=+$/, "") !== encodedKey.replace(/=+$/, "")
  ) {
    throw new BusinessError("MODEL_CONFIG_UNAVAILABLE", "模型配置加密未正确设置，请联系管理员");
  }
  return key;
}

export function encryptApiKey(apiKey: string, encodedKey: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(encodedKey), iv);
  const ciphertext = Buffer.concat([cipher.update(apiKey, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function decryptApiKey(value: string, encodedKey: string): string {
  const [ivText, tagText, ciphertextText] = value.split(".");
  if (!ivText || !tagText || !ciphertextText) {
    throw new BusinessError("MODEL_CONFIG_UNAVAILABLE", "模型配置无法解密，请重新设置 API Key");
  }
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      encryptionKey(encodedKey),
      Buffer.from(ivText, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tagText, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextText, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new BusinessError("MODEL_CONFIG_UNAVAILABLE", "模型配置无法解密，请重新设置 API Key");
  }
}

function maskedKey(apiKey: string): string {
  return `••••••••${apiKey.slice(-4)}`;
}

export class ModelConfigBusinessService {
  private static requireKey(): string {
    const encodedKey = process.env.MODEL_CONFIG_ENCRYPTION_KEY;
    if (!encodedKey) {
      throw new BusinessError("MODEL_CONFIG_UNAVAILABLE", "模型配置加密未正确设置，请联系管理员");
    }
    encryptionKey(encodedKey);
    return encodedKey;
  }

  static async get(accountId: string): Promise<ModelConfigView> {
    const record = await this.find(accountId);
    if (!record) return null;
    const apiKey = decryptApiKey(record.encryptedApiKey, this.requireKey());
    return { provider: providerName, model: record.model, maskedApiKey: maskedKey(apiKey) };
  }
  static async getRuntimeConfig(accountId: string): Promise<RuntimeModelConfig | null> {
    const record = await this.find(accountId);
    if (!record) return null;
    return {
      provider: providerName,
      model: record.model,
      apiKey: decryptApiKey(record.encryptedApiKey, this.requireKey()),
    };
  }
  static async replace(accountId: string, input: ModelConfigInput): Promise<ModelConfigView> {
    if (input.provider !== providerName) {
      throw new BusinessError("MODEL_PROVIDER_INVALID", "目前仅支持 DeepSeek 服务商");
    }
    const model = input.model.trim();
    const apiKey = input.apiKey.trim();
    if (!/^[a-zA-Z0-9._-]{1,100}$/.test(model)) {
      throw new BusinessError(
        "MODEL_NAME_INVALID",
        "模型名称只能包含字母、数字、点、下划线和连字符",
      );
    }
    if (apiKey.length < 12 || apiKey.length > 512 || /[\s\r\n]/.test(apiKey)) {
      throw new BusinessError("MODEL_API_KEY_INVALID", "API Key 格式无效");
    }
    const key = this.requireKey();
    const encryptedApiKey = encryptApiKey(apiKey, key);
    await this.save(accountId, { model, encryptedApiKey });
    return { provider: providerName, model, maskedApiKey: maskedKey(apiKey) };
  }
  static async test(
    accountId: string,
    fetcher: Fetcher = fetch,
  ): Promise<{ ok: true; message: string }> {
    const record = await this.find(accountId);
    if (!record) throw new BusinessError("MODEL_CONFIG_MISSING", "请先保存模型服务配置");
    const apiKey = decryptApiKey(record.encryptedApiKey, this.requireKey());
    let response: Response;
    try {
      response = await fetcher(providerUrl, {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          model: record.model,
          messages: [{ role: "user", content: "Reply with OK." }],
          max_tokens: 2,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new BusinessError("MODEL_PROVIDER_UNAVAILABLE", "无法连接模型服务，请检查网络后重试");
    }
    if (!response.ok) {
      throw new BusinessError(
        "MODEL_PROVIDER_REJECTED",
        `服务商验证失败（HTTP ${response.status}），请检查 API Key 和模型名称`,
      );
    }
    return { ok: true, message: "模型服务连接成功" };
  }
  static async delete(accountId: string): Promise<void> {
    const sql = await getSql();
    await sql
      .createDelete(AccountModelConfig, (config) => config.accountId.eq(accountId))
      .execute();
  }

  private static async find(accountId: string): Promise<StoredModelConfig | undefined> {
    const sql = await getSql();
    return (
      (await sql
        .createQuery(AccountModelConfig, (q, config) => {
          q.where(config.accountId.eq(accountId));
          return q.select(config.fetch(storedConfigView));
        })
        .fetchOptional()) ?? undefined
    );
  }

  private static async save(accountId: string, value: StoredModelConfig): Promise<void> {
    const sql = await getSql();
    await sql
      .createInsert(
        AccountModelConfig,
        "id",
        "accountId",
        "provider",
        "model",
        "encryptedApiKey",
        "updatedAt",
      )
      .row(nextId(), accountId, providerName, value.model, value.encryptedApiKey, new Date())
      .onConflict("accountId")
      .doUpdate(({ new: config, update }) => {
        update("provider", config.provider);
        update("model", config.model);
        update("encryptedApiKey", config.encryptedApiKey);
        update("updatedAt", config.updatedAt);
      })
      .execute();
  }
}

/**
 * Test seam for provider behavior. Production routes use ModelConfigBusinessService directly.
 */
export function createModelConfigService(
  storage: {
    find(accountId: string): Promise<StoredModelConfig | undefined>;
    save(accountId: string, value: StoredModelConfig): Promise<void>;
    remove(accountId: string): Promise<void>;
  },
  encodedKey: string | undefined,
  fetcher: Fetcher = fetch,
) {
  const requireStorageKey = () => {
    if (!encodedKey)
      throw new BusinessError("MODEL_CONFIG_UNAVAILABLE", "模型配置加密未正确设置，请联系管理员");
    encryptionKey(encodedKey);
    return encodedKey;
  };
  return {
    async get(accountId: string): Promise<ModelConfigView> {
      const record = await storage.find(accountId);
      if (!record) return null;
      const key = decryptApiKey(record.encryptedApiKey, requireStorageKey());
      return { provider: providerName, model: record.model, maskedApiKey: maskedKey(key) };
    },
    async getRuntimeConfig(accountId: string): Promise<RuntimeModelConfig | null> {
      const record = await storage.find(accountId);
      if (!record) return null;
      return {
        provider: providerName,
        model: record.model,
        apiKey: decryptApiKey(record.encryptedApiKey, requireStorageKey()),
      };
    },
    async replace(accountId: string, input: ModelConfigInput): Promise<ModelConfigView> {
      if (input.provider !== providerName)
        throw new BusinessError("MODEL_PROVIDER_INVALID", "目前仅支持 DeepSeek 服务商");
      const model = input.model.trim();
      const apiKey = input.apiKey.trim();
      if (!/^[a-zA-Z0-9._-]{1,100}$/.test(model))
        throw new BusinessError(
          "MODEL_NAME_INVALID",
          "模型名称只能包含字母、数字、点、下划线和连字符",
        );
      if (apiKey.length < 12 || apiKey.length > 512 || /[\s\r\n]/.test(apiKey))
        throw new BusinessError("MODEL_API_KEY_INVALID", "API Key 格式无效");
      await storage.save(accountId, {
        model,
        encryptedApiKey: encryptApiKey(apiKey, requireStorageKey()),
      });
      return { provider: providerName, model, maskedApiKey: maskedKey(apiKey) };
    },
    async test(accountId: string): Promise<{ ok: true; message: string }> {
      const record = await storage.find(accountId);
      if (!record) throw new BusinessError("MODEL_CONFIG_MISSING", "请先保存模型服务配置");
      const apiKey = decryptApiKey(record.encryptedApiKey, requireStorageKey());
      let response: Response;
      try {
        response = await fetcher(providerUrl, {
          method: "POST",
          headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
          body: JSON.stringify({
            model: record.model,
            messages: [{ role: "user", content: "Reply with OK." }],
            max_tokens: 2,
          }),
          signal: AbortSignal.timeout(10_000),
        });
      } catch {
        throw new BusinessError("MODEL_PROVIDER_UNAVAILABLE", "无法连接模型服务，请检查网络后重试");
      }
      if (!response.ok)
        throw new BusinessError(
          "MODEL_PROVIDER_REJECTED",
          `服务商验证失败（HTTP ${response.status}），请检查 API Key 和模型名称`,
        );
      return { ok: true, message: "模型服务连接成功" };
    },
    async delete(accountId: string) {
      await storage.remove(accountId);
    },
  };
}
