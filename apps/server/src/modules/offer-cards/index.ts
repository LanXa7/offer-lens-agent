import { Elysia } from "elysia"
import { userContext } from "../../plugins/user-context"
import { offerCardsModels } from "./model"
import { OfferCardsBusinessService } from "./service"

export function offerCardsModule() {
  return new Elysia({ prefix: "/offers" })
    .use(userContext())
    .guard({ requireAccount: "请先登录后查看历史 Offer" })
    .model(offerCardsModels)
    .post("/", { body: "search" }, ({ body }) => OfferCardsBusinessService.page(body))
    .get("/filter-options", () => OfferCardsBusinessService.filterOptions())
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
