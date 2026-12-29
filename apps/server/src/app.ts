import { cors } from "@elysia/cors";
import { openapi } from "@elysia/openapi";
import { Elysia } from "elysia";
import { loggerPlugin } from "./plugins/logger";
import { authModule } from "./auth";
import { errorPlugin } from "./plugins/error";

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
  .use(authModule());

export type App = typeof app;
