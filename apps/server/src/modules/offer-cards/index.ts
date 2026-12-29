import { Elysia } from "elysia"
import { offerCardsModels } from "./model"
import { OfferCardsBusinessService, type OfferSearch } from "./service"

type OfferCardsQuery = Omit<OfferSearch, "pageIndex" | "pageSize"> & {
  pageIndex?: string | null
  pageSize?: string | null
}

function parsePageIndex(value: string | null | undefined): number {
  if (!value?.trim()) return 0
  const pageIndex = Number(value)
  return Number.isFinite(pageIndex) ? Math.max(0, Math.floor(pageIndex)) : 0
}

function parsePageSize(value: string | null | undefined): number {
  if (!value?.trim()) return 20
  const pageSize = Number(value)
  return Number.isFinite(pageSize) ? Math.max(1, Math.min(100, Math.floor(pageSize))) : 20
}

export function offerCardsModule() {
  return new Elysia({ prefix: "/offers" })
    .model(offerCardsModels)
    .get("/", { query: "search" }, ({ query }: { query: OfferCardsQuery }) =>
      OfferCardsBusinessService.list({
        ...query,
        pageIndex: parsePageIndex(query.pageIndex),
        pageSize: parsePageSize(query.pageSize),
      }),
    )
    .get("/:offerId", ({ params, set }) =>
      OfferCardsBusinessService.detail(params.offerId).then((offer) => {
        if (!offer) {
          set.status = 404
          return { error: "OfferCard not found" }
        }
        return offer
      }),
    )
}

export const offerCardsModuleInstance = offerCardsModule()
