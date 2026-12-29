import { beforeEach, describe, expect, it, vi } from "vitest";
import { Elysia } from "elysia";
import { studentProfileModule } from "../../src/modules/student-profile";

const repository = {
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  listApplications: vi.fn(),
  createApplication: vi.fn(),
  updateApplication: vi.fn(),
  deleteApplication: vi.fn(),
};

const app = new Elysia().use(studentProfileModule(repository));

describe("student profile API", () => {
  beforeEach(() => vi.clearAllMocks());

  it("requires an authenticated account before reading private profile data", async () => {
    const response = await app.handle(new Request("http://localhost/student-profile"));
    expect(response.status).toBe(401);
    expect(repository.getProfile).not.toHaveBeenCalled();
  });

  it("scopes profile reads to the authenticated account", async () => {
    repository.getProfile.mockResolvedValue({ accountId: "123", undergraduateMajor: null });
    const signer = new Elysia()
      .use((await import("../../src/plugins/jwt")).jwtPlugin())
      .get("/token", ({ jwt }) => jwt.sign({ sub: "123" }));
    const token = await (await signer.handle(new Request("http://localhost/token"))).text();
    const response = await app.handle(
      new Request("http://localhost/student-profile", {
        headers: { authorization: `Bearer ${token}` },
      }),
    );

    expect(response.status).toBe(200);
    expect(repository.getProfile).toHaveBeenCalledWith("123");
  });

  it("rejects an application update that is not owned by the current account", async () => {
    repository.updateApplication.mockResolvedValue(null);
    const signer = new Elysia()
      .use((await import("../../src/plugins/jwt")).jwtPlugin())
      .get("/token", ({ jwt }) => jwt.sign({ sub: "123" }));
    const token = await (await signer.handle(new Request("http://localhost/token"))).text();
    const response = await app.handle(
      new Request("http://localhost/student-profile/applications/456", {
        method: "PATCH",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ schoolName: "MIT" }),
      }),
    );

    expect(repository.updateApplication).toHaveBeenCalledWith("123", "456", { schoolName: "MIT" });
    expect(response.status).toBe(404);
  });

  it("validates required application fields before persistence", async () => {
    const signer = new Elysia()
      .use((await import("../../src/plugins/jwt")).jwtPlugin())
      .get("/token", ({ jwt }) => jwt.sign({ sub: "123" }));
    const token = await (await signer.handle(new Request("http://localhost/token"))).text();
    const response = await app.handle(
      new Request("http://localhost/student-profile/applications", {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ schoolName: "", admissionYear: "" }),
      }),
    );

    expect(response.status).toBe(422);
    expect(repository.createApplication).not.toHaveBeenCalled();
  });
});
