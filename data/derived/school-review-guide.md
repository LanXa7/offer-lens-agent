# 学校映射人工审核

school-review-decisions.csv 为每个审核项提供自包含的审核上下文。school-review-queue.json 是 resolver 生成的只读审核队列。请只编辑 CSV 中的决定字段，不要修改队列 JSON 或原始数据文件。

CSV 每行对应一个 reviewId，字段顺序如下。

| 字段 | 填写要求 |
| --- | --- |
| reviewId | 保留模板中的 ID |
| resolver | 只读上下文，显示学校 resolver 类型 |
| rawName | 只读上下文，显示来源中的学校名称 |
| proposedStandardName | 只读上下文，显示当前建议的标准学校名 |
| proposedRankBand | 只读上下文，显示当前建议学校的排名档 |
| matchMethod | 只读上下文，显示匹配方法 |
| confidence | 只读上下文，显示匹配置信度 |
| candidateSummary | 只读上下文，列出候选学校、排名档和候选置信度 |
| decision | 只能填 correct、incorrect、ambiguous 或 out-of-catalog |
| correctedStandardName | incorrect 时填写正确的标准学校名，其他决定留空 |
| notes | 记录判断依据，可留空 |
| reviewer | 填审核人姓名或项目用户名 |
| reviewedAt | 填 UTC ISO-8601 时间，例如 2026-12-29T10:00:00Z |

correct 表示队列当前标准学校名正确，且该行必须已有标准学校名。incorrect 用于某个已知学校被错误映射的情况，必须给出排名目录中的正确标准学校名。ambiguous 表示候选证据不足以确定唯一学校。out-of-catalog 表示审核者能够识别该学校，但它不属于中国本科软科目录，例如海外本科院校。out-of-catalog 不要求也不允许填写 correctedStandardName。每个已完成决定都必须填写审核人和审核时间。

验证命令按 reviewId 将决定对应到不可变队列，并忽略所有只读上下文列的编辑值。首次生成队列时会创建带 30 个上下文完整的空白审核行 CSV 模板。旧版决策 CSV 会迁移到新列并保留已有决定。

完成编辑后运行命令 bun run --cwd apps/server data:validate-school-reviews。报告写入 school-review-validation-report.json。verifiedCount 只统计字段完整且有效的审核决定，pendingCount 显示剩余审核数量，invalidCount 和 errors 列出需要修正的 CSV 行。
