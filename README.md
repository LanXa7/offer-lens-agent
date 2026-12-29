# Offer Lens Agent

留学申请结果 Agent 工具链的 Bun monorepo。系统包含私有学生档案、历史 Offer 浏览、学校解析、入学风险基线和可追溯的 Agent 工具调用。

## 项目结构

    apps/server/   Elysia API、数据管线、学校解析、模型适配和 Agent
    apps/web/      Vue、Vue Router、Tailwind CSS、daisyUI
    apps/server/modeling/  Python 离线训练与内部评分服务
    data/          不可变源数据和 data/derived/ 可再生结果
    docs/          数据、模型、Agent 和产品定义
    infra/         本地 PostgreSQL Compose 配置

## 本地准备

要求 Bun 1.4.5、uv 和 Python 3.9+。PostgreSQL 使用 infra/compose.yaml。

    bun install
    cp .env.example .env.dev
    docker compose -f infra/compose.yaml up -d

.env.dev 是 server 的 dev、start 和数据库迁移脚本读取的文件。复制 .env.example 后为本地环境设置唯一的随机 JWT_SECRET 和 Base64 编码的 32 字节 MODEL_CONFIG_ENCRYPTION_KEY。该密钥用于加密持久化的模型 provider key。不要把密钥提交到 Git。

关键环境变量如下。SMTP 和 S3 仅在启用相应集成时需要。

| Variable | Purpose |
| --- | --- |
| DATABASE_URL | PostgreSQL 连接字符串 |
| SERVER_PORT | Elysia 监听端口，默认本地 3000 |
| WEB_ORIGIN | CORS 允许的前端 origin |
| JWT_SECRET | 本地 JWT 签名密钥 |
| MODEL_CONFIG_ENCRYPTION_KEY | 加密持久化模型 provider key 的主密钥 |
| MODEL_HOST, MODEL_PORT | 本地 Python scorer 监听地址，默认 127.0.0.1:8091 |
| ADMISSION_RISK_SERVICE_URL | Elysia 访问内部 scorer 的 URL |
| LOG_LEVEL, NODE_ENV | 日志级别和运行环境 |
| SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, SMTP_FROM | 邮件服务配置 |
| REDIS_URL | Redis 配置入口 |
| S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_BUCKET | S3 兼容存储配置入口 |

## 数据库和数据准备

从仓库根目录执行迁移。迁移按序创建账户、历史申请、学生档案/申请和模型配置表。

    bun run --cwd apps/server db:migrate:status
    bun run --cwd apps/server db:migrate:apply

源数据 data/application_details.json、data/school_rank.json 和 data/软科总榜单.csv 是只读输入。以下命令只写 data/derived/。准备会生成审计、结构化 JSONL、输入/输出 hash manifest、学校映射及评审队列。

    bun run --cwd apps/server data:prepare
    bun run --cwd apps/server data:resolve-schools
    bun run --cwd apps/server data:validate-school-reviews

先检查 data/derived/school-review-queue.json 和配套指南，在 data/derived/school-review-decisions.csv 录入人工决定，再运行 review 验证命令。该 CSV 是人工维护的派生产物，源数据保持不变。当前仓库验证报告为 0/30 完成，实际人工复核仍待项目维护者完成，不能把示例或自动匹配当成人工确认。入库前需已启动 PostgreSQL 并应用迁移。

    bun run --cwd apps/server data:import

重跑准备过程会根据输入和处理版本更新 manifest。相同输入应产生字节一致产物；导入以来源 ID upsert，事务失败会整体回滚。字段口径、断言、覆盖率和工具契约见 [docs/data-pipeline.md](docs/data-pipeline.md)。

## Python admission-risk 服务

从仓库根目录用 uv 按 `uv.lock` 创建 Python 环境。Python 模型项目只使用标准库，运行时和开发依赖均为空。

    uv sync --locked
    bun run --cwd apps/server model:test

训练通过 uv 读取已准备 JSONL，写入 data/derived/admission-risk/，并输出二分类与结果类别报告。Waiting 排除在监督标签之外，原始标签仍保留。模型验证未过 gate 或输入不受支持时会拒绝评分。

    bun run --cwd apps/server model:train
    bun run --cwd apps/server model:serve

model:serve 在独立终端运行。Elysia 连接失败时 Agent 回退到历史统计。当前评估数字和适用限制见 [docs/admission-risk-model.md](docs/admission-risk-model.md)。

## 启动 server 和 web

    bun run dev:server
    bun run dev:web

Web 地址为 http://localhost:5173，Vite 将 /api 请求代理到 server http://localhost:3000。使用应用完成注册/登录、档案维护、Offer 查询和模型配置。要调用 Agent，先在设置页保存 provider 配置，再通过认证 API 或本地 CLI 提问。CLI 参数形式见 [docs/product/agent-advisor.md](docs/product/agent-advisor.md)。本地 CLI 输出按事件打印工具调用和摘要，敏感字段会脱敏。

## 检查和评测

    bun run fmt:check
    bun run lint
    bun run typecheck
    bun run build:web
    bun run test
    bun run --cwd apps/server agent:evaluate

agent:evaluate 使用确定性 fake provider 和合成数据，不需要外部 API key。当前 28 个用例覆盖统计、历史搜索、学校匹配、档案缺失、越界问题、工具失败恢复、风险回退和 trace 脱敏。结果、指标定义及限制记录在 [apps/server/evaluation/agent-evaluation-report.md](apps/server/evaluation/agent-evaluation-report.md)。实时 provider 调用需本人在本机配置 provider key，不要将真实密钥放入测试、命令历史或 trace。

## Handoff

AI 协作证据、实际交接检查轨迹、隐私边界、审阅修正和评测限制见 [AI_COLLAB.md](AI_COLLAB.md)。
