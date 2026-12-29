import { type } from "arktype";
import type { UnwrapSchema } from "elysia";

export const AuthModel = {
  requestCode: type({ email: "string.email" }),
  verifyCode: type({
    email: "string.email",
    code: "string.numeric",
  }).narrow(({ code }) => /^\d{6}$/.test(code)),
};

export type AuthModel = {
  [k in keyof typeof AuthModel]: UnwrapSchema<(typeof AuthModel)[k]>;
};
