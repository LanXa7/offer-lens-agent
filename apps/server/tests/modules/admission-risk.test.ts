import { describe, expect, it, vi } from "vitest"
import { scoreAdmissionRisk } from "../../src/modules/admission-risk/service"

describe("admission risk adapter", () => {
  it("returns the versioned confidence response from the scoring service", async () => {
    const fetcher = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            status: "scored",
            modelVersion: "admission-risk-logistic-v1",
            admissionReferenceProbability: 0.64,
            confidence: "moderate",
            evidence: {
              temporalHoldoutRows: 1266,
              rocAuc: 0.62,
              brierScore: 0.21,
              knownFeatureCount: 4,
              suppliedFeatureCount: 5,
            },
          }),
          { status: 200 },
        ),
    )

    await expect(
      scoreAdmissionRisk({ application: { degree: "MS" } }, fetcher),
    ).resolves.toMatchObject({
      status: "scored",
      confidence: "moderate",
      admissionReferenceProbability: 0.64,
    })
  })

  it("falls back to historical statistics when scoring is unavailable", async () => {
    const fetcher = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
      async (_input: RequestInfo | URL, _init?: RequestInit): Promise<Response> => {
        throw new Error("service down")
      },
    )

    await expect(scoreAdmissionRisk({ application: { degree: "MS" } }, fetcher)).resolves.toEqual({
      status: "unavailable",
      reason: "scoring_service_unavailable",
      fallback: "historical_statistics",
    })
  })
})
