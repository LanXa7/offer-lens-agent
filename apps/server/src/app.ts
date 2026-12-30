import { cors } from "@elysia/cors"
import { openapi } from "@elysia/openapi"
import { Elysia } from "elysia"
import { loggerPlugin } from "./plugins/logger"
import { authModule } from "./auth"
import { errorPlugin } from "./plugins/error"
import { studentProfileModule } from "./modules/student-profile"
import { modelConfigModule } from "./modules/model-config"
import { admissionRiskModule } from "./modules/admission-risk"
import { offerCardsModule } from "./modules/offer-cards"
import { advisorModule } from "./modules/advisor"

export const app = new Elysia()
  .use(
    cors({
      origin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS", "HEAD"],
      allowedHeaders: ["Content-Type", "Authorization"],
    }),
  )
  .use(openapi())
  .use(loggerPlugin())
  .use(errorPlugin())
  .use(authModule())
  .use(studentProfileModule())
  .use(modelConfigModule())
  .use(admissionRiskModule())
  .use(offerCardsModule())
  .use(advisorModule())

export type App = typeof app
