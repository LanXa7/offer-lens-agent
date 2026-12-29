# Offer Lens Agent

留学申请结果 Agent 工具链的 Bun monorepo。当前仓库先完成可运行的 server/web 基础骨架、原始题目资料归档和产品需求文档。

## 项目结构

```text
apps/
  server/       Elysia API，数据库和 Agent 适配层的基础入口
  web/          Vue、Vue Router 文件路由、Tailwind CSS、daisyUI
packages/
data/           面试题原始数据
docs/           面试题说明和产品文档
infra/          本地 PostgreSQL Compose 配置
```

## 本地启动

```bash
bun install
cp .env.example .env
bun run dev:server
bun run dev:web
```

打开 `http://localhost:5173`。Web 开发服务器会把 `/api` 请求代理到 `http://localhost:3000`。

## 检查

```bash
bun run fmt
bun run fmt:check
bun run lint
bun run typecheck
bun run build:web
bun run test
```

`oxfmt` 负责格式化 `apps/` 和 `packages/`，`oxlint` 负责代码规范检查。提交前运行 `bun run fmt` 和 `bun run lint`。

## 产品范围

本轮 PRD 选择面试题的 A1、B1、C1 作为第一阶段垂直切片。详情见 [PRD.md](./PRD.md)。

面试题原文位于 [docs/面试题说明.md](./docs/面试题说明.md)，原始数据位于 [data](./data/)。
