import { readFile } from "node:fs/promises"
import { dto, dsl, type TypeOf } from "@ts-grm/core"
import { sql } from "../../db"
import { HistoricalApplicationRecord } from "../../model/historical-application-record"
import type { PageInput } from "../../shared/page-input"
import type { OfferFilters } from "./model"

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

function contains(value: string | null | undefined): string | undefined {
  const normalizedValue = value?.trim()
  return normalizedValue ? normalizedValue : undefined
}

function createOfferQuery(search: OfferFilters) {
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

function card(row: TypeOf<typeof historicalCardView>, mappings: Map<string, Mapping>) {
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

async function listFilterValues(field: "degree" | "admissionYear" | "applicationResult") {
  const values = await sql
    .createQuery(HistoricalApplicationRecord, (q, record) => {
      const value = record[field]
      q.orderBy(field === "admissionYear" ? value.desc() : value.asc())
      return q.selectDistinct(value)
    })
    .fetchList()
  return values.filter((value): value is string => Boolean(value?.trim()))
}

export class OfferCardsBusinessService {
  static async filterOptions() {
    const [degrees, admissionYears, results] = await Promise.all([
      listFilterValues("degree"),
      listFilterValues("admissionYear"),
      listFilterValues("applicationResult"),
    ])
    return { degrees, admissionYears, results }
  }

  static async page({ pageIndex, pageSize, filters }: PageInput<OfferFilters>) {
    const page = await createOfferQuery(filters).fetchPage({ pageNo: pageIndex + 1, pageSize })
    const mappings = await loadMappings()
    return {
      items: page.rows.map((row) => card(row, mappings)),
      total: page.totalRowCount,
      pageIndex,
      pageSize,
    }
  }

  static async detail(id: string) {
    const row = await sql
      .createQuery(HistoricalApplicationRecord, (q, record) => {
        q.where(record.id.eq(id))
        return q.select(record.fetch(historicalCardView))
      })
      .fetchOptional()
    if (!row) return null
    return card(row, await loadMappings())
  }
}

export type OfferCardsResult = Awaited<ReturnType<typeof OfferCardsBusinessService.page>>
