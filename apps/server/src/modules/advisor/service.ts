import { readFile } from "node:fs/promises";
import { createModels } from "@earendil-works/pi-ai";
import { deepseekProvider } from "@earendil-works/pi-ai/providers/deepseek";
import { scoreAdmissionRisk } from "../admission-risk/service";
import { BusinessError } from "../../error/business-error";
import { resolveUnitedStatesSchools, type SchoolMapping } from "../../data/school-resolver";
import { ModelConfigBusinessService } from "../model-config/service";
import { OfferCardsBusinessService } from "../offer-cards/service";
import { StudentProfileBusinessService } from "../student-profile/service";
import { runAdvisor, type AdvisorRunResult } from "./runtime";
import type { AdvisorToolDependencies } from "./tools";

type MappingFile = { unitedStates?: SchoolMapping[] };

function normalizedName(value: string): string {
  return value
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

export async function resolveAgentSchool(name: string): Promise<unknown> {
  const path = new URL("../../../../../data/derived/school-mappings.json", import.meta.url);
  let mappings: SchoolMapping[];
  try {
    const file = JSON.parse(await readFile(path, "utf8")) as MappingFile;
    mappings = file.unitedStates ?? [];
  } catch {
    return {
      rawName: name,
      standardName: null,
      matchMethod: "unmatched",
      confidence: 0,
      reviewStatus: "needs-review",
      candidates: [],
      source: "school mappings unavailable",
    };
  }

  const key = normalizedName(name);
  const existing = mappings.filter((mapping) => normalizedName(mapping.rawName) === key);
  if (existing.length === 1) return { ...existing[0], source: "school-mappings.json" };
  if (existing.length > 1) {
    return {
      rawName: name,
      standardName: null,
      matchMethod: "ambiguous",
      confidence: 0.5,
      reviewStatus: "needs-review",
      candidates: existing.flatMap((mapping) => mapping.candidates),
      source: "school-mappings.json",
    };
  }

  const standardSchools = [
    ...new Map(
      mappings.flatMap((mapping) =>
        mapping.standardName && mapping.rankBand
          ? [
              [
                mapping.standardName,
                { standardName: mapping.standardName, rankBand: mapping.rankBand, aliases: [] },
              ],
            ]
          : [],
      ),
    ).values(),
  ];
  const resolved = resolveUnitedStatesSchools([name], standardSchools)[0];
  return { ...resolved, source: "school-mappings.json" };
}

export function createAdvisorDependencies(): AdvisorToolDependencies {
  return {
    getProfile: StudentProfileBusinessService.getProfile,
    listOffers: OfferCardsBusinessService.list,
    resolveSchool: resolveAgentSchool,
    scoreRisk: scoreAdmissionRisk,
  };
}

export async function askConfiguredAdvisor(
  accountId: string,
  question: string,
  signal?: AbortSignal,
): Promise<AdvisorRunResult> {
  const config = await ModelConfigBusinessService.getRuntimeConfig(accountId);
  if (!config) {
    throw new BusinessError("MODEL_CONFIG_MISSING", "请先保存模型服务配置，再使用 Agent");
  }
  const models = createModels();
  models.setProvider(deepseekProvider());
  const model = models.getModel(config.provider, config.model);
  if (!model) {
    throw new BusinessError("MODEL_NAME_INVALID", "当前配置的模型不受 pi Agent SDK 支持");
  }

  return runAdvisor(
    {
      accountId,
      dependencies: createAdvisorDependencies(),
      model,
      streamFn: models.streamSimple.bind(models),
      getApiKey: async () => config.apiKey,
      signal,
    },
    question,
  );
}
