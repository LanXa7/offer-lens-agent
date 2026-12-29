import { treaty } from "@elysia/eden";
import type { App } from "../../../server/src/app";

let authToken: string | undefined;

export function setAuthToken(token: string) {
  authToken = token;
}

export const eden = treaty<App>(
  import.meta.env.VITE_API_BASE_URL ??
    (typeof window === "undefined" ? "http://localhost:3000" : "/api"),
  {
    onRequest: (_path, options) => {
      if (!authToken) {
        return;
      }

      const headers = new Headers(options.headers);
      headers.set("Authorization", `Bearer ${authToken}`);
      return { ...options, headers };
    },
  },
);
