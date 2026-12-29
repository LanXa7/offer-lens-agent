import { EntityManager, spi } from "@ts-grm/core";
import { newSqlClient, Postgres17Driver, spi as sqlSpi } from "@ts-grm/sql";
import { Pool } from "pg";
import { logger } from "../middleware/logger";
import { createSqlLoggingExecutor } from "./sql-logger";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL must be set before starting the server");
}

export const pool = new Pool({ connectionString });
export const driver = new Postgres17Driver(pool);
export const entityManager = EntityManager.of(import.meta.dir, "./../model");
export const databaseStrategy: spi.DatabaseStrategy = {
  namingStrategy: spi.UPPER_SNAKE_CASE_DATABASE_NAMING_STRATEGY,
  keywordStrategy: driver,
};

export const sql = newSqlClient(driver, {
  strategy: databaseStrategy.namingStrategy,
  entityManager,
  sqlLogger: {
    pretty: true,
    parameter: "PLACEHOLDER",
  },
  executorCreator: (executor: sqlSpi.Executor) => createSqlLoggingExecutor(executor, logger),
});
