import { afterEach, describe, expect, it, vi } from "vitest"
import { offerCardsModule } from "../src/modules/offer-cards"
import { OfferCardsBusinessService } from "../src/modules/offer-cards/service"

vi.mock("../src/db", () => ({ sql: {} }))

afterEach(() => vi.restoreAllMocks())

describe("historical OfferCard API", () => {
  it("passes filters and zero-based pagination to the business service", async () => {
    const list = vi.spyOn(OfferCardsBusinessService, "list").mockResolvedValue({
      items: [],
      total: 1,
      pageIndex: 1,
      pageSize: 10,
      coverage: { admissionYears: ["2022"], resultCounts: { Admit: 1 } },
    })
    const response = await offerCardsModule().handle(
      new Request(
        "http://localhost/offers/?school=North&admissionYear=2022&pageIndex=1&pageSize=10",
      ),
    )

    expect(response.status).toBe(200)
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({
        school: "North",
        admissionYear: "2022",
        pageIndex: 1,
        pageSize: 10,
      }),
    )
    expect(await response.json()).toMatchObject({
      total: 1,
      pageIndex: 1,
      pageSize: 10,
      coverage: { admissionYears: ["2022"] },
    })
  })

  it.each([
    { query: "pageIndex=0&pageSize=10", pageIndex: 0, pageSize: 10 },
    { query: "pageIndex=3&pageSize=0", pageIndex: 3, pageSize: 1 },
    { query: "pageIndex=-4&pageSize=500", pageIndex: 0, pageSize: 100 },
    { query: "pageIndex=invalid&pageSize=invalid", pageIndex: 0, pageSize: 20 },
    { query: "", pageIndex: 0, pageSize: 20 },
  ])("bounds page parameters for %s", async ({ query, pageIndex, pageSize }) => {
    const list = vi.spyOn(OfferCardsBusinessService, "list").mockResolvedValue({
      items: [],
      total: 0,
      pageIndex,
      pageSize,
      coverage: { admissionYears: [], resultCounts: {} },
    })
    const response = await offerCardsModule().handle(
      new Request("http://localhost/offers/?" + query),
    )

    expect(response.status).toBe(200)
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ pageIndex, pageSize }))
  })

  it("returns a not-found response for a missing detail record", async () => {
    vi.spyOn(OfferCardsBusinessService, "detail").mockResolvedValue(null)
    const response = await offerCardsModule().handle(new Request("http://localhost/offers/missing"))

    expect(response.status).toBe(404)
  })
})
