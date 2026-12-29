import { type } from "arktype";
import type { UnwrapSchema } from "elysia";

export const AdmissionRiskModel = {
  score: type({
    modelVersion: "string?",
    application: "object",
  }),
};

export type AdmissionRiskRequest = UnwrapSchema<typeof AdmissionRiskModel.score> & {
  application: Record<string, unknown>;
};

export type AdmissionRiskResponse =
  | {
      status: "scored";
      modelVersion: string;
      admissionReferenceProbability: number;
      confidence: "low" | "moderate";
      evidence: {
        temporalHoldoutRows: number;
        rocAuc: number;
        brierScore: number;
        knownFeatureCount: number;
        suppliedFeatureCount: number;
      };
    }
  | { status: "refused"; modelVersion: string; reason: string }
  | {
      status: "unavailable";
      reason: "scoring_service_unavailable";
      fallback: "historical_statistics";
    };
