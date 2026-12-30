import { type } from "arktype"
import type { UnwrapSchema } from "elysia"

export const ModelConfigModel = {
  replace: type({ provider: "string", model: "string", apiKey: "string" }),
  listModels: type({ apiKey: "string" }),
}

export const DeepSeekModelsResponse = type({
  data: type({ id: "string", "name?": "string" }).array(),
})

export type ModelConfigModel = {
  [k in keyof typeof ModelConfigModel]: UnwrapSchema<(typeof ModelConfigModel)[k]>
}
