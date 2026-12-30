import { VueQueryPlugin } from "@tanstack/vue-query"
import { afterEach, expect, it } from "vitest"
import { createSSRApp } from "vue"
import { renderToString } from "vue/server-renderer"
import { createMemoryHistory, createRouter } from "vue-router"
import { routes } from "vue-router/auto-routes"
import App from "./App.vue"
import { setAuthToken } from "./api/eden"

afterEach(() => setAuthToken(""))

it.each([
  ["/offers", "返回主页"],
  ["/settings", "返回首页"],
  ["/advisor", "首页"],
])("links from %s back to the student profile", async (path, label) => {
  setAuthToken("test-token", "student@example.test")
  const router = createRouter({ history: createMemoryHistory(), routes })
  const app = createSSRApp(App).use(router).use(VueQueryPlugin)
  await router.push(path)

  const html = await renderToString(app)
  const link = html.match(new RegExp(`<a\\b[^>]*href="([^"]+)"[^>]*>${label}</a>`))

  expect(link?.[1]).toBe("/dashboard")
})
