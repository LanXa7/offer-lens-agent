import { cors } from "@elysia/cors";
import { openapi } from "@elysia/openapi";
import { Elysia } from "elysia";
import { loggerPlugin } from "./plugins/logger";
import { authModule } from "./auth";
import { errorPlugin } from "./plugins/error";
import { studentProfileModuleInstance } from "./modules/student-profile";
import { modelConfigModule } from "./modules/model-config";
import { admissionRiskModule } from "./modules/admission-risk";
import { offerCardsModuleInstance } from "./modules/offer-cards";
import { advisorModuleInstance } from "./modules/advisor";

export const app = new Elysia()
  .use(
    cors({
      origin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
      allowedHeaders: ["Content-Type", "Authorization"],
    }),
  )
  .use(openapi())
  .use(loggerPlugin())
  .use(errorPlugin())
  .use(authModule())
  .use(studentProfileModuleInstance)
  .use(modelConfigModule())
  .use(admissionRiskModule())
  .use(offerCardsModuleInstance)
  .use(advisorModuleInstance);

export type App = typeof app;
