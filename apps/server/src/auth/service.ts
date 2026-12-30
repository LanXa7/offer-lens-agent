import { createHash, randomInt } from "node:crypto"
import nodemailer from "nodemailer"
import { AuthError } from "../error"
import { Account } from "../model/account"
import { nextId } from "../shared/id"
import type { AuthModel } from "./model"
import { redis } from "../middleware/redis"
import { sql } from "../db"

const CODE_TTL_SECONDS = 180
const SEND_COOLDOWN_SECONDS = 60
const FAILURE_WINDOW_SECONDS = 900
const FAILURE_LIMIT = 5
const FAILURE_LOCK_SECONDS = 900
export function normalizeEmail(email: string): string {
  const trimmedEmail = email.trim()
  const separator = trimmedEmail.lastIndexOf("@")
  const localPart = trimmedEmail.slice(0, separator)
  const domain = trimmedEmail.slice(separator + 1).toLowerCase()

  return `${localPart}@${domain}`
}

function emailKey(email: string, purpose: string): string {
  const digest = createHash("sha256").update(email).digest("hex")
  return `auth:${purpose}:${digest}`
}

function getMailer() {
  const host = process.env.SMTP_HOST
  const user = process.env.SMTP_USER
  const password = process.env.SMTP_PASSWORD

  if (!host || !user || !password) {
    throw new Error("SMTP environment is not configured")
  }

  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 465),
    secure: process.env.SMTP_SECURE !== "false",
    auth: { user, pass: password },
  })
}

async function incrementFailureCount(email: string): Promise<void> {
  const key = emailKey(email, "failures")
  await redis.eval(
    "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; if count >= tonumber(ARGV[2]) then redis.call('SET', KEYS[2], '1', 'EX', ARGV[3]); end; return count",
    2,
    key,
    emailKey(email, "locked"),
    FAILURE_WINDOW_SECONDS,
    FAILURE_LIMIT,
    FAILURE_LOCK_SECONDS,
  )
}

export async function requestCode(input: AuthModel["requestCode"]): Promise<void> {
  const email = normalizeEmail(input.email)
  const sendKey = emailKey(email, "send-cooldown")
  const accepted = await redis.set(sendKey, "1", "EX", SEND_COOLDOWN_SECONDS, "NX")
  if (!accepted) {
    throw new AuthError("验证码发送过于频繁，请稍后重试", 429, "AUTH_CODE_COOLDOWN")
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0")
  const codeKey = emailKey(email, "code")
  await redis.set(codeKey, code, "EX", CODE_TTL_SECONDS)

  try {
    const mailer = getMailer()
    await mailer.sendMail({
      from: process.env.SMTP_FROM ?? process.env.SMTP_USER,
      to: email,
      subject: "Offer Lens 登录验证码",
      text: `你的登录验证码是 ${code}，3 分钟内有效。`,
    })
  } catch (error) {
    await redis.del(sendKey, codeKey)
    throw error
  }
}

export async function verifyCode(
  input: AuthModel["verifyCode"],
  signToken: (accountId: string) => Promise<string>,
) {
  const email = normalizeEmail(input.email)
  const lockKey = emailKey(email, "locked")
  if (await redis.exists(lockKey)) {
    throw new AuthError("验证码错误次数过多，请稍后重试", 429, "AUTH_CODE_LOCKED")
  }

  const codeKey = emailKey(email, "code")
  const storedCode = await redis.get(codeKey)
  if (storedCode !== input.code) {
    await incrementFailureCount(email)
    throw new AuthError("邮箱或验证码错误", 401, "AUTH_CODE_INVALID")
  }

  const result = await sql.execute(() => {
    return sql
      .createInsert(Account, "id", "email")
      .row(nextId(), email)
      .onConflict("email")
      .doFakeUpdate()
      .returning("id", "email")
      .execute()
  })
  const row = result.rows[0]
  if (!row) {
    throw new Error("Account could not be created")
  }

  const [id, accountEmail] = row
  const token = await signToken(id)

  // 写库和签名期间可能已重发或完成登录，只允许一个请求消费原验证码。
  const consumed = await redis.eval(
    `if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
     redis.call('DEL', KEYS[1], KEYS[2])
     return 1`,
    2,
    codeKey,
    emailKey(email, "failures"),
    input.code,
  )
  if (consumed !== 1) {
    throw new AuthError("邮箱或验证码错误", 401, "AUTH_CODE_INVALID")
  }
  return { account: { id, email: accountEmail }, token }
}
