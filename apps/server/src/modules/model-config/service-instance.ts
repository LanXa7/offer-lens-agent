import { pool } from "../../db";
import { createModelConfigService } from "./service";

export const modelConfigService = createModelConfigService(
  {
    async find(accountId) {
      const result = await pool.query<{ model: string; encrypted_api_key: string }>(
        "select model, encrypted_api_key from account_model_config where account_id = $1",
        [accountId],
      );
      const row = result.rows[0];
      return row ? { model: row.model, encryptedApiKey: row.encrypted_api_key } : undefined;
    },
    async save(accountId, value) {
      await pool.query(
        `insert into account_model_config (account_id, provider, model, encrypted_api_key, updated_at)
       values ($1, 'deepseek', $2, $3, now())
       on conflict (account_id) do update set provider = excluded.provider, model = excluded.model,
         encrypted_api_key = excluded.encrypted_api_key, updated_at = now()`,
        [accountId, value.model, value.encryptedApiKey],
      );
    },
    async remove(accountId) {
      await pool.query("delete from account_model_config where account_id = $1", [accountId]);
    },
  },
  process.env.MODEL_CONFIG_ENCRYPTION_KEY,
);
