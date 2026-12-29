import { Elysia, NotFound, ValidationError, status } from "elysia";
import { AuthError, BusinessError } from "../error";

function translateDatabaseError(error: Error): BusinessError | undefined {
  const databaseError = error as Error & { code?: unknown; constraint?: unknown };
  if (databaseError.code === "23505" && databaseError.constraint === "account_constraint_2") {
    return new BusinessError("EMAIL_EXISTS", "邮箱已存在");
  }
}

export function errorPlugin() {
  return new Elysia({ name: "api-error-handler" }).onError("global", ({ error }) => {
    const translatedError = error instanceof Error ? translateDatabaseError(error) : undefined;
    if (translatedError) {
      return status(200, {
        success: false,
        error: { code: translatedError.code, message: translatedError.message },
      });
    }

    if (error instanceof BusinessError) {
      return status(200, { success: false, error: { code: error.code, message: error.message } });
    }

    if (error instanceof AuthError) {
      return status(error.status, {
        success: false,
        error: { code: error.code, message: error.message },
      });
    }

    if (error instanceof ValidationError || error instanceof NotFound) {
      return;
    }

    return status(500, {
      success: false,
      error: { code: "INTERNAL_ERROR", message: "服务器内部错误" },
    });
  });
}
