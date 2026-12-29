本文件适用于整个仓库。修改 `apps/web` 或 `apps/server` 时，同时遵循对应包的 `AGENTS.md`。

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues for `LanXa7/offer-lens-agent`. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the canonical labels `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Use the single-context domain documentation layout. See `docs/agents/domain.md`.

## 全局设计与实现原则

在设计、实现、重构和评审时遵循以下原则：

- **KISS（Keep It Simple, Stupid）**：优先采用能清楚满足当前需求的最简单设计。避免不必要的抽象、层级、配置和间接调用，让代码易读、易验证、易修改。
- **SOLID**：用单一职责、开放封闭、里氏替换、接口隔离和依赖倒置检查面向对象设计。仅在这些原则能改善当前代码的内聚性、扩展性或可替换性时引入相应结构，不为套用原则而拆分类型或增加接口。
- **YAGNI（You Aren't Gonna Need It）**：实现已确认的需求，不预先构建尚无实际需求支撑的功能、通用框架或扩展点。出现具体需求时，再基于真实用例演进设计。
