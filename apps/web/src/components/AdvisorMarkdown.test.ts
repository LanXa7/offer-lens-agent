import { expect, it } from "vitest"
import { createSSRApp } from "vue"
import { renderToString } from "vue/server-renderer"
import AdvisorMarkdown from "./AdvisorMarkdown.vue"

it("renders advisor headings, lists, tables and code blocks", async () => {
  const text = [
    "## 历史结果",
    "- **样本数**",
    "| 学校 | 样本数 |\n| --- | --- |\n| 示例大学 | 12 |",
    "```text\n2023\n```",
  ].join("\n\n")

  const html = await renderToString(createSSRApp(AdvisorMarkdown, { text }))

  expect(html).toContain("<h2>历史结果</h2>")
  expect(html).toContain("<li><strong>样本数</strong></li>")
  expect(html).toContain('<div class="overflow-x-auto"><table')
  expect(html).toContain("<td>示例大学</td>")
  expect(html).toContain('<pre><code class="language-text">2023')
})

it("escapes response HTML and prevents unsafe links and automatic image requests", async () => {
  const text = [
    "<button>未经授权的按钮</button>",
    "[不安全的链接](javascript:void(0))",
    "![外部图片](https://example.test/image.png)",
    "[数据来源](https://example.test/source)",
  ].join("\n\n")

  const html = await renderToString(createSSRApp(AdvisorMarkdown, { text }))

  expect(html).toContain("&lt;button&gt;")
  expect(html).not.toContain("<button>")
  expect(html).not.toContain('href="javascript:')
  expect(html).not.toContain("<img")
  expect(html).toContain('<a href="https://example.test/source">数据来源</a>')
})
