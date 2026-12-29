import { readFile } from "node:fs/promises"
import { dto, dsl } from "@ts-grm/core"
import { HistoricalApplicationRecord } from "../../model/historical-application-record"
const getSql = async () => (await import("../../db")).sql

export type OfferCard = {
  id: string
  school: string
  program: string | null
  degree: string | null
  major: string | null
  admissionYear: string | null
  admissionSemester: string | null
  result: string | null
  background: {
    undergraduateSchoolRank: string | null
    undergraduateSchool: string | null
    undergraduateMajor: string | null
    undergraduateGpa: string | null
    graduateSchool: string | null
    graduateMajor: string | null
    graduateGpa: string | null
    graduateSchoolRank: string | null
    toefl: string | null
    gre: string | null
  }
  schoolMapping: {
    status: "matched" | "needs-review"
    method: string
    standardName: string | null
    confidence: number
  }
}

export type OfferSearch = {
  q?: string | null
  school?: string | null
  program?: string | null
  degree?: string | null
  major?: string | null
  admissionYear?: string | null
  result?: string | null
  pageIndex?: number
  pageSize?: number
}

export type OfferCardsResult = {
  items: OfferCard[]
  total: number
  pageIndex: number
  pageSize: number
  coverage: { admissionYears: string[]; resultCounts: Record<string, number> }
}
type HistoricalRow = {
  id: string
  applicationResult: string | null
  admissionYear: string | null
  admissionSemester: string | null
  degree: string | null
  major: string | null
  schoolName: string | null
  undergraduateSchoolRank: string | null
  undergraduateSchoolName: string | null
  undergraduateMajor: string | null
  undergraduateGpaRank: string | null
  graduateSchoolName: string | null
  graduateMajor: string | null
  graduateGpaRank: string | null
  graduateSchoolRank: string | null
  specificProgramName: string | null
  tIndividualTotal: string | null
  gIndividualTotal: string | null
}

type Mapping = {
  rawName: string
  standardName: string | null
  matchMethod: string
  confidence: number
  reviewStatus: "matched" | "needs-review"
}

const historicalCardView = dto.view(HistoricalApplicationRecord, (record) => [
  record.$allScalars.exclude("additionalBackgroundInfo"),
])

function boundedPageIndex(value: number | undefined): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value!)) : 0
}

function boundedPageSize(value: number | undefined): number {
  return Number.isFinite(value) ? Math.max(1, Math.min(100, Math.floor(value!))) : 20
}

function contains(value: string | null | undefined): string | undefined {
  const normalizedValue = value?.trim()
  return normalizedValue ? normalizedValue : undefined
}

function createOfferQuery(sql: Awaited<ReturnType<typeof getSql>>, search: OfferSearch) {
  return sql.createQuery(HistoricalApplicationRecord, (q, record) => {
    const query = contains(search.q)
    const school = contains(search.school)
    const program = contains(search.program)
    const major = contains(search.major)

    q.where(
      dsl.or(
        query ? record.schoolName.ilike(query, "CONTAINS") : undefined,
        query ? record.specificProgramName.ilike(query, "CONTAINS") : undefined,
        query ? record.degree.ilike(query, "CONTAINS") : undefined,
        query ? record.major.ilike(query, "CONTAINS") : undefined,
        query ? record.admissionYear.ilike(query, "CONTAINS") : undefined,
        query ? record.applicationResult.ilike(query, "CONTAINS") : undefined,
      ),
    )
    q.where(record.schoolName.ilikeIf(school, "CONTAINS"))
    q.where(record.specificProgramName.ilikeIf(program, "CONTAINS"))
    q.where(record.degree.ilikeIf(contains(search.degree), "EXACT"))
    q.where(record.major.ilikeIf(major, "CONTAINS"))
    q.where(record.admissionYear.eqIf(contains(search.admissionYear)))
    q.where(record.applicationResult.eqIf(contains(search.result)))
    q.orderBy(record.admissionYear.desc(), record.schoolName.asc(), record.id.asc())
    return q.select(record.fetch(historicalCardView))
  })
}

function card(row: HistoricalRow, mappings: Map<string, Mapping>): OfferCard {
  const mapping = mappings.get(row.schoolName ?? "")
  return {
    id: String(row.id),
    school: row.schoolName ?? "",
    program: row.specificProgramName,
    degree: row.degree,
    major: row.major,
    admissionYear: row.admissionYear,
    admissionSemester: row.admissionSemester,
    result: row.applicationResult,
    background: {
      undergraduateSchoolRank: row.undergraduateSchoolRank,
      undergraduateSchool: row.undergraduateSchoolName,
      undergraduateMajor: row.undergraduateMajor,
      undergraduateGpa: row.undergraduateGpaRank,
      graduateSchool: row.graduateSchoolName,
      graduateMajor: row.graduateMajor,
      graduateGpa: row.graduateGpaRank,
      graduateSchoolRank: row.graduateSchoolRank,
      toefl: totalScore(row.tIndividualTotal),
      gre: totalScore(row.gIndividualTotal),
    },
    schoolMapping: mapping
      ? {
          status: mapping.reviewStatus,
          method: mapping.matchMethod,
          standardName: mapping.standardName,
          confidence: mapping.confidence,
        }
      : { status: "needs-review", method: "unmatched", standardName: null, confidence: 0 },
  }
}

function totalScore(value: string | null): string | null {
  const score = value?.split("||")[0]?.trim()
  return score || null
}

async function loadMappings(): Promise<Map<string, Mapping>> {
  const path = new URL("../../../../../data/derived/school-mappings.json", import.meta.url)
  try {
    const data = JSON.parse(await readFile(path, "utf8")) as { unitedStates?: Mapping[] }
    return new Map((data.unitedStates ?? []).map((entry) => [entry.rawName, entry]))
  } catch {
    return new Map()
  }
}

export class OfferCardsBusinessService {
  static async list(search: OfferSearch): Promise<OfferCardsResult> {
    const sql = await getSql()
    const pageIndex = boundedPageIndex(search.pageIndex)
    const pageSize = boundedPageSize(search.pageSize)
    const [page, rows] = await Promise.all([
      createOfferQuery(sql, search).fetchPage({ pageNo: pageIndex + 1, pageSize }),
      createOfferQuery(sql, search).fetchList(),
    ])
    const mappings = await loadMappings()
    const resultCounts: Record<string, number> = {}
    const admissionYears = new Set<string>()
    for (const row of rows as HistoricalRow[]) {
      if (row.admissionYear) admissionYears.add(row.admissionYear)
      if (row.applicationResult)
        resultCounts[row.applicationResult] = (resultCounts[row.applicationResult] ?? 0) + 1
    }
    return {
      items: (page.rows as HistoricalRow[]).map((row) => card(row, mappings)),
      total: page.totalRowCount,
      pageIndex,
      pageSize,
      coverage: { admissionYears: [...admissionYears].sort(), resultCounts },
    }
  }

  static async detail(id: string): Promise<OfferCard | null> {
    const sql = await getSql()
    const row = (await sql
      .createQuery(HistoricalApplicationRecord, (q, record) => {
        q.where(record.id.eq(id))
        return q.select(record.fetch(historicalCardView))
      })
      .fetchOptional()) as HistoricalRow | null
    if (!row) return null
    return card(row, await loadMappings())
  }
}
