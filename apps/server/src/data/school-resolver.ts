import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

export interface SchoolRecord {
  standardName: string;
  rankBand: string;
  aliases: string[];
}

export type SchoolMatchMethod =
  | "exact"
  | "normalized"
  | "alias"
  | "fuzzy"
  | "ambiguous"
  | "unmatched";
export type SchoolReviewStatus = "matched" | "needs-review";

export interface SchoolMapping {
  rawName: string;
  standardName: string | null;
  rankBand: string | null;
  matchMethod: SchoolMatchMethod;
  confidence: number;
  reviewStatus: SchoolReviewStatus;
  candidates: Array<{ standardName: string; rankBand: string; confidence: number }>;
  sourceCount?: number;
}

export interface SchoolReviewQueueItem extends SchoolMapping {
  reviewId: string;
  reviewDecision: null;
}

const usAliases: Record<string, string[]> = {
  "Massachusetts Institute of Technology": ["MIT"],
  "Harvard University": ["Harvard", "HU"],
  "Stanford University": ["Stanford", "SU"],
  "California Institute of Technology": ["Caltech", "Cal Tech"],
  "University of Pennsylvania": ["UPenn", "Penn"],
  "University of California, Berkeley": [
    "Berkeley",
    "UCB",
    "UC Berkeley",
    "University of California--Berkeley",
  ],
  "University of California, Los Angeles": ["UCLA", "University of California--Los Angeles"],
  "University of California, San Diego": ["UCSD", "University of California--San Diego"],
  "University of California, Irvine": ["UCI", "University of California--Irvine"],
  "University of California, Davis": ["UCD", "University of California--Davis"],
  "University of California, Santa Barbara": ["UCSB", "University of California--Santa Barbara"],
  "University of California, Riverside": ["UCR", "University of California--Riverside"],
  "University of California, Santa Cruz": ["UCSC", "University of California--Santa Cruz"],
  "Carnegie Mellon University": ["CMU"],
  "New York University": ["NYU"],
  "New York University Tandon School of Engineering": ["NYU Tandon", "NYU.TANDON"],
  "Johns Hopkins University": ["JHU", "John Hopkins University"],
  "University of Michigan--Ann Arbor": ["UMich", "Michigan", "University of Michigan Ann Arbor"],
  "University of Illinois Urbana-Champaign": ["UIUC", "University of Illinois at Urbana-Champaign"],
  "Georgia Institute of Technology": ["Georgia Tech", "Gatech"],
  "University of Washington": ["UW", "UWashington", "University of Washington Seattle"],
  "University of Wisconsin--Madison": ["Wisconsin", "UW Madison", "UWM"],
  "University of Texas--Austin": ["UT Austin", "The University of Texas--Austin", "UT"],
  "Texas A&M University": ["TAMU", "Texas A and M University"],
  "University of Southern California": ["USC"],
  "Boston University": ["BU"],
  "Northeastern University": ["NEU", "Northeastern"],
  "Washington University in St. Louis": ["WUSTL", "WashU", "Washington University St Louis"],
  "University of Chicago": ["UChicago", "UCHICAGO"],
  "Columbia University": ["Columbia", "COLUMBIA"],
  "Duke University": ["Duke"],
  "Cornell University": ["Cornell"],
  "Northwestern University": ["Northwestern"],
  "Rice University": ["Rice"],
  "Brown University": ["Brown"],
  "University of Florida": ["UF"],
  "University of Virginia": ["UVA"],
  "George Washington University": ["GWU"],
  "Indiana University--Bloomington": ["IUB", "Indiana University"],
  "Purdue University--Main Campus": ["Purdue"],
  "Ohio State University": ["OSU", "The Ohio State University"],
};

