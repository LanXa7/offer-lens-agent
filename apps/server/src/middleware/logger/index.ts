import { pino } from "pino";

const transport =
  process.env.NODE_ENV === "production"
    ? undefined
    : pino.transport({
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "SYS:yyyy-mm-dd HH:mm:ss",
        },
      });

export const logger = pino(
  {
    level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === "production" ? "info" : "debug"),
    redact:
      process.env.NODE_ENV === "production" ? { paths: ["parameters"], remove: true } : undefined,
  },
  transport,
);
