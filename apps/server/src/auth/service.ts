import { createHash, randomInt } from "node:crypto";
import nodemailer from "nodemailer";
import { AuthError } from "../error";
import { Account } from "../model/account";
import { nextId } from "../shared/id";
import type { AuthModel } from "./model";

const CODE_TTL_SECONDS = 180;
const SEND_COOLDOWN_SECONDS = 60;
const FAILURE_WINDOW_SECONDS = 900;
const FAILURE_LIMIT = 5;
const FAILURE_LOCK_SECONDS = 900;
export function normalizeEmail(email: string): string {
  const trimmedEmail = email.trim();
  const separator = trimmedEmail.lastIndexOf("@");
  const localPart = trimmedEmail.slice(0, separator);
  const domain = trimmedEmail.slice(separator + 1).toLowerCase();

  return `${localPart}@${domain}`;
}

function emailKey(email: string, purpose: string): string {
  const digest = createHash("sha256").update(email).digest("hex");
  return `auth:${purpose}:${digest}`;
}

function getMailer() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const password = process.env.SMTP_PASSWORD;

  if (!host || !user || !password) {
    throw new Error("SMTP environment is not configured");
  }

  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 465),
    secure: process.env.SMTP_SECURE !== "false",
    auth: { user, pass: password },
  });
}

async function incrementFailureCount(email: string): Promise<void> {
  const { redis } = await import("../middleware/redis");
  const key = emailKey(email, "failures");
  await redis.eval(
    "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; if count >= tonumber(ARGV[2]) then redis.call('SET', KEYS[2], '1', 'EX', ARGV[3]); end; return count",
    2,
    key,
    emailKey(email, "locked"),
    FAILURE_WINDOW_SECONDS,
    FAILURE_LIMIT,
    FAILURE_LOCK_SECONDS,
  );
}

export async function requestCode(input: AuthModel["requestCode"]): Promise<void> {
  const { redis } = await import("../middleware/redis");
  const email = normalizeEmail(input.email);
  const sendKey = emailKey(email, "send-cooldown");
  const accepted = await redis.set(sendKey, "1", "EX", SEND_COOLDOWN_SECONDS, "NX");
  if (!accepted) {
    throw new AuthError("验证码发送过于频繁，请稍后重试", 429, "AUTH_CODE_COOLDOWN");
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const codeKey = emailKey(email, "code");
  await redis.set(codeKey, code, "EX", CODE_TTL_SECONDS);

  try {
    const mailer = getMailer();
    await mailer.sendMail({
      from: process.env.SMTP_FROM ?? process.env.SMTP_USER,
      to: email,
      subject: "Offer Lens 登录验证码",
      text: `你的登录验证码是 ${code}，3 分钟内有效。`,
    });
  } catch (error) {
    await redis.del(sendKey, codeKey);
    throw error;
  }
}

export async function verifyCode(
  input: AuthModel["verifyCode"],
): Promise<{ id: string; email: string }> {
  const { redis } = await import("../middleware/redis");
  const email = normalizeEmail(input.email);
  const lockKey = emailKey(email, "locked");
  if (await redis.exists(lockKey)) {
    throw new AuthError("验证码错误次数过多，请稍后重试", 429, "AUTH_CODE_LOCKED");
  }

  const codeKey = emailKey(email, "code");
  const isValidCode = await redis.eval(
    "local code = redis.call('GET', KEYS[1]); if code and code == ARGV[1] then redis.call('DEL', KEYS[1]); return 1; end; return 0",
    1,
    codeKey,
    input.code,
  );
  if (isValidCode !== 1) {
    await incrementFailureCount(email);
    throw new AuthError("邮箱或验证码错误", 401, "AUTH_CODE_INVALID");
  }

  await redis.del(emailKey(email, "failures"));
  const { sql } = await import("../db");
  const result = await sql
    .createInsert(Account, "id", "email")
    .row(nextId(), email)
    .onConflict("email")
    .doFakeUpdate()
    .returning("id", "email")
    .execute();
  const row = result.rows[0];
  if (!row) {
    throw new Error("Account could not be created");
  }

  const [id, accountEmail] = row;
  return { id, email: accountEmail };
}