const chineseAliases: Record<string, string[]> = {
  清华大学: ["Tsinghua University", "THU", "清华"],
  北京大学: ["Peking University", "PKU", "北大"],
  浙江大学: ["Zhejiang University", "ZJU"],
  上海交通大学: ["Shanghai Jiao Tong University", "SJTU", "上海交大"],
  复旦大学: ["Fudan University", "FDU"],
  中国科学技术大学: ["University of Science and Technology of China", "USTC", "中科大"],
  南京大学: ["Nanjing University", "NJU"],
  武汉大学: ["Wuhan University", "WHU"],
  华中科技大学: ["Huazhong University of Science and Technology", "HUST"],
  中山大学: ["Sun Yat-sen University", "SYSU"],
  电子科技大学: ["University of Electronic Science and Technology of China", "UESTC"],
  北京邮电大学: ["Beijing University of Posts and Telecommunications", "BUPT", "北邮"],
  北京理工大学: ["Beijing Institute of Technology", "BIT"],
  北京航空航天大学: ["Beihang University", "BUAA", "北航"],
  哈尔滨工业大学: ["Harbin Institute of Technology", "HIT"],
  西安交通大学: ["Xi'an Jiaotong University", "XJTU"],
  东南大学: ["Southeast University", "SEU"],
  同济大学: ["Tongji University", "TJ"],
  天津大学: ["Tianjin University", "TJU"],
  南开大学: ["Nankai University", "NKU"],
  四川大学: ["Sichuan University", "SCU"],
  重庆大学: ["Chongqing University", "CQU"],
  山东大学: ["Shandong University", "SDU"],
  厦门大学: ["Xiamen University", "XMU"],
  中南大学: ["Central South University", "CSU"],
  吉林大学: ["Jilin University", "JLU"],
  大连理工大学: ["Dalian University of Technology", "DUT"],
  华南理工大学: ["South China University of Technology", "SCUT"],
  北京师范大学: ["Beijing Normal University", "BNU"],
  中国人民大学: ["Renmin University of China", "RUC"],
};

function normalize(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function levenshtein(left: string, right: string): number {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1]! + 1,
        previous[rightIndex]! + 1,
        previous[rightIndex - 1]! + Number(left[leftIndex - 1] !== right[rightIndex - 1]),
      );
    }
    for (let index = 0; index < current.length; index += 1) previous[index] = current[index]!;
  }
  return previous[right.length]!;
}

function similarity(left: string, right: string): number {
  if (left === right) return 1;
  if (left.length < 4 || right.length < 4) return 0;
  return 1 - levenshtein(left, right) / Math.max(left.length, right.length);
}

