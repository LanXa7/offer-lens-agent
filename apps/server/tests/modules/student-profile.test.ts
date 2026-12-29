import { describe, expect, it, vi } from "vitest"
import { Elysia } from "elysia"
import { studentProfileModule } from "../../src/modules/student-profile"
import { StudentProfileBusinessService } from "../../src/modules/student-profile/service"

vi.mock("../../src/db", () => ({ sql: {} }))

const app = new Elysia().use(studentProfileModule())

describe("student profile API", () => {
  it("requires an authenticated account before reading private profile data", async () => {
    const response = await app.handle(new Request("http://localhost/student-profile"))
    expect(response.status).toBe(401)
  })

  it("scopes profile reads to the authenticated account", async () => {
    const getProfile = vi
      .spyOn(StudentProfileBusinessService, "getProfile")
      .mockResolvedValue({ accountId: "123", undergraduateMajor: null } as never)
    const signer = new Elysia()
      .use((await import("../../src/plugins/jwt")).jwtPlugin())
      .get("/token", ({ jwt }) => jwt.sign({ sub: "123" }))
    const token = await (await signer.handle(new Request("http://localhost/token"))).text()
    const response = await app.handle(
      new Request("http://localhost/student-profile", {
        headers: { authorization: `Bearer ${token}` },
      }),
    )
    expect(response.status).toBe(200)
    expect(getProfile).toHaveBeenCalledWith("123")
    getProfile.mockRestore()
  })

  it("rejects an application update that is not owned by the current account", async () => {
    const updateApplication = vi
      .spyOn(StudentProfileBusinessService, "updateApplication")
      .mockResolvedValue(null)
    const signer = new Elysia()
      .use((await import("../../src/plugins/jwt")).jwtPlugin())
      .get("/token", ({ jwt }) => jwt.sign({ sub: "123" }))
    const token = await (await signer.handle(new Request("http://localhost/token"))).text()
    const response = await app.handle(
      new Request("http://localhost/student-profile/applications/456", {
        method: "PATCH",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ schoolName: "MIT" }),
      }),
    )
    expect(updateApplication).toHaveBeenCalledWith("123", "456", { schoolName: "MIT" })
    expect(response.status).toBe(404)
    updateApplication.mockRestore()
  })

  it("validates required application fields before persistence", async () => {
    const createApplication = vi.spyOn(StudentProfileBusinessService, "createApplication")
    const signer = new Elysia()
      .use((await import("../../src/plugins/jwt")).jwtPlugin())
      .get("/token", ({ jwt }) => jwt.sign({ sub: "123" }))
    const token = await (await signer.handle(new Request("http://localhost/token"))).text()
    const response = await app.handle(
      new Request("http://localhost/student-profile/applications", {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ schoolName: "", admissionYear: "" }),
      }),
    )
    expect(response.status).toBe(422)
    expect(createApplication).not.toHaveBeenCalled()
    createApplication.mockRestore()
  })
})
