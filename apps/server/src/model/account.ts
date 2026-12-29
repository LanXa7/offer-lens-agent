import { model, prop } from "@ts-grm/core";
import { nextId } from "../shared/id";

export const Account = model(
  "Account",
  "id",
  class {
    /**
     * 账号的全局唯一 Snowflake 标识。
     */
    id = prop.i64().asString();

    /**
     * 用于识别和联系账号的邮箱地址。
     */
    email = prop.text();
  },
  (account) => {
    account.id(nextId);
    account.unique("email");
  },
);

export const AccountModelConfig = model(
  "AccountModelConfig",
  "id",
  class {
    /**
     * 模型服务配置的全局唯一 Snowflake 标识。
     */
    id = prop.i64().asString();

    /**
     * 模型服务配置所属账号。
     */
    account = prop.m2o(Account).joinColumns({ cascade: "DELETE" });

    /**
     * 配置使用的 OpenAI-compatible 服务商预设。
     */
    provider = prop.text();

    /**
     * 服务商提供的模型标识。
     */
    model = prop.text();

    /**
     * 使用部署密钥加密后的服务商 API Key。
     */
    encryptedApiKey = prop.text();

    /**
     * 模型服务配置的最近更新时间。
     */
    updatedAt = prop.dt();
  },
  (config) => {
    config.id(nextId);
    config.unique("account");
  },
);
