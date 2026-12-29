import { Elysia } from "elysia";
import { offerCardsModels } from "./model";
import { OfferCardsBusinessService, type OfferSearch } from "./service";

type OfferCardsQuery = Omit<OfferSearch, "page" | "pageSize"> & {
  page?: string | null;
  pageSize?: string | null;
};

export function offerCardsModule(legacyRepository?: import("./service").OfferCardsRepository) {
  return new Elysia({ prefix: "/offers" })
    .model(offerCardsModels)
    .get("/", { query: "search" }, ({ query }: { query: OfferCardsQuery }) =>
      (legacyRepository?.list ?? OfferCardsBusinessService.list)({
        ...query,
        page: Math.max(1, Number(query.page) || 1),
        pageSize: Math.max(1, Math.min(100, Number(query.pageSize) || 20)),
      }),
    )
    .get("/:offerId", ({ params, set }) =>
      (legacyRepository?.detail ?? OfferCardsBusinessService.detail)(params.offerId).then(
        (offer) => {
          if (!offer) {
            set.status = 404;
            return { error: "OfferCard not found" };
          }
          return offer;
        },
      ),
    );
}

export const offerCardsModuleInstance = offerCardsModule();
