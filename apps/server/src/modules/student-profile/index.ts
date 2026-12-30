import { Elysia } from "elysia"
import { userContext } from "../../plugins/user-context"
import { StudentProfileModel } from "./model"
import { StudentProfileBusinessService } from "./service"

export function studentProfileModule() {
  return new Elysia({ prefix: "/student-profile" })
    .use(userContext())
    .guard({ requireAccount: "请先登录后再管理学生资料" })
    .model(StudentProfileModel)
    .get("/", ({ accountId }) => StudentProfileBusinessService.getProfile(accountId))
    .patch("/", { body: "updateProfile" }, ({ accountId, body }) =>
      StudentProfileBusinessService.updateProfile(accountId, body),
    )
    .get("/applications", ({ accountId }) =>
      StudentProfileBusinessService.listApplications(accountId),
    )
    .post("/applications", { body: "createApplication" }, ({ accountId, body }) =>
      StudentProfileBusinessService.createApplication(accountId, body),
    )
    .patch(
      "/applications/:applicationId",
      { body: "updateApplication" },
      async ({ accountId, params, body, set }) => {
        const application = await StudentProfileBusinessService.updateApplication(
          accountId,
          params.applicationId,
          body,
        )
        if (!application) {
          set.status = 404
          return { error: "Application not found" }
        }
        return application
      },
    )
    .delete("/applications/:applicationId", async ({ accountId, params, set }) => {
      const removed = await StudentProfileBusinessService.deleteApplication(
        accountId,
        params.applicationId,
      )
      if (!removed) {
        set.status = 404
        return { error: "Application not found" }
      }
      return { removed: true as const }
    })
}