function resolveNames(rawNames: string[], schools: SchoolRecord[]): SchoolMapping[] {
  const exact = new Map<string, SchoolRecord[]>();
  const aliases = new Map<string, SchoolRecord[]>();
  const add = (index: Map<string, SchoolRecord[]>, name: string, school: SchoolRecord) => {
    const key = normalize(name);
    if (key) index.set(key, [...(index.get(key) ?? []), school]);
  };
  for (const school of schools) {
    add(exact, school.standardName, school);
    for (const alias of school.aliases) add(aliases, alias, school);
  }
  return rawNames.map((rawName) => {
    const key = normalize(rawName);
    const unique = (matches: SchoolRecord[]) => [
      ...new Map(matches.map((school) => [school.standardName, school])).values(),
    ];
    const exactMatches = unique(exact.get(key) ?? []);
    const aliasMatches = unique(aliases.get(key) ?? []);
    const candidateRecords = exactMatches.length ? exactMatches : aliasMatches;
    if (candidateRecords.length === 1) {
      const school = candidateRecords[0]!;
      const method: SchoolMatchMethod =
        rawName === school.standardName ? "exact" : exactMatches.length ? "normalized" : "alias";
      return {
        rawName,
        standardName: school.standardName,
        rankBand: school.rankBand,
        matchMethod: method,
        confidence: method === "exact" ? 1 : method === "normalized" ? 0.98 : 0.95,
        reviewStatus: "matched",
        candidates: [
          {
            standardName: school.standardName,
            rankBand: school.rankBand,
            confidence: method === "exact" ? 1 : method === "normalized" ? 0.98 : 0.95,
          },
        ],
      };
    }
    if (candidateRecords.length > 1) {
      return {
        rawName,
        standardName: null,
        rankBand: null,
        matchMethod: "ambiguous",
        confidence: 0.5,
        reviewStatus: "needs-review",
        candidates: candidateRecords.map((school) => ({
          standardName: school.standardName,
          rankBand: school.rankBand,
          confidence: 0.5,
        })),
      };
    }
    const compositeParts = rawName
      .split(/\s*(?:@|&|\||;|\/)\s*/)
      .map(normalize)
      .filter((part) => part.length >= 3);
    const compositeMatches = unique(
      schools.filter((school) =>
        [school.standardName, ...school.aliases].some((name) =>
          compositeParts.includes(normalize(name)),
        ),
      ),
    );
    if (compositeMatches.length === 1) {
      const school = compositeMatches[0]!;
      return {
        rawName,
        standardName: null,
        rankBand: null,
        matchMethod: "alias",
        confidence: 0.88,
        reviewStatus: "needs-review",
        candidates: [
          { standardName: school.standardName, rankBand: school.rankBand, confidence: 0.88 },
        ],
      };
    }
    if (compositeMatches.length > 1) {
      return {
        rawName,
        standardName: null,
        rankBand: null,
        matchMethod: "ambiguous",
        confidence: 0.5,
        reviewStatus: "needs-review",
        candidates: compositeMatches.map((school) => ({
          standardName: school.standardName,
          rankBand: school.rankBand,
          confidence: 0.5,
        })),
      };
    }
    const fuzzy = schools
      .map((school) => ({
        school,
        confidence: Math.max(
          similarity(key, normalize(school.standardName)),
          ...school.aliases.map((alias) => similarity(key, normalize(alias))),
        ),
      }))
      .filter(({ confidence }) => confidence >= 0.55)
      .sort(
        (left, right) =>
          right.confidence - left.confidence ||
          left.school.standardName.localeCompare(right.school.standardName),
      );
    const top = fuzzy[0];
    const second = fuzzy[1];
    if (top && second && top.confidence - second.confidence <= 0.08) {
      return {
        rawName,
        standardName: null,
        rankBand: null,
        matchMethod: "ambiguous",
        confidence: top.confidence,
        reviewStatus: "needs-review",
        candidates: fuzzy.slice(0, 5).map(({ school, confidence }) => ({
          standardName: school.standardName,
          rankBand: school.rankBand,
          confidence,
        })),
      };
    }
    if (top && top.confidence >= 0.9) {
      return {
        rawName,
        standardName: top.school.standardName,
        rankBand: top.school.rankBand,
        matchMethod: "fuzzy",
        confidence: top.confidence,
        reviewStatus: "matched",
        candidates: [
          {
            standardName: top.school.standardName,
            rankBand: top.school.rankBand,
            confidence: top.confidence,
          },
        ],
      };
    }
    return {
      rawName,
      standardName: null,
      rankBand: null,
      matchMethod: "unmatched",
      confidence: top?.confidence ?? 0,
      reviewStatus: "needs-review",
      candidates: fuzzy.slice(0, 5).map(({ school, confidence }) => ({
        standardName: school.standardName,
        rankBand: school.rankBand,
        confidence,
      })),
    };
  });
}

export function resolveUnitedStatesSchools(
  rawNames: string[],
  schools: SchoolRecord[],
): SchoolMapping[] {
  return resolveNames(rawNames, schools);
}

export function resolveChineseUndergraduateSchools(
  rawNames: string[],
  schools: SchoolRecord[],
): SchoolMapping[] {
  return resolveNames(rawNames, schools);
}

export function createSchoolMappingReport(rows: SchoolMapping[], topLimit = 20) {
  const countOf = (row: SchoolMapping) => row.sourceCount ?? 1;
  const total = rows.reduce((count, row) => count + countOf(row), 0);
  const matched = rows
    .filter((row) => row.reviewStatus === "matched")
    .reduce((count, row) => count + countOf(row), 0);
  const reviewRows = rows.filter((row) => row.reviewStatus === "needs-review");
  return {
    coverage: {
      total,
      matched,
      needsReview: total - matched,
      rate: total === 0 ? 0 : matched / total,
      uniqueNames: rows.length,
    },
    topUnmatchedOrAmbiguous: reviewRows
      .slice()
      .sort(
        (left, right) =>
          countOf(right) - countOf(left) || left.rawName.localeCompare(right.rawName),
      )
      .slice(0, topLimit),
  };
}

function stableHash(value: string): number {
  return Number.parseInt(createHash("sha256").update(value).digest("hex").slice(0, 8), 16);
}

