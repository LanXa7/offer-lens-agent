import { describe, expect, it, vi } from "vitest";
import {
  createModels,
  fauxAssistantMessage,
  fauxProvider,
  fauxText,
  fauxToolCall,
} from "@earendil-works/pi-ai";
import { createAdvisorTools } from "../../src/modules/advisor/tools";
import { runAdvisor } from "../../src/modules/advisor/runtime";
import { advisorModule } from "../../src/modules/advisor";
import { Elysia } from "elysia";

type MockFunction = (...args: any[]) => any;

function mockFn<T extends MockFunction = MockFunction>(implementation?: T) {
  return vi.fn<T>(implementation);
}

describe("advisor read-only tools", () => {
  it("loads a minimal profile summary using only the authenticated account id", async () => {
    const getProfile = mockFn(async (accountId: string) => ({
      accountId,
      undergraduateSchool: "Example University",
      undergraduateGpa: "3.7/4.0",
      toeflTotal: "105",
      targetDegree: "MS",
      targetMajor: "Computer Science",
      targetAdmissionYear: "2027",
      privateNotes: "never expose this",
    }));
    const tools = createAdvisorTools("account-17", {
      profileRepository: { getProfile },
      offerRepository: { list: mockFn() },
      resolveSchool: mockFn(),
      scoreRisk: mockFn(),
    });

    const profileTool = tools.find((tool) => tool.name === "get_student_profile");
    expect(profileTool).toBeDefined();
    const result = await profileTool!.execute("call-1", {}, new AbortController().signal);

    expect(getProfile).toHaveBeenCalledWith("account-17");
    const textContent = result.content.find((content) => content.type === "text");
    expect(textContent?.type === "text" ? JSON.parse(textContent.text) : null).toEqual({
      status: "available",
      profile: {
        undergraduateSchool: "Example University",
        undergraduateGpa: "3.7/4.0",
        toeflTotal: "105",
        targetDegree: "MS",
        targetMajor: "Computer Science",
        targetAdmissionYear: "2027",
      },
      missingFields: [
        "undergraduateSchoolRank",
        "undergraduateMajor",
        "graduateSchool",
        "graduateMajor",
        "graduateGpa",
        "greTotal",
      ],
    });
    expect(JSON.stringify(result)).not.toContain("never expose this");
    expect(tools.every((tool) => tool.readOnly === true)).toBe(true);
  });

  it("reports full-corpus result counts while fetching only one summary row", async () => {
    const list = mockFn(async () => ({
      items: [],
      total: 2,
      page: 1,
      pageSize: 1,
      coverage: { admissionYears: ["2022", "2023"], resultCounts: { Admit: 1, Reject: 1 } },
    }));
    const tools = createAdvisorTools("account-17", {
      profileRepository: { getProfile: mockFn() },
      offerRepository: { list },
      resolveSchool: mockFn(async () => ({ reviewStatus: "needs-review", candidates: [] })),
      scoreRisk: mockFn(),
    });

    const statisticsTool = tools.find((tool) => tool.name === "historical_statistics")!;
    const result = await statisticsTool.execute(
      "call-2",
      { school: "Example University", degree: "MS" },
      new AbortController().signal,
    );
    const content = result.content.find((item) => item.type === "text");

    expect(list).toHaveBeenCalledWith({
      school: "Example University",
      degree: "MS",
      major: undefined,
      admissionYear: undefined,
      page: 1,
      pageSize: 1,
    });
    expect(content?.type === "text" ? JSON.parse(content.text) : null).toMatchObject({
      status: "available",
      total: 2,
      resultCounts: { Admit: 1, Reject: 1 },
      source: "HistoricalApplicationRecord shared corpus",
    });
  });

  it("caps historical case output at five structured records", async () => {
    const records = Array.from({ length: 5 }, (_, index) => ({
      id: String(index + 1),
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
        undergraduateMajor: "Computer Science",
        undergraduateGpa: "3.7",
        graduateSchool: null,
        graduateMajor: null,
        graduateGpa: null,
        graduateSchoolRank: null,
        toefl: "105",
        gre: null,
      },
      schoolMapping: {
        status: "matched" as const,
        method: "exact",
        standardName: "Example University",
        confidence: 1,
      },
    }));
    const list = mockFn(async () => ({
      items: records,
      total: 19,
      page: 1,
      pageSize: 5,
      coverage: { admissionYears: ["2023"], resultCounts: { Admit: 19 } },
    }));
    const tools = createAdvisorTools("account-17", {
      profileRepository: { getProfile: mockFn() },
      offerRepository: { list },
      resolveSchool: mockFn(),
      scoreRisk: mockFn(),
    });
    const casesTool = tools.find((tool) => tool.name === "search_historical_cases")!;
    const result = await casesTool.execute(
      "call-5",
      { school: "Example University" },
      new AbortController().signal,
    );
    const content = result.content.find((item) => item.type === "text");

    expect(list).toHaveBeenCalledWith({ school: "Example University", page: 1, pageSize: 5 });
    expect(content?.type === "text" ? JSON.parse(content.text) : null).toMatchObject({
      total: 19,
      returned: 5,
      truncated: true,
      source: "HistoricalApplicationRecord shared corpus",
    });
  });

  it("keeps ambiguous school results explicit and returns scorer fallback", async () => {
    const ambiguous = {
      rawName: "Washington University",
      standardName: null,
      reviewStatus: "needs-review",
      matchMethod: "ambiguous",
      confidence: 0.5,
      candidates: [{ standardName: "Washington University in St. Louis", confidence: 0.5 }],
    };
    const tools = createAdvisorTools("account-17", {
      profileRepository: { getProfile: mockFn() },
      offerRepository: { list: mockFn() },
      resolveSchool: mockFn(() => ambiguous),
      scoreRisk: mockFn(async () => ({
        status: "unavailable" as const,
        reason: "scoring_service_unavailable" as const,
        fallback: "historical_statistics" as const,
      })),
    });
    const resolve = tools.find((tool) => tool.name === "resolve_school")!;
    const score = tools.find((tool) => tool.name === "score_admission_risk")!;

    const resolution = await resolve.execute(
      "call-3",
      { schoolName: "Washington University" },
      new AbortController().signal,
    );
    const estimate = await score.execute(
      "call-4",
      { school: "Example University", degree: "MS" },
      new AbortController().signal,
    );

    expect(
      resolution.content.some((item) => item.type === "text" && item.text.includes("ambiguous")),
    ).toBe(true);
    expect(
      estimate.content.some(
        (item) => item.type === "text" && item.text.includes("historical_statistics"),
      ),
    ).toBe(true);
  });

  it("replaces repository failures with a safe retry message", async () => {
    const tools = createAdvisorTools("account-17", {
      profileRepository: {
        getProfile: mockFn(async () => {
          throw new Error("database rejected private password bytes");
        }),
      },
      offerRepository: { list: mockFn() },
      resolveSchool: mockFn(),
      scoreRisk: mockFn(),
    });
    const profileTool = tools.find((tool) => tool.name === "get_student_profile")!;

    await expect(
      profileTool.execute("call-failure", {}, new AbortController().signal),
    ).rejects.toThrow("Tool request failed. Retry or continue with available evidence.");
  });

  it("lets the pi Agent choose a historical tool and records its evidence trace", async () => {
    const faux = fauxProvider();
    const models = createModels();
    models.setProvider(faux.provider);
    faux.setResponses([
      fauxAssistantMessage(
        fauxToolCall("historical_statistics", { school: "Example University" }),
        {
          stopReason: "toolUse",
        },
      ),
      fauxAssistantMessage(fauxText("The historical corpus has 12 cases from 2019–2023.")),
    ]);
    const list = mockFn(async () => ({
      items: [],
      total: 12,
      page: 1,
      pageSize: 1,
      coverage: { admissionYears: ["2019", "2023"], resultCounts: { Admit: 4, Reject: 8 } },
    }));

    const result = await runAdvisor(
      {
        accountId: "account-17",
        dependencies: {
          profileRepository: { getProfile: mockFn() },
          offerRepository: { list },
          resolveSchool: mockFn(),
          scoreRisk: mockFn(),
        },
        model: faux.getModel(),
        streamFn: models.streamSimple.bind(models),
      },
      "Compare Example University admissions using historical cases",
    );

    expect(list).toHaveBeenCalledOnce();
    expect(result.answer).toContain("12 cases");
    expect(result.traces).toEqual([
      {
        type: "tool-start",
        tool: "historical_statistics",
        arguments: { school: "Example University" },
      },
      {
        type: "tool-result",
        tool: "historical_statistics",
        summary: "available, 12 records, years 2019, 2023, outcomes Admit=4, Reject=8",
        source: "HistoricalApplicationRecord shared corpus",
      },
    ]);
  });

  it("rejects unsupported requests before calling the model or tools", async () => {
    const streamFn = mockFn();
    const faux = fauxProvider();
    const models = createModels();
    models.setProvider(faux.provider);
    const result = await runAdvisor(
      {
        accountId: "account-17",
        dependencies: {
          profileRepository: { getProfile: mockFn() },
          offerRepository: { list: mockFn() },
          resolveSchool: mockFn(),
          scoreRisk: mockFn(),
        },
        model: faux.getModel(),
        streamFn,
      },
      "Write me a recipe for dinner",
    );

    expect(result.status).toBe("out-of-scope");
    expect(result.traces).toEqual([]);
    expect(streamFn).not.toHaveBeenCalled();
  });

  it("returns a retryable timeout result when the model stream stalls", async () => {
    const faux = fauxProvider();
    const models = createModels();
    models.setProvider(faux.provider);
    const pendingStream = mockFn(() => new Promise(() => {}));
    const result = await runAdvisor(
      {
        accountId: "account-17",
        dependencies: {
          profileRepository: { getProfile: mockFn() },
          offerRepository: { list: mockFn() },
          resolveSchool: mockFn(),
          scoreRisk: mockFn(),
        },
        model: faux.getModel(),
        streamFn: pendingStream as never,
        timeoutMs: 5,
      },
      "Compare school admissions",
    );

    expect(result.status).toBe("timed-out");
    expect(result.answer).toContain("Retry");
  });

  it("returns an interrupted result when the request signal is aborted", async () => {
    const faux = fauxProvider();
    const models = createModels();
    models.setProvider(faux.provider);
    const controller = new AbortController();
    controller.abort();
    const result = await runAdvisor(
      {
        accountId: "account-17",
        dependencies: {
          profileRepository: { getProfile: mockFn() },
          offerRepository: { list: mockFn() },
          resolveSchool: mockFn(),
          scoreRisk: mockFn(),
        },
        model: faux.getModel(),
        streamFn: models.streamSimple.bind(models),
        signal: controller.signal,
      },
      "Compare school admissions",
    );

    expect(result.status).toBe("cancelled");
    expect(result.answer).toContain("stopped");
  });
});

describe("advisor API account scope", () => {
  it("requires login and passes the verified account id to the advisor", async () => {
    const ask = mockFn(async (_accountId: string, _question: string) => ({
      answer: "Evidence-backed response",
      traces: [],
      status: "answered" as const,
    }));
    const app = new Elysia().use(advisorModule(ask));

    const unauthenticated = await app.handle(
      new Request("http://localhost/advisor/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "Compare school admissions" }),
      }),
    );
    expect(unauthenticated.status).toBe(401);
    expect(ask).not.toHaveBeenCalled();

    const signer = new Elysia()
      .use((await import("../../src/plugins/jwt")).jwtPlugin())
      .get("/token", ({ jwt }) => jwt.sign({ sub: "account-22" }));
    const token = await (await signer.handle(new Request("http://localhost/token"))).text();
    const response = await app.handle(
      new Request("http://localhost/advisor/ask", {
        method: "POST",
        headers: { authorization: "Bearer " + token, "content-type": "application/json" },
        body: JSON.stringify({ question: "Compare school admissions" }),
      }),
    );

    expect(response.status).toBe(200);
    expect(ask).toHaveBeenCalledWith(
      "account-22",
      "Compare school admissions",
      expect.any(AbortSignal),
    );
  });
});
