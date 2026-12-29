# 学校映射人工审核

`school-review-queue.json` 是 resolver 生成的只读审核队列。请在 `school-review-decisions.csv` 填写审核决定，不要修改队列 JSON 或原始数据文件。

CSV 每行对应一个 `reviewId`，字段顺序如下。

| 字段 | 填写要求 |
| --- | --- |
| `reviewId` | 保留模板中的 ID |
| `decision` | 只能填 `correct`、`incorrect` 或 `ambiguous` |
| `correctedStandardName` | `incorrect` 时填写正确的标准学校名，其他决定留空 |
| `notes` | 记录判断依据，可留空 |
| `reviewer` | 填审核人姓名或项目用户名 |
| `reviewedAt` | 填 UTC ISO-8601 时间，例如 `2026-12-29T10:00:00Z` |

`correct` 表示队列当前标准学校名正确，且该行必须已有标准学校名。`incorrect` 表示当前映射错误，必须给出映射表中存在的标准学校名。`ambiguous` 表示证据不足以确定唯一学校。每个已完成决定都必须填写审核人和审核时间。

首次生成队列时会创建带 30 个空白审核行的 CSV 模板。完成编辑后运行下面的命令。报告写入 `school-review-validation-report.json`，审核决定仍保存在 CSV 中。

```sh
bun run --cwd apps/server data:validate-school-reviews
```

验证报告中的 `verifiedCount` 只统计字段完整且有效的审核决定。`pendingCount` 显示剩余审核数量，`invalidCount` 和 `errors` 列出需要修正的 CSV 行。
