import { Elysia } from "elysia"
import { offerCardsModels } from "./model"
import { OfferCardsBusinessService } from "./service"

export function offerCardsModule() {
  return new Elysia({ prefix: "/offers" })
    .model(offerCardsModels)
    .post("/", { body: "search" }, ({ body }) => OfferCardsBusinessService.page(body))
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
