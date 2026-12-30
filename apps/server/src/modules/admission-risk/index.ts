import { Elysia } from "elysia"
import { userContext } from "../../plugins/user-context"
import { AdmissionRiskModel, type AdmissionRiskRequest } from "./model"
import { scoreAdmissionRisk } from "./service"

export function admissionRiskModule() {
  return new Elysia({ prefix: "/internal/admission-risk" })
    .use(userContext())
    .model(AdmissionRiskModel)
    .post(
      "/v1/score",
      { body: "score", requireAccount: true },
      ({ body }) => scoreAdmissionRisk(body as AdmissionRiskRequest),
    )
}
