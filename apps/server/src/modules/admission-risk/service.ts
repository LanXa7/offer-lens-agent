import type { AdmissionRiskRequest, AdmissionRiskResponse } from "./model";

type Fetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export async function scoreAdmissionRisk(
  request: AdmissionRiskRequest,
  fetcher: Fetcher = fetch,
): Promise<AdmissionRiskResponse> {
  const endpoint = process.env.ADMISSION_RISK_SERVICE_URL ?? "http://127.0.0.1:8091/v1/score";
  try {
    const response = await fetcher(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error(`Scoring service returned ${response.status}`);
    const result = (await response.json()) as AdmissionRiskResponse;
    if (
      result.status === "scored" &&
      (result.admissionReferenceProbability < 0 || result.admissionReferenceProbability > 1)
    ) {
      throw new Error("Scoring service returned an invalid probability");
    }
    return result;
  } catch {
    return {
      status: "unavailable",
      reason: "scoring_service_unavailable",
      fallback: "historical_statistics",
    };
  }
}
