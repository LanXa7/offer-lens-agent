import { treaty } from "@elysia/eden";
import type { App } from "../../../server/src/app";

export const eden = treaty<App>(
  import.meta.env.VITE_API_BASE_URL ??
    (typeof window === "undefined" ? "http://localhost:3000" : "/api"),
);
