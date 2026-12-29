import { describe, expect, it } from "vitest";
import { Elysia } from "elysia";
import { AuthError, BusinessError } from "../../src/error";
import { errorPlugin } from "../../src/plugins/error";

describe("business errors", () => {
  it("keeps authentication errors separate from business errors", () => {
    const error = new AuthError("Invalid verification code", 401, "AUTH_CODE_INVALID");

    expect(error).not.toBeInstanceOf(BusinessError);
    expect(error.status).toBe(401);
    expect(error.code).toBe("AUTH_CODE_INVALID");
  });

  it("keeps business error codes and messages specific to each domain case", () => {
    const error = new BusinessError("ACCOUNT_CONFLICT", "邮箱已存在");

    expect(error.code).toBe("ACCOUNT_CONFLICT");
    expect(error.message).toBe("邮箱已存在");
  });

  it("returns business errors with HTTP 200 and success false", async () => {
    const app = new Elysia().use(errorPlugin()).get("/business-error", () => {
      throw new BusinessError("ACCOUNT_CONFLICT", "邮箱已存在");
    });
    const response = await app.handle(new Request("http://localhost/business-error"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: false,
      error: { code: "ACCOUNT_CONFLICT", message: "邮箱已存在" },
    });
  });

  it("translates the Account email unique constraint into a business error", async () => {
    const duplicateEmailError = Object.assign(new Error("duplicate key"), {
      code: "23505",
      constraint: "account_constraint_2",
    });
    const app = new Elysia().use(errorPlugin()).get("/duplicate-email", () => {
      throw duplicateEmailError;
    });
    const response = await app.handle(new Request("http://localhost/duplicate-email"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: false,
      error: { code: "EMAIL_EXISTS", message: "邮箱已存在" },
    });
  });

  it("translates the Account email unique constraint to a business error", async () => {
    const duplicateEmailError = Object.assign(new Error("duplicate key"), {
      code: "23505",
      constraint: "account_constraint_2",
    });
    const app = new Elysia().use(errorPlugin()).get("/duplicate-email", () => {
      throw duplicateEmailError;
    });
    const response = await app.handle(new Request("http://localhost/duplicate-email"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: false,
      error: { code: "EMAIL_EXISTS", message: "邮箱已存在" },
    });
  });

  it("keeps authentication errors separate and preserves their HTTP status", async () => {
    const app = new Elysia().use(errorPlugin()).get("/auth-error", () => {
      throw new AuthError("验证码错误次数过多，请稍后重试", 429, "AUTH_CODE_LOCKED");
    });
    const response = await app.handle(new Request("http://localhost/auth-error"));

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({
      success: false,
      error: { code: "AUTH_CODE_LOCKED", message: "验证码错误次数过多，请稍后重试" },
    });
  });
});
