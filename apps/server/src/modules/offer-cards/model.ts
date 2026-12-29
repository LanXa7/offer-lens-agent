import { type } from "arktype"
import type { UnwrapSchema } from "elysia"
import { normalizePageInput, pageInputSchema } from "../../shared/page-input"

const optionalFilter = "string | null = null"

const offerFilters = type({
  q: optionalFilter,
  school: optionalFilter,
  program: optionalFilter,
  degree: optionalFilter,
  major: optionalFilter,
  admissionYear: optionalFilter,
  result: optionalFilter,
})

export type OfferFilters = typeof offerFilters.inferIn

export const offerCardsModels = {
  search: offerFilters
    .merge(type({ pageIndex: "number = 0", pageSize: "number = 20" }))
    .pipe(({ pageIndex, pageSize, ...filters }) => ({
      ...normalizePageInput(pageIndex, pageSize),
      filters,
    }))
    .pipe(pageInputSchema(offerFilters)),
}

export type OfferCardsInput = {
  [K in keyof typeof offerCardsModels]: UnwrapSchema<(typeof offerCardsModels)[K]>
}