export function stratifySchoolReviewQueue<T extends SchoolMapping & { resolver?: string }>(
  rows: T[],
  size = 30,
  seed = 17,
): SchoolReviewQueueItem[] {
  if (!Number.isInteger(size) || size < 0)
    throw new Error("Review queue size must be a non-negative integer");
  const strata = new Map<string, SchoolMapping[]>();
  for (const row of rows) {
    const stratum = `${row.resolver ?? ""}:${row.reviewStatus}:${row.matchMethod}`;
    strata.set(stratum, [...(strata.get(stratum) ?? []), row]);
  }
  const ordered = [...strata.entries()].sort(([left], [right]) => left.localeCompare(right));
  const selected: SchoolMapping[] = [];
  let remaining = Math.min(size, rows.length);
  while (remaining > 0) {
    let added = false;
    for (const [stratum, members] of ordered) {
      if (remaining === 0) break;
      const candidates = members
        .filter((member) => !selected.includes(member))
        .sort(
          (left, right) =>
            stableHash(`${seed}:${stratum}:${left.rawName}`) -
            stableHash(`${seed}:${stratum}:${right.rawName}`),
        );
      const candidate = candidates[0];
      if (candidate) {
        selected.push(candidate);
        remaining -= 1;
        added = true;
      }
    }
    if (!added) break;
  }
  return selected.map((row, index) => ({
    ...row,
    reviewId: `review-${String(index + 1).padStart(3, "0")}`,
    reviewDecision: null,
  }));
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index]!;
    if (character === '"' && line[index + 1] === '"' && quoted) {
      value += '"';
      index += 1;
    } else if (character === '"') quoted = !quoted;
    else if (character === "," && !quoted) {
      fields.push(value);
      value = "";
    } else value += character;
  }
  fields.push(value);
  return fields;
}

export async function loadSchoolStandardNames(
  unitedStatesRankPath: string,
  chineseRankPath: string,
): Promise<string[]> {
  const [unitedStatesRanks, chineseRankCsv] = await Promise.all([
    readFile(unitedStatesRankPath, "utf8"),
    readFile(chineseRankPath, "utf8"),
  ]);
  const unitedStatesNames = Object.keys(JSON.parse(unitedStatesRanks) as Record<string, string>);
  const chineseRows = chineseRankCsv
    .replace(/^\uFEFF/, "")
    .trim()
    .split(/\r?\n/)
    .map(parseCsvLine);
  const headers = chineseRows.shift() ?? [];
  const nameIndex = headers.indexOf("学校名称");
  if (nameIndex < 0)
    throw new Error("Chinese university ranking CSV is missing the school name column");
  return [
    ...new Set([
      ...unitedStatesNames,
      ...chineseRows.flatMap((row) => (row[nameIndex] ? [row[nameIndex]!] : [])),
    ]),
  ];
}

