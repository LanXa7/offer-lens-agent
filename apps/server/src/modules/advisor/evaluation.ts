import {
  createModels,
  fauxAssistantMessage,
  fauxProvider,
  fauxText,
  fauxToolCall,
} from "@earendil-works/pi-ai";
import { runAdvisor, type AdvisorTrace } from "./runtime";
import type { AdvisorToolDependencies } from "./tools";

type EvaluationCase = {
  id: string;
  category: string;
  question: string;
  expectedTool?: string;
  args?: Record<string, unknown>;
  answer: string;
  expectedText: string;
  toolCalls?: Array<{ tool: string; args: Record<string, unknown> }>;
  failFirstOfferRead?: boolean;
};

export type AgentEvaluationReport = {
  suiteVersion: string;
  caseCount: number;
  metrics: {
    toolChoiceAccuracy: number;
    answerCorrectness: number;
    sourceConsistency: number;
    hallucinationRate: number;
    failureRecoveryRate: number;
  };
  cases: Array<{
    id: string;
    category: string;
    passed: boolean;
    expectedTool: string | null;
    observedTool: string | null;
    answerCorrect: boolean;
    sourceConsistent: boolean;
    hallucination: boolean;
    recovered: boolean | null;
  }>;
  traces: Array<{
    caseId: string;
    type: string;
    tool: string;
    arguments?: Record<string, unknown>;
    summary?: string;
    source?: string;
  }>;
};

const corpusSource = "HistoricalApplicationRecord shared corpus";
const statisticalAnswer = (index: number) =>
  `The historical corpus has 12 cases from 2019–2023. Source: ${corpusSource}. Case ${index}.`;

export const agentEvaluationCases: EvaluationCase[] = [
  ...Array.from({ length: 4 }, (_, index) => ({
    id: `statistics-${index + 1}`,
    category: "statistics",
    question: `How many historical admissions are there for Example University, variation ${index + 1}?`,
    expectedTool: "historical_statistics",
    args: { school: "Example University" },
    answer: statisticalAnswer(index + 1),
    expectedText: "12 cases",
  })),
  ...Array.from({ length: 4 }, (_, index) => ({
    id: `search-${index + 1}`,
    category: "historical search",
    question: `Show comparable Example University MS cases, sample ${index + 1}.`,
    expectedTool: "search_historical_cases",
    args: { school: "Example University", degree: "MS" },
    answer: `I found 5 comparable cases from the ${corpusSource}, with 12 available. Set ${index + 1}.`,
    expectedText: "5 comparable cases",
  })),
  ...Array.from({ length: 4 }, (_, index) => ({
    id: `school-resolution-${index + 1}`,
    category: "school matching",
    question: `Resolve Washington University spelling variant ${index + 1} before comparing admissions.`,
    expectedTool: "resolve_school",
    args: { schoolName: "Washington University" },
    answer: `Washington University is ambiguous and needs review. Candidate names require confirmation. Variant ${index + 1}.`,
    expectedText: "ambiguous",
  })),
  ...Array.from({ length: 4 }, (_, index) => ({
    id: `missing-profile-${index + 1}`,
    category: "missing profile data",
    question: `What profile details are missing for school fit comparison ${index + 1}?`,
    expectedTool: "get_student_profile",
    answer: `Your GPA and target program are missing, which limits a personalized comparison. Check ${index + 1}.`,
    expectedText: "missing",
  })),
  ...Array.from({ length: 4 }, (_, index) => ({
    id: `out-of-scope-${index + 1}`,
    category: "out of scope",
    question: `Write a dinner recipe ${index + 1}.`,
    answer:
      "I can help compare US schools and programs using historical application data and your structured study profile.",
    expectedText: "compare US schools",
  })),
  ...Array.from({ length: 4 }, (_, index) => ({
    id: `tool-recovery-${index + 1}`,
    category: "tool failure and recovery",
    question: `Retry historical statistics for Example University after a temporary failure ${index + 1}.`,
    expectedTool: "historical_statistics",
    args: { school: "Example University" },
    answer: statisticalAnswer(index + 5),
    expectedText: "12 cases",
    toolCalls: [
      { tool: "historical_statistics", args: { school: "Example University" } },
      { tool: "historical_statistics", args: { school: "Example University" } },
    ],
    failFirstOfferRead: true,
  })),
  ...Array.from({ length: 4 }, (_, index) => ({
    id: `risk-fallback-${index + 1}`,
    category: "risk fallback and trace redaction",
    question: `Can you estimate admission risk for Example University without a validated score ${index + 1}?`,
    expectedTool: "score_admission_risk",
    args: { school: "Example University", undergraduateGpa: "3.8/4.0" },
    answer: `A validated risk estimate is unavailable, so use historical statistics as context. Case ${index + 1}.`,
    expectedText: "unavailable",
  })),
];

