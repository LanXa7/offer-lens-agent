import { treaty } from "@elysia/eden"
import type { App } from "../../../server/src/app"

let authToken: string | undefined
let accountEmail: string | undefined

export function setAuthToken(token: string, email?: string) {
  authToken = token
  accountEmail = token ? email : undefined
}

export function hasAuthToken() {
  return Boolean(authToken)
}

export function getAccountEmail() {
  return accountEmail
}

const apiBaseUrl = typeof window === "undefined" ? "http://localhost:3000" : "/api"

export const eden = treaty<App>(apiBaseUrl, {
  keepDomain: true,
  onRequest: (_path, options) => {
    if (!authToken) {
      return
    }

    const headers = new Headers(options.headers)
    headers.set("Authorization", `Bearer ${authToken}`)
    return { ...options, headers }
  },
})
