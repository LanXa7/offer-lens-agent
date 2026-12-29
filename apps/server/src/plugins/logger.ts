import { Elysia, ElysiaStatus, StatusMap } from "elysia";
import { logger } from "../middleware/logger";

const loggedMethods = new Set(["GET", "POST", "PUT", "DELETE", "PATCH"]);

export function loggerPlugin() {
  const startedAtByRequest = new WeakMap<Request, number>();

  return new Elysia({ name: "request-logger" })
    .onBeforeHandle("global", ({ request, route, path }) => {
      if (!loggedMethods.has(request.method)) {
        return;
      }

      startedAtByRequest.set(request, performance.now());
      logger.info({ method: request.method, route: route || path }, "HTTP request");
    })
    .mapResponse("global", ({ request, route, path, responseValue, set }) => {
      if (!loggedMethods.has(request.method)) {
        return;
      }

      const status =
        responseValue instanceof Response || responseValue instanceof ElysiaStatus
          ? responseValue.status
          : typeof set.status === "string"
            ? StatusMap[set.status]
            : (set.status ?? 200);
      const startedAt = startedAtByRequest.get(request);

      logger.info(
        {
          method: request.method,
          route: route || path,
          status,
          durationMs:
            startedAt === undefined ? undefined : Math.round(performance.now() - startedAt),
        },
        "HTTP response",
      );
    });
}
