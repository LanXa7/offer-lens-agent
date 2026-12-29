import { type } from "arktype";
import type { UnwrapSchema } from "elysia";

const optionalFilter = "string | null = null";

export const offerCardsModels = {
  search: type({
    q: optionalFilter,
    school: optionalFilter,
    program: optionalFilter,
    degree: optionalFilter,
    major: optionalFilter,
    admissionYear: optionalFilter,
    result: optionalFilter,
    pageIndex: "string | null = null",
    pageSize: "string | null = null",
  }),
};

export type OfferCardsInput = {
  [K in keyof typeof offerCardsModels]: UnwrapSchema<(typeof offerCardsModels)[K]>;
};