export async function prepareSchoolMappings(options: {
  applicationPath: string;
  unitedStatesRankPath: string;
  chineseRankPath: string;
  outputDirectory: string;
}): Promise<{ unitedStatesCount: number; chineseCount: number }> {
  const [applicationBytes, usRankBytes, chinaBytes] = await Promise.all([
    readFile(options.applicationPath),
    readFile(options.unitedStatesRankPath),
    readFile(options.chineseRankPath),
  ]);
  const applications = JSON.parse(applicationBytes.toString("utf8")) as Array<
    Record<string, unknown>
  >;
  const usRank = JSON.parse(usRankBytes.toString("utf8")) as Record<string, string>;
  const usSchools: SchoolRecord[] = Object.entries(usRank).map(([standardName, rankBand]) => ({
    standardName,
    rankBand,
    aliases: usAliases[standardName] ?? [],
  }));
  const countNames = (field: string) => {
    const counts = new Map<string, number>();
    for (const application of applications) {
      const name = application[field];
      if (typeof name === "string" && name.trim() !== "")
        counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts.entries()].sort(([left], [right]) => left.localeCompare(right));
  };
  const usInputs = countNames("school_name");
  const chineseRows = chinaBytes
    .toString("utf8")
    .replace(/^\uFEFF/, "")
    .trim()
    .split(/\r?\n/)
    .map(parseCsvLine);
  const headers = chineseRows.shift() ?? [];
  const rankIndex = headers.indexOf("排名");
  const nameIndex = headers.indexOf("学校名称");
  const englishIndex = headers.indexOf("英文名称");
  if (rankIndex < 0 || nameIndex < 0 || englishIndex < 0)
    throw new Error("Chinese university ranking CSV is missing required columns");
  const chineseSchools = chineseRows
    .filter((row) => row[nameIndex])
    .map((row) => {
      const standardName = row[nameIndex]!;
      const rank = Number(row[rankIndex]);
      const rankBand =
        rank <= 10
          ? "Top 10"
          : rank <= 50
            ? "Top 11-50"
            : rank <= 100
              ? "Top 51-100"
              : rank <= 200
                ? "Top 101-200"
                : rank <= 500
                  ? "Top 201-500"
                  : "Top 501+";
      return {
        standardName,
        rankBand,
        aliases: [
          ...(row[englishIndex] ? [row[englishIndex]!] : []),
          ...(chineseAliases[standardName] ?? []),
        ],
      };
    });
  const chineseInputs = countNames("undergraduate_school_name");
  const usMapping = resolveUnitedStatesSchools(
    usInputs.map(([name]) => name),
    usSchools,
  ).map((row, index) => ({ ...row, sourceCount: usInputs[index]![1] }));
  const chineseMapping = resolveChineseUndergraduateSchools(
    chineseInputs.map(([name]) => name),
    chineseSchools,
  ).map((row, index) => ({ ...row, sourceCount: chineseInputs[index]![1] }));
  const usReport = createSchoolMappingReport(usMapping);
  const chineseReport = createSchoolMappingReport(chineseMapping);
  const reviewQueue = stratifySchoolReviewQueue(
    [
      ...usMapping.map((row) => ({ ...row, resolver: "united-states" as const })),
      ...chineseMapping.map((row) => ({ ...row, resolver: "chinese-undergraduate" as const })),
    ],
    30,
    7,
  );
  const sourceFiles = [
    options.applicationPath,
    options.unitedStatesRankPath,
    options.chineseRankPath,
  ].map((path, index) => ({
    name: basename(path),
    sha256: createHash("sha256")
      .update([applicationBytes, usRankBytes, chinaBytes][index]!)
      .digest("hex"),
  }));
  const output = {
    "school-mappings.json": { unitedStates: usMapping, chineseUndergraduate: chineseMapping },
    "school-mapping-report.json": { unitedStates: usReport, chineseUndergraduate: chineseReport },
    "school-review-queue.json": {
      requiredHumanReviews: 30,
      verifiedCount: 0,
      decisionFormat: {
        fields: [
          "reviewId",
          "decision",
          "correctedStandardName",
          "notes",
          "reviewer",
          "reviewedAt",
        ],
        allowedValues: ["correct", "incorrect", "ambiguous", "out-of-catalog"],
        incorrectDecisionRequires: ["correctedStandardName"],
        completedDecisionRequires: ["reviewer", "reviewedAt"],
      },
      items: reviewQueue,
    },
  };
  const artifacts = Object.fromEntries(
    Object.entries(output).map(([name, data]) => [
      name,
      {
        sha256: createHash("sha256")
          .update(`${JSON.stringify(data, null, 2)}\n`)
          .digest("hex"),
      },
    ]),
  );
  const fingerprint = createHash("sha256").update(JSON.stringify(sourceFiles)).digest("hex");
  const manifest = {
    processingVersion: "school-resolver-1.0.0",
    sourceFiles,
    datasetVersion: fingerprint,
    artifacts,
  };
  await mkdir(options.outputDirectory, { recursive: true });
  for (const [name, data] of Object.entries(output)) {
    const temporaryPath = join(options.outputDirectory, `.${name}.tmp`);
    await writeFile(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, {
      encoding: "utf8",
      mode: 0o600,
    });
    await rename(temporaryPath, join(options.outputDirectory, name));
  }
  await writeFile(
    join(options.outputDirectory, "school-mapping-manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    { encoding: "utf8", mode: 0o600 },
  );
  return { unitedStatesCount: usMapping.length, chineseCount: chineseMapping.length };
}
