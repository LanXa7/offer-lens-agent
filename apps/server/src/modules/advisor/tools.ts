import type { AgentTool } from "@earendil-works/pi-agent-core"
import type { AdmissionRiskRequest } from "../admission-risk/model"
import type { scoreAdmissionRisk } from "../admission-risk/service"
import type { OfferSearch, OfferCardsResult } from "../offer-cards/service"

type ToolResult = Awaited<ReturnType<AgentTool<any>["execute"]>>
type ReadOnlyTool = AgentTool<any> & { readOnly: true }
type SchoolResolution = (name: string) => Promise<unknown> | unknown
type RiskScorer = (request: AdmissionRiskRequest) => ReturnType<typeof scoreAdmissionRisk>
type ToolParameters = {
  type: "object"
  properties: Record<string, unknown>
  additionalProperties: false
}

export type AdvisorToolDependencies = {
  getProfile: (accountId: string) => Promise<Record<string, unknown>>
  listOffers: (search: OfferSearch) => Promise<OfferCardsResult>
  resolveSchool: SchoolResolution
  scoreRisk: RiskScorer
}

const profileFields = [
  "undergraduateSchool",
  "undergraduateSchoolRank",
  "undergraduateMajor",
  "undergraduateGpa",
  "graduateSchool",
  "graduateMajor",
  "graduateGpa",
  "toeflTotal",
  "greTotal",
  "targetDegree",
  "targetMajor",
  "targetAdmissionYear",
] as const

const advisorProfileFields = [
  "undergraduateSchoolRank",
  "undergraduateMajor",
  "undergraduateGpa",
  "toeflTotal",
  "greTotal",
  "targetDegree",
  "targetMajor",
  "targetAdmissionYear",
] as const

function jsonResult(value: unknown): ToolResult {
  const text = JSON.stringify(value)
  return {
    content: [{ type: "text", text }],
    details: value as Record<string, unknown>,
  }
}

function tool(definition: AgentTool<any>): ReadOnlyTool {
  return {
    ...definition,
    readOnly: true,
    execute: async (toolCallId, params, signal, onUpdate) => {
      try {
        return await definition.execute(toolCallId, params, signal, onUpdate)
      } catch {
        throw new Error("Tool request failed. Retry or continue with available evidence.")
      }
    },
  } as ReadOnlyTool
}

function parameters(
  properties: Record<string, unknown> = {},
  required: string[] = [],
): ToolParameters & { required: string[] } {
  return { type: "object", properties, required, additionalProperties: false }
}

export function createAdvisorTools(
  accountId: string,
  dependencies: AdvisorToolDependencies,
): ReadOnlyTool[] {
  const getProfile = dependencies.getProfile
  const listOffers = dependencies.listOffers
  const getStudentProfile = tool({
    name: "get_student_profile",
    label: "Student profile",
    description:
      "Read the authenticated student's structured study profile and identify missing fields.",
    parameters: parameters(),
    execute: async () => {
      const record = await getProfile(accountId)
      const profile = Object.fromEntries(
        advisorProfileFields.flatMap((field) =>
          typeof record[field] === "string" && record[field].trim() ? [[field, record[field]]] : [],
        ),
      )
      const missingFields = advisorProfileFields.filter((field) => !(field in profile))
      return jsonResult({
        status: Object.keys(profile).length ? "available" : "missing",
        profile,
        missingFields,
        omittedFields: profileFields.filter(
          (field) => !(advisorProfileFields as readonly string[]).includes(field),
        ),
      })
    },
  })

  const historicalStatistics = tool({
    name: "historical_statistics",
    label: "Historical statistics",
    description: "Summarize United States historical application results by structured filters.",
    parameters: parameters({
      school: { type: "string", description: "Optional school name fragment" },
      degree: { type: "string", description: "Optional degree filter" },
      major: { type: "string", description: "Optional major fragment" },
      admissionYear: { type: "string", description: "Optional admission year" },
    }),
    execute: async (
      _id,
      params: {
        school?: string
        degree?: string
        major?: string
        admissionYear?: string
      },
    ) => {
      const result = await listOffers({
        school: params.school,
        degree: params.degree,
        major: params.major,
        admissionYear: params.admissionYear,
        pageIndex: 0,
        pageSize: 1,
      })
      return jsonResult({
        status: result.total ? "available" : "empty",
        total: result.total,
        filters: params,
        years: result.coverage.admissionYears,
        resultCounts: result.coverage.resultCounts,
        source: "HistoricalApplicationRecord shared corpus",
      })
    },
  })

  const searchHistoricalCases = tool({
    name: "search_historical_cases",
    label: "Similar historical cases",
    description:
      "Find a small, structured sample of similar United States historical applications.",
    parameters: parameters({
      school: { type: "string", description: "Optional school name fragment" },
      degree: { type: "string", description: "Optional degree filter" },
      major: { type: "string", description: "Optional major fragment" },
      admissionYear: { type: "string", description: "Optional admission year" },
      result: { type: "string", description: "Optional historical outcome label" },
    }),
    execute: async (
      _id,
      params: {
        school?: string
        degree?: string
        major?: string
        admissionYear?: string
        result?: string
      },
    ) => {
      const result = await listOffers({
        ...params,
        pageIndex: 0,
        pageSize: 5,
      })
      const items = result.items.slice(0, 5).map((item) => ({
        id: item.id,
        school: item.school,
        program: item.program,
        degree: item.degree,
        major: item.major,
        admissionYear: item.admissionYear,
        result: item.result,
        background: item.background,
        schoolMapping: item.schoolMapping,
      }))
      return jsonResult({
        status: result.total ? "available" : "empty",
        total: result.total,
        returned: items.length,
        truncated: result.total > items.length,
        filters: params,
        items,
        source: "HistoricalApplicationRecord shared corpus",
      })
    },
  })

  const resolveSchool = tool({
    name: "resolve_school",
    label: "School resolution",
    description: "Resolve a school name and preserve candidate ambiguity and confidence.",
    parameters: parameters(
      { schoolName: { type: "string", maxLength: 160, description: "School name to resolve" } },
      ["schoolName"],
    ),
    execute: async (_id, params: { schoolName: string }) =>
      jsonResult(await dependencies.resolveSchool(params.schoolName)),
  })

  const scoreAdmissionRisk = tool({
    name: "score_admission_risk",
    label: "Admission risk estimate",
    description: "Request a validated per-program estimate from the local scoring service.",
    parameters: parameters(
      {
        school: { type: "string", maxLength: 160, description: "US school name" },
        degree: { type: "string", description: "Program degree" },
        major: { type: "string", description: "Program major" },
        admissionYear: { type: "string", description: "Admission year" },
        undergraduateSchool: { type: "string", description: "Undergraduate school" },
        undergraduateSchoolRank: { type: "string", description: "Undergraduate school rank band" },
        undergraduateMajor: { type: "string", description: "Undergraduate major" },
        undergraduateGpa: { type: "string", description: "Undergraduate GPA" },
        toeflTotal: { type: "string", description: "TOEFL total" },
        greTotal: { type: "string", description: "GRE total" },
      },
      ["school"],
    ),
    execute: async (_id, params: AdmissionRiskRequest["application"] & { school: string }) => {
      const { school, ...application } = params
      const result = await dependencies.scoreRisk({
        application: { result_school_country: "美国", result_school_name: school, ...application },
      })
      return jsonResult({ ...result, source: "local admission scoring service" })
    },
  })

  return [
    getStudentProfile,
    historicalStatistics,
    searchHistoricalCases,
    resolveSchool,
    scoreAdmissionRisk,
  ]
}
