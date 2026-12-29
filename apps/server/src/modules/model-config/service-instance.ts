import { sql } from "../../db";
import { AccountModelConfig } from "../../model/account";
import { nextId } from "../../shared/id";
import { createModelConfigService } from "./service";

export const modelConfigService = createModelConfigService(
  {
    async find(accountId) {
      const record = await sql
        .createQuery(AccountModelConfig, (q, config) => {
          q.where(config.accountId.eq(accountId));
          return q.select({ model: config.model, encryptedApiKey: config.encryptedApiKey });
        })
        .fetchOptional();
      return record ?? undefined;
    },
    async save(accountId, value) {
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
        .row(nextId(), accountId, "deepseek", value.model, value.encryptedApiKey, new Date())
        .onConflict("accountId")
        .doUpdate(({ new: config, update }) => {
          update("provider", config.provider);
          update("model", config.model);
          update("encryptedApiKey", config.encryptedApiKey);
          update("updatedAt", config.updatedAt);
        })
        .execute();
    },
    async remove(accountId) {
      await sql
        .createDelete(AccountModelConfig, (config) => config.accountId.eq(accountId))
        .execute();
    },
  },
  process.env.MODEL_CONFIG_ENCRYPTION_KEY,
);
