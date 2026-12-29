import { Elysia } from "elysia";
import { AuthError } from "../../error/auth-error";
import { userContext } from "../../plugins/user-context";
import { AdmissionRiskModel, type AdmissionRiskRequest } from "./model";
import { scoreAdmissionRisk } from "./service";

export function admissionRiskModule() {
  return new Elysia({ prefix: "/internal/admission-risk" })
    .use(userContext())
    .model(AdmissionRiskModel)
    .post(
      "/v1/score",
      ({
        body,
        userContext,
      }: {
        body: AdmissionRiskRequest;
        userContext: { accountId: string } | null;
      }) => {
        if (!userContext) throw new AuthError("请先登录", 401, "AUTH_REQUIRED");
        return scoreAdmissionRisk(body);
      },
      { body: "score" },
    );
}
