import { type } from "arktype";
import type { UnwrapSchema } from "elysia";

export const ModelConfigModel = {
  replace: type({ provider: "string", model: "string", apiKey: "string" }),
};

export type ModelConfigModel = {
  [k in keyof typeof ModelConfigModel]: UnwrapSchema<(typeof ModelConfigModel)[k]>;
};
