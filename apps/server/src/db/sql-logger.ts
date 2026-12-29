import { spi } from "@ts-grm/sql";
import type { Logger } from "pino";

const slowQueryThresholdMs = 500;

export function createSqlLoggingExecutor(executor: spi.Executor, logger: Logger): spi.Executor {
  return new (class extends spi.AbstractExecutorWrapper {
    override execute(sql: string): Promise<void> {
      return logExecution(logger, { sql, operation: "EXECUTE" }, () => super.execute(sql));
    }

    override executeUpdate(
      sql: string,
      args: ReadonlyArray<spi.Value>,
      purpose: spi.Purpose,
    ): ReturnType<spi.Executor["executeUpdate"]> {
      return logExecution(
        logger,
        { sql, parameters: args.map((arg) => arg.value), purpose: purpose.kind },
        () => super.executeUpdate(sql, args, purpose),
        (rowCount) => ({ rowCount }),
      );
    }

    override executeQuery(
      sql: string,
      args: ReadonlyArray<spi.Value>,
      purpose: spi.Purpose,
    ): ReturnType<spi.Executor["executeQuery"]> {
      return logExecution(
        logger,
        { sql, parameters: args.map((arg) => arg.value), purpose: purpose.kind },
        () => super.executeQuery(sql, args, purpose),
        (rows) => ({ rowCount: rows.length }),
      );
    }

    override executeQueries(
      sql: string,
      binds: ReadonlyArray<ReadonlyArray<spi.Value>>,
      purpose: spi.Purpose,
    ): ReturnType<spi.Executor["executeQueries"]> {
      return logExecution(
        logger,
        {
          sql,
          parameters: binds.map((args) => args.map((arg) => arg.value)),
          purpose: purpose.kind,
        },
        () => super.executeQueries(sql, binds, purpose),
        (rows) => ({ rowCount: rows.reduce((count, result) => count + result.length, 0) }),
      );
    }
  })(executor);
}

function logExecution<T>(
  logger: Logger,
  fields: Record<string, unknown>,
  operation: () => Promise<T>,
  resultFields: (result: T) => Record<string, unknown> = () => ({}),
): Promise<T> {
  const startedAt = performance.now();

  return operation().then(
    (result) => {
      const elapsedMs = performance.now() - startedAt;
      const logFields = { ...fields, ...resultFields(result), durationMs: Math.round(elapsedMs) };
      const message = "ts-grm SQL";

      if (elapsedMs > slowQueryThresholdMs) {
        logger.warn(logFields, message);
      } else {
        logger.debug(logFields, message);
      }

      return result;
    },
    (error: unknown) => {
      logger.error(
        { ...fields, err: error, durationMs: Math.round(performance.now() - startedAt) },
        "ts-grm SQL failed",
      );
      throw error;
    },
  );
}
