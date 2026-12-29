import { cors } from "@elysia/cors";
import { openapi } from "@elysia/openapi";
import { Elysia } from "elysia";
import { loggerPlugin } from "./plugins/logger";

export const app = new Elysia()
  .use(cors())
  .use(openapi())
  .use(loggerPlugin())
  .get("/health", () => ({ status: "ok" as const }));

export type App = typeof app;
