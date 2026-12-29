import { parse } from "@babel/parser";

type BabelNode = {
  type: string;
  [key: string]: any;
};
export type EntityDescriptions = Map<string, Map<string, string>>;

function jsDocText(comments: BabelNode[] | null | undefined): string | undefined {
  const documentation = comments?.findLast(
    (comment) => comment.type === "CommentBlock" && comment.value.startsWith("*"),
  );
  if (!documentation) {
    return undefined;
  }

  const lines = documentation.value
    .split(/\r?\n/)
    .map((line: string) => line.replace(/^\s*\* ?/, "").trimEnd());
  const firstTag = lines.findIndex((line: string) => line.trimStart().startsWith("@"));
  const description = (firstTag < 0 ? lines : lines.slice(0, firstTag)).join("\n").trim();
  return description || undefined;
}

function propertyName(node: BabelNode): string | undefined {
  if (node.type === "Identifier") {
    return node.name;
  }
  if (node.type === "StringLiteral" || node.type === "NumericLiteral") {
    return String(node.value);
  }
  return undefined;
}

export function readEntityDescriptions(source: string, fileName = "model.ts"): EntityDescriptions {
  const ast = parse(source, { sourceType: "module", plugins: ["typescript"] });
  const descriptions: EntityDescriptions = new Map();

  for (const statement of ast.program.body as BabelNode[]) {
    const declaration =
      statement.type === "ExportNamedDeclaration" ? statement.declaration : statement;
    if (declaration?.type !== "VariableDeclaration") {
      continue;
    }

    for (const variable of declaration.declarations as BabelNode[]) {
      const init = variable.init as BabelNode | null;
      if (
        init?.type !== "CallExpression" ||
        init.callee?.type !== "Identifier" ||
        init.callee.name !== "model"
      ) {
        continue;
      }

      const [modelName, , entityClass] = init.arguments as BabelNode[];
      if (modelName?.type !== "StringLiteral" || entityClass?.type !== "ClassExpression") {
        continue;
      }

      const fields = new Map<string, string>();
      for (const member of entityClass.body.body as BabelNode[]) {
        if (member.type !== "ClassProperty" || member.static || member.computed) {
          continue;
        }

        const name = propertyName(member.key);
        if (!name) {
          continue;
        }
        const description = jsDocText(member.leadingComments);
        if (!description) {
          throw new Error(`${fileName}: ${modelName.value}.${name} must have a JSDoc description`);
        }
        fields.set(name, description);
      }
      descriptions.set(modelName.value, fields);
    }
  }

  return descriptions;
}