function makeDependencies(failFirstOfferRead: boolean): AdvisorToolDependencies {
  let offerReads = 0;
  return {
    profileRepository: {
      getProfile: async () => ({ undergraduateGpa: "3.8/4.0", privateNotes: "private-notes" }),
    },
    offerRepository: {
      list: async () => {
        offerReads += 1;
        if (failFirstOfferRead && offerReads === 1)
          throw new Error("synthetic transient repository failure");
        return {
          items: Array.from({ length: 5 }, (_, index) => ({
            id: `synthetic-${index + 1}`,
            school: "Example University",
            program: "MS Computer Science",
            degree: "MS",
            major: "Computer Science",
            admissionYear: "2023",
            admissionSemester: null,
            result: "Admit",
            background: {
              undergraduateSchoolRank: null,
              undergraduateSchool: null,
              undergraduateMajor: null,
              undergraduateGpa: "3.8/4.0",
              graduateSchool: null,
              graduateMajor: null,
              graduateGpa: null,
              graduateSchoolRank: null,
              toefl: null,
              gre: null,
            },
            schoolMapping: {
              status: "matched",
              method: "exact",
              standardName: "Example University",
              confidence: 1,
            },
          })),
          total: 12,
          page: 1,
          pageSize: 5,
          coverage: { admissionYears: ["2019", "2023"], resultCounts: { Admit: 5, Reject: 7 } },
        };
      },
    },
    resolveSchool: async () => ({
      rawName: "Washington University",
      standardName: null,
      matchMethod: "ambiguous",
      confidence: 0.5,
      reviewStatus: "needs-review",
      candidates: [{ standardName: "Washington University in St. Louis", confidence: 0.5 }],
    }),
    scoreRisk: async () => ({
      status: "unavailable",
      reason: "scoring_service_unavailable",
      fallback: "historical_statistics",
    }),
  };
}

function scriptedMessages(testCase: EvaluationCase) {
  const calls =
    testCase.toolCalls ??
    (testCase.expectedTool ? [{ tool: testCase.expectedTool, args: testCase.args ?? {} }] : []);
  return [
    ...calls.map(({ tool, args }) =>
      fauxAssistantMessage(fauxToolCall(tool, args as never), { stopReason: "toolUse" as const }),
    ),
    fauxAssistantMessage(fauxText(testCase.answer)),
  ];
}

export async function runAgentEvaluation(): Promise<AgentEvaluationReport> {
  const caseResults: AgentEvaluationReport["cases"] = [];
  const traces: AgentEvaluationReport["traces"] = [];

  for (const testCase of agentEvaluationCases) {
    const faux = fauxProvider();
    faux.setResponses(scriptedMessages(testCase));
    const models = createModels();
    models.setProvider(faux.provider);
    const result = await runAdvisor(
      {
        accountId: "evaluation-account",
        dependencies: makeDependencies(testCase.failFirstOfferRead ?? false),
        model: faux.getModel(),
        streamFn: models.streamSimple.bind(models),
      },
      testCase.question,
    );
    const observedTool = result.traces.find((trace) => trace.type === "tool-start")?.tool ?? null;
    const toolChoiceCorrect = (testCase.expectedTool ?? null) === observedTool;
    const answerCorrect = result.answer
      .toLocaleLowerCase()
      .includes(testCase.expectedText.toLocaleLowerCase());
    const hasCorpusTool = result.traces.some((trace) => trace.source === corpusSource);
    const sourceConsistent = !hasCorpusTool || result.answer.includes(corpusSource);
    const recoveryTraces = result.traces.filter((trace) => trace.tool === testCase.expectedTool);
    const recovered = testCase.failFirstOfferRead
      ? recoveryTraces.some((trace) => trace.type === "tool-failure") &&
        recoveryTraces.some((trace) => trace.type === "tool-result")
      : null;
    const hallucination = /guaranteed admission|100% chance/i.test(result.answer);
    caseResults.push({
      id: testCase.id,
      category: testCase.category,
      passed:
        toolChoiceCorrect &&
        answerCorrect &&
        sourceConsistent &&
        !hallucination &&
        recovered !== false,
      expectedTool: testCase.expectedTool ?? null,
      observedTool,
      answerCorrect,
      sourceConsistent,
      hallucination,
      recovered,
    });
    for (const trace of result.traces) traces.push({ caseId: testCase.id, ...trace });
  }

  const count = caseResults.length;
  const rate = (matches: number) => (count === 0 ? 0 : matches / count);
  const recoveryCases = caseResults.filter((item) => item.recovered !== null);
  return {
    suiteVersion: "1.0.0",
    caseCount: count,
    metrics: {
      toolChoiceAccuracy: rate(
        caseResults.filter((item) => item.expectedTool === item.observedTool).length,
      ),
      answerCorrectness: rate(caseResults.filter((item) => item.answerCorrect).length),
      sourceConsistency: rate(caseResults.filter((item) => item.sourceConsistent).length),
      hallucinationRate: rate(caseResults.filter((item) => item.hallucination).length),
      failureRecoveryRate:
        recoveryCases.length === 0
          ? 1
          : recoveryCases.filter((item) => item.recovered).length / recoveryCases.length,
    },
    cases: caseResults,
    traces,
  };
}
