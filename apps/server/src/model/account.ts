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
