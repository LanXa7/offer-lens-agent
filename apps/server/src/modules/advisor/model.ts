import { type } from "arktype";
import type { UnwrapSchema } from "elysia";

export const AdvisorModel = {
  ask: type({ question: "string > 0 & string <= 4000" }),
};

export type AdvisorModel = {
  [key in keyof typeof AdvisorModel]: UnwrapSchema<(typeof AdvisorModel)[key]>;
};
