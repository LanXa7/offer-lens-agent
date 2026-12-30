import { afterEach, describe, expect, it, vi } from "vitest"
import { Elysia } from "elysia"
import { offerCardsModule } from "../src/modules/offer-cards"
import { OfferCardsBusinessService } from "../src/modules/offer-cards/service"
import { jwtPlugin } from "../src/plugins/jwt"
import { PageInput } from "../src/shared/page-input"

vi.mock("../src/db", () => ({ sql: {} }))

afterEach(() => vi.restoreAllMocks())

async function authorizationHeaders() {
  const signer = new Elysia().use(jwtPlugin()).get("/token", ({ jwt }) => jwt.sign({ sub: "123" }))
  const token = await (await signer.handle(new Request("http://localhost/token"))).text()
  return { authorization: `Bearer ${token}` }
}

describe("historical OfferCard API", () => {
  it("passes filters and zero-based pagination to the business service", async () => {
    const page = vi.spyOn(OfferCardsBusinessService, "page").mockResolvedValue({
      items: [],
      total: 1,
      pageIndex: 1,
      pageSize: 10,
    })
    const response = await offerCardsModule().handle(
      new Request("http://localhost/offers/", {
        method: "POST",
        headers: { "content-type": "application/json", ...(await authorizationHeaders()) },
        body: JSON.stringify({
          school: "North",
          admissionYear: "2022",
          pageIndex: 1,
          pageSize: 10,
        }),
      }),
    )

    expect(response.status).toBe(200)
    expect(page.mock.calls[0]?.[0]).toBeInstanceOf(PageInput)
    expect(page).toHaveBeenCalledWith(
      expect.objectContaining({
        pageIndex: 1,
        pageSize: 10,
        filters: expect.objectContaining({ school: "North", admissionYear: "2022" }),
      }),
    )
    expect(await response.json()).toMatchObject({
      total: 1,
      pageIndex: 1,
      pageSize: 10,
    })
  })

  it.each([
    { input: { pageIndex: 0, pageSize: 10 }, pageIndex: 0, pageSize: 10 },
    { input: { pageIndex: 2.5, pageSize: 10.5 }, pageIndex: 2, pageSize: 10 },
    { input: { pageIndex: 3, pageSize: 0 }, pageIndex: 3, pageSize: 1 },
    { input: { pageIndex: -4, pageSize: 500 }, pageIndex: 0, pageSize: 100 },
    { input: {}, pageIndex: 0, pageSize: 20 },
  ])("bounds page parameters for %s", async ({ input, pageIndex, pageSize }) => {
    const page = vi.spyOn(OfferCardsBusinessService, "page").mockResolvedValue({
      items: [],
      total: 0,
      pageIndex,
      pageSize,
    })
    const response = await offerCardsModule().handle(
      new Request("http://localhost/offers/", {
        method: "POST",
        headers: { "content-type": "application/json", ...(await authorizationHeaders()) },
        body: JSON.stringify(input),
      }),
    )

    expect(response.status).toBe(200)
    expect(page).toHaveBeenCalledWith(expect.objectContaining({ pageIndex, pageSize }))
  })

  it("returns a not-found response for a missing detail record", async () => {
    vi.spyOn(OfferCardsBusinessService, "detail").mockResolvedValue(null)
    const response = await offerCardsModule().handle(
      new Request("http://localhost/offers/missing", { headers: await authorizationHeaders() }),
    )

    expect(response.status).toBe(404)
  })

  it("returns filter options only to authenticated users", async () => {
    const options = {
      degrees: ["MS", "PhD"],
      admissionYears: ["2025", "2024"],
      results: ["AD无奖", "Reject"],
    }
    const filterOptions = vi
      .spyOn(OfferCardsBusinessService, "filterOptions")
      .mockResolvedValue(options)
    const app = offerCardsModule()
    const url = "http://localhost/offers/filter-options"

    const unauthorized = await app.handle(new Request(url))
    expect(unauthorized.status).toBe(401)
    expect(filterOptions).not.toHaveBeenCalled()

    const response = await app.handle(new Request(url, { headers: await authorizationHeaders() }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(options)
    expect(filterOptions).toHaveBeenCalledOnce()
  })

  it("requires authentication before reading historical offers", async () => {
    const page = vi.spyOn(OfferCardsBusinessService, "page")
    const response = await offerCardsModule().handle(
      new Request("http://localhost/offers/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
    )

    expect(response.status).toBe(401)
    expect(page).not.toHaveBeenCalled()
  })
})
