import { readFile } from "node:fs/promises";
import { HistoricalApplicationRecord } from "../../model/historical-application-record";

export type OfferCard = {
  id: string;
  school: string;
  program: string | null;
  degree: string | null;
  major: string | null;
  admissionYear: string | null;
  admissionSemester: string | null;
  result: string | null;
  background: {
    undergraduateSchoolRank: string | null;
    undergraduateSchool: string | null;
    undergraduateMajor: string | null;
    undergraduateGpa: string | null;
    graduateSchool: string | null;
    graduateMajor: string | null;
    graduateGpa: string | null;
    graduateSchoolRank: string | null;
    toefl: string | null;
    gre: string | null;
  };
  schoolMapping: {
    status: "matched" | "needs-review";
    method: string;
    standardName: string | null;
    confidence: number;
  };
};

export type OfferSearch = {
  q?: string | null;
  school?: string | null;
  program?: string | null;
  degree?: string | null;
  major?: string | null;
  admissionYear?: string | null;
  result?: string | null;
  page?: number;
  pageSize?: number;
};

export type OfferCardsRepository = {
  list(search: OfferSearch): Promise<{
    items: OfferCard[];
    total: number;
    page: number;
    pageSize: number;
    coverage: { admissionYears: string[]; resultCounts: Record<string, number> };
  }>;
  detail(id: string): Promise<OfferCard | null>;
};

type HistoricalRow = {
  id: string;
  applicationResult: string | null;
  admissionYear: string | null;
  admissionSemester: string | null;
  degree: string | null;
  major: string | null;
  schoolName: string | null;
  undergraduateSchoolRank: string | null;
  undergraduateSchoolName: string | null;
  undergraduateMajor: string | null;
  undergraduateGpaRank: string | null;
  graduateSchoolName: string | null;
  graduateMajor: string | null;
  graduateGpaRank: string | null;
  graduateSchoolRank: string | null;
  specificProgramName: string | null;
  tIndividualTotal: string | null;
  gIndividualTotal: string | null;
};

type Mapping = {
  rawName: string;
  standardName: string | null;
  matchMethod: string;
  confidence: number;
  reviewStatus: "matched" | "needs-review";
};

function card(row: HistoricalRow, mappings: Map<string, Mapping>): OfferCard {
  const mapping = mappings.get(row.schoolName ?? "");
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
  };
}

function normalized(value: string | null | undefined): string {
  return value?.trim().toLocaleLowerCase() ?? "";
}

function totalScore(value: string | null): string | null {
  const score = value?.split("||")[0]?.trim();
  return score || null;
}

async function loadMappings(): Promise<Map<string, Mapping>> {
  const path = new URL("../../../../../data/derived/school-mappings.json", import.meta.url);
  try {
    const data = JSON.parse(await readFile(path, "utf8")) as { unitedStates?: Mapping[] };
    return new Map((data.unitedStates ?? []).map((entry) => [entry.rawName, entry]));
  } catch {
    return new Map();
  }
}

export const offerCardsRepository: OfferCardsRepository = {
  async list(search) {
    const { sql } = await import("../../db");
    const rows = (await sql
      .createQuery(HistoricalApplicationRecord, (q, record) =>
        q.select({
          id: record.id,
          applicationResult: record.applicationResult,
          admissionYear: record.admissionYear,
          admissionSemester: record.admissionSemester,
          degree: record.degree,
          major: record.major,
          schoolName: record.schoolName,
          undergraduateSchoolRank: record.undergraduateSchoolRank,
          undergraduateSchoolName: record.undergraduateSchoolName,
          undergraduateMajor: record.undergraduateMajor,
          undergraduateGpaRank: record.undergraduateGpaRank,
          graduateSchoolName: record.graduateSchoolName,
          graduateMajor: record.graduateMajor,
          graduateGpaRank: record.graduateGpaRank,
          graduateSchoolRank: record.graduateSchoolRank,
          specificProgramName: record.specificProgramName,
          tIndividualTotal: record.tIndividualTotal,
          gIndividualTotal: record.gIndividualTotal,
        }),
      )
      .fetchList()) as HistoricalRow[];
    const mappings = await loadMappings();
    const query = normalized(search.q);
    const matches = rows.filter((row) => {
      const values = [
        row.schoolName,
        row.specificProgramName,
        row.degree,
        row.major,
        row.admissionYear,
        row.applicationResult,
      ];
      return (
        (!query || values.some((value) => normalized(value).includes(query))) &&
        (!search.school || normalized(row.schoolName).includes(normalized(search.school))) &&
        (!search.program ||
          normalized(row.specificProgramName).includes(normalized(search.program))) &&
        (!search.degree || normalized(row.degree) === normalized(search.degree)) &&
        (!search.major || normalized(row.major).includes(normalized(search.major))) &&
        (!search.admissionYear || row.admissionYear === search.admissionYear) &&
        (!search.result || row.applicationResult === search.result)
      );
    });
    const page = search.page ?? 1;
    const pageSize = search.pageSize ?? 20;
    matches.sort(
      (left, right) =>
        (right.admissionYear ?? "").localeCompare(left.admissionYear ?? "") ||
        (left.schoolName ?? "").localeCompare(right.schoolName ?? "") ||
        String(left.id).localeCompare(String(right.id)),
    );
    const resultCounts: Record<string, number> = {};
    const admissionYears = new Set<string>();
    for (const row of matches) {
      if (row.admissionYear) admissionYears.add(row.admissionYear);
      if (row.applicationResult)
        resultCounts[row.applicationResult] = (resultCounts[row.applicationResult] ?? 0) + 1;
    }
    return {
      items: matches
        .slice((page - 1) * pageSize, page * pageSize)
        .map((row) => card(row, mappings)),
      total: matches.length,
      page,
      pageSize,
      coverage: { admissionYears: [...admissionYears].sort(), resultCounts },
    };
  },
  async detail(id) {
    const { sql } = await import("../../db");
    const rows = (await sql
      .createQuery(HistoricalApplicationRecord, (q, record) => {
        q.where(record.id.eq(id));
        return q.select({
          id: record.id,
          applicationResult: record.applicationResult,
          admissionYear: record.admissionYear,
          admissionSemester: record.admissionSemester,
          degree: record.degree,
          major: record.major,
          schoolName: record.schoolName,
          undergraduateSchoolRank: record.undergraduateSchoolRank,
          undergraduateSchoolName: record.undergraduateSchoolName,
          undergraduateMajor: record.undergraduateMajor,
          undergraduateGpaRank: record.undergraduateGpaRank,
          graduateSchoolName: record.graduateSchoolName,
          graduateMajor: record.graduateMajor,
          graduateGpaRank: record.graduateGpaRank,
          graduateSchoolRank: record.graduateSchoolRank,
          specificProgramName: record.specificProgramName,
          tIndividualTotal: record.tIndividualTotal,
          gIndividualTotal: record.gIndividualTotal,
        });
      })
      .fetchList()) as HistoricalRow[];
    if (!rows[0]) return null;
    return card(rows[0], await loadMappings());
  },
};
