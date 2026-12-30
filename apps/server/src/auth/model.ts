import { type } from "arktype"
import type { UnwrapSchema } from "elysia"

export const AuthModel = {
  requestCode: type({ email: "string.email" }),
  verifyCode: type({
    email: "string.email",
    code: /^[0-9]{6}$/,
  }),
}

export type AuthModel = {
  [k in keyof typeof AuthModel]: UnwrapSchema<(typeof AuthModel)[k]>
}
