import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { spi } from "@ts-grm/core";
import { entityManager, sql } from "./index";
import { readEntityDescriptions, type EntityDescriptions } from "./model-documents";

const databaseStrategy = (sql as typeof sql & { readonly strategy: spi.DatabaseStrategy }).strategy;

async function modelFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        return modelFiles(path);
      }
      return entry.isFile() && /\.(?:ts|js)$/.test(entry.name) ? [path] : [];
    }),
  );
  return nested.flat();
}

function quoteIdentifier(identifier: string): string {
  return '"' + identifier.replaceAll('"', "").toLowerCase() + '"';
}

export async function createSchemaWithComments() {
  const schema = await sql.createSchema();
  const descriptions: EntityDescriptions = new Map();
  for (const path of await modelFiles(join(import.meta.dir, "../model"))) {
    const source = await readFile(path, "utf8");
    for (const [name, fields] of readEntityDescriptions(source, path)) {
      descriptions.set(name, fields);
    }
  }

  const comments = new Map<string, string>();
  const addComment = (table: string, column: string, description: string) => {
    const tableName = quoteIdentifier(table);
    const columnName = quoteIdentifier(column);
    const literal = description.replaceAll("\\", "\\\\").replaceAll("'", "''");
    comments.set(
      `${tableName}.${columnName}`,
      `comment on column ${tableName}.${columnName} is E'${literal}';`,
    );
  };

  for (const entity of await entityManager.entities()) {
    const fields = descriptions.get(entity.name);
    if (!fields) {
      throw new Error(`Missing JSDoc documentation for ts-grm entity ${entity.name}`);
    }

    const table = entity.tableEntity.toTableName(databaseStrategy);
    for (const prop of entity.declaredPropMap.values()) {
      if (prop.isOverride && entity.tableSettings.sharedTable) {
        continue;
      }

      if (prop.mappedByProp == null && prop.storageType === "MIDDLE_TABLE") {
        const storage = prop.toStorage(databaseStrategy);
        if (storage?.kind === "MIDDLE_TABLE") {
          const keys = [
            [prop.thisKeyProp, storage.toThisColumns],
            [prop.targetKeyProp, storage.toTargetColumns],
          ] as const;
          for (const [key, columns] of keys) {
            for (const [index, column] of columns.entries()) {
              const scalar = key?.scalarProps?.[index];
              const description =
                scalar && descriptions.get(scalar.declaringEntity.name)?.get(scalar.name);
              if (description) {
                addComment(storage.name, column.name, description);
              }
            }
          }
        }
        continue;
      }

      const description =
        fields.get(prop.name) ?? (prop.referenceProp && fields.get(prop.referenceProp.name));
      if (!description) {
        continue;
      }

      for (const scalar of prop.scalarProps ?? []) {
        const storage = scalar.toStorage(databaseStrategy);
        if (storage?.kind === "COLUMN") {
          addComment(table, storage.name, description);
        }
      }
    }
  }

  return { schema, comments: [...comments.values()].sort() };
}
