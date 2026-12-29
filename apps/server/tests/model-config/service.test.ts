import { describe, expect, it, vi } from "vitest";
import {
  createModelConfigService,
  encryptApiKey,
  decryptApiKey,
} from "../../src/modules/model-config/service";

const key = Buffer.alloc(32, 7).toString("base64");

function setup() {
  const records = new Map<string, { model: string; encryptedApiKey: string }>();
  const repository = {
    find: vi.fn<
      (accountId: string) => Promise<{ model: string; encryptedApiKey: string } | undefined>
    >(async (accountId: string) => records.get(accountId)),
    save: vi.fn<
      (accountId: string, value: { model: string; encryptedApiKey: string }) => Promise<void>
    >(async (accountId: string, value: { model: string; encryptedApiKey: string }) => {
      records.set(accountId, value);
    }),
    remove: vi.fn<(accountId: string) => Promise<void>>(async (accountId: string) => {
      records.delete(accountId);
    }),
  };
  const service = createModelConfigService(
    repository,
    key,
    async () =>
      ({
        ok: true,
        status: 200,
        json: async () => ({ model: "deepseek-chat" }),
      }) as Response,
  );
  return { service, repository, records };
}

describe("model provider configuration", () => {
  it("encrypts API keys with authenticated encryption", () => {
    const encrypted = encryptApiKey("secret-token", key);
    expect(encrypted).not.toContain("secret-token");
    expect(decryptApiKey(encrypted, key)).toBe("secret-token");
  });

  it("masks credentials and keeps configurations isolated by account", async () => {
    const { service, repository } = setup();
    await service.replace("account-a", {
      provider: "deepseek",
      model: "deepseek-chat",
      apiKey: "deepseek-key-account-a-123",
    });
    await service.replace("account-b", {
      provider: "deepseek",
      model: "deepseek-reasoner",
      apiKey: "deepseek-key-account-b-456",
    });

    expect(await service.get("account-a")).toEqual({
      provider: "deepseek",
      model: "deepseek-chat",
      maskedApiKey: "••••••••-123",
    });
    expect(await service.get("account-b")).toEqual({
      provider: "deepseek",
      model: "deepseek-reasoner",
      maskedApiKey: "••••••••-456",
    });
    expect(repository.find).toHaveBeenCalledWith("account-a");
    expect(JSON.stringify(await service.get("account-a"))).not.toContain(
      "deepseek-key-account-a-123",
    );
    expect(await service.getRuntimeConfig("account-a")).toEqual({
      provider: "deepseek",
      model: "deepseek-chat",
      apiKey: "deepseek-key-account-a-123",
    });
    expect(await service.getRuntimeConfig("account-b")).toMatchObject({
      model: "deepseek-reasoner",
      apiKey: "deepseek-key-account-b-456",
    });
  });

  it("tests the saved provider connection without exposing its key", async () => {
    const { service } = setup();
    await service.replace("account-a", {
      provider: "deepseek",
      model: "deepseek-chat",
      apiKey: "deepseek-key-account-a-123",
    });
    expect(await service.test("account-a")).toEqual({ ok: true, message: "模型服务连接成功" });
  });

  it("replaces and deletes credentials, and reports provider failures safely", async () => {
    const { service, records } = setup();
    await service.replace("account-a", {
      provider: "deepseek",
      model: "deepseek-chat",
      apiKey: "deepseek-key-old-123456",
    });
    await service.replace("account-a", {
      provider: "deepseek",
      model: "deepseek-reasoner",
      apiKey: "deepseek-key-new-123456",
    });
    expect((await service.get("account-a"))?.model).toBe("deepseek-reasoner");
    await service.delete("account-a");
    expect(records.has("account-a")).toBe(false);

    const failing = createModelConfigService(
      {
        find: async () => ({
          model: "deepseek-chat",
          encryptedApiKey: encryptApiKey("deepseek-private-key-123456", key),
        }),
        save: async () => {},
        remove: async () => {},
      },
      key,
      async () =>
        ({
          ok: false,
          status: 401,
          json: async () => ({ error: { message: "sk-private rejected" } }),
        }) as Response,
    );
    await expect(failing.test("account-a")).rejects.toThrow(
      "服务商验证失败（HTTP 401），请检查 API Key 和模型名称",
    );
  });

  it("rejects invalid provider, model, key, and encryption configuration", async () => {
    const { service } = setup();
    await expect(
      service.replace("account-a", { provider: "other", model: "m", apiKey: "secret" }),
    ).rejects.toThrow("目前仅支持 DeepSeek 服务商");
    await expect(
      service.replace("account-a", { provider: "deepseek", model: "", apiKey: "secret" }),
    ).rejects.toThrow("模型名称只能包含字母、数字、点、下划线和连字符");
    await expect(
      service.replace("account-a", { provider: "deepseek", model: "m", apiKey: "short" }),
    ).rejects.toThrow("API Key 格式无效");
    expect(() => encryptApiKey("secret", "bad-key")).toThrow(
      "模型配置加密未正确设置，请联系管理员",
    );
  });
});
