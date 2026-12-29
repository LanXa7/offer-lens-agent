import { Elysia } from "elysia";
import { AuthError } from "../../error";
import { errorPlugin } from "../../plugins/error";
import { userContext } from "../../plugins/user-context";
import type { UserContext } from "../../plugins/user-context";
import { StudentProfileModel, type StudentProfileModel as StudentProfileInput } from "./model";
import { studentProfileRepository, type StudentProfileRepository } from "./service";

function requireAccount(accountId: string | undefined) {
  if (!accountId) {
    throw new AuthError("请先登录后再管理学生资料", 401, "AUTH_REQUIRED");
  }
  return accountId;
}

export function studentProfileModule(
  repository: StudentProfileRepository = studentProfileRepository,
) {
  return new Elysia({ prefix: "/student-profile" })
    .use(errorPlugin())
    .use(userContext())
    .model(StudentProfileModel)
    .get("/", ({ userContext }) => repository.getProfile(requireAccount(userContext?.accountId)))
    .patch(
      "/",
      { body: "updateProfile" },
      ({
        userContext,
        body,
      }: {
        userContext: UserContext;
        body: StudentProfileInput["updateProfile"];
      }) =>
        repository.updateProfile(
          requireAccount(userContext?.accountId),
          body as StudentProfileInput["updateProfile"],
        ),
    )
    .get("/applications", ({ userContext }) =>
      repository.listApplications(requireAccount(userContext?.accountId)),
    )
    .post(
      "/applications",
      { body: "createApplication" },
      ({
        userContext,
        body,
      }: {
        userContext: UserContext;
        body: StudentProfileInput["createApplication"];
      }) =>
        repository.createApplication(
          requireAccount(userContext?.accountId),
          body as StudentProfileInput["createApplication"],
        ),
    )
    .patch(
      "/applications/:applicationId",
      { body: "updateApplication" },
      async ({
        userContext,
        params,
        body,
        set,
      }: {
        userContext: UserContext;
        params: { applicationId: string };
        body: StudentProfileInput["updateApplication"];
        set: { status?: number | string };
      }) => {
        const application = await repository.updateApplication(
          requireAccount(userContext?.accountId),
          params.applicationId,
          body as StudentProfileInput["updateApplication"],
        );
        if (!application) {
          set.status = 404;
          return { error: "Application not found" };
        }
        return application;
      },
    )
    .delete(
      "/applications/:applicationId",
      async ({
        userContext,
        params,
        set,
      }: {
        userContext: UserContext;
        params: { applicationId: string };
        set: { status?: number | string };
      }) => {
        const removed = await repository.deleteApplication(
          requireAccount(userContext?.accountId),
          params.applicationId,
        );
        if (!removed) {
          set.status = 404;
          return { error: "Application not found" };
        }
        return { removed: true as const };
      },
    );
}

export const studentProfileModuleInstance = studentProfileModule();
