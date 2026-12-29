import { describe, expect, it, vi } from "vitest";
import { offerCardsModule } from "../src/modules/offer-cards";
import type { OfferCardsRepository } from "../src/modules/offer-cards/service";

describe("historical OfferCard API", () => {
  it("passes search filters and pagination to the repository and returns coverage", async () => {
    const list = vi.fn().mockResolvedValue({
      items: [
        { id: "case-1", school: "North University", schoolMapping: { status: "needs-review" } },
      ],
      total: 1,
      page: 2,
      pageSize: 10,
      coverage: { admissionYears: ["2022"], resultCounts: { Admit: 1 } },
    });
    const repository = { list, detail: vi.fn() } as unknown as OfferCardsRepository;
    const response = await offerCardsModule(repository).handle(
      new Request("http://localhost/offers/?school=North&admissionYear=2022&page=2&pageSize=10"),
    );
    expect(response.status).toBe(200);
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({ school: "North", admissionYear: "2022", page: 2, pageSize: 10 }),
    );
    expect(await response.json()).toMatchObject({
      total: 1,
      coverage: { admissionYears: ["2022"] },
    });
  });

  it("returns a not-found response for a missing detail record", async () => {
    const repository = {
      list: vi.fn(),
      detail: vi.fn().mockResolvedValue(null),
    } as unknown as OfferCardsRepository;
    const response = await offerCardsModule(repository).handle(
      new Request("http://localhost/offers/missing"),
    );

    expect(response.status).toBe(404);
  });
});
