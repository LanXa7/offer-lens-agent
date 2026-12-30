# Offer Lens Agent · AI 协作记录

我在 Codex 中完成了从题目拆解、工程搭建到本地验收的协作。本文依据本机保存的项目对话、仓库实现和执行结果整理，保留关键提示词原文、用户提出的修正，以及一次可复现的 Agent 工具调用。仓库中的题目与初始会话附带的原始文件逐字节一致。[面试题说明](docs/面试题说明.md)

题目提交时要求数据与后端、Agent、前端三个方向各选一题，并提供 `AI_COLLAB.md`。开发时我明确要求多做几项练手，因此实际实现覆盖 A1–A3、B1–B2 和 C1–C2 的主要功能。文中分别交代已实现、已运行验证和仍需确认的部分。

## 任务怎么拆，谁负责判断

| 工作 | 交给 Codex 的部分 | 我保留的决定和复核 |
| --- | --- | --- |
| 需求与工程 | 读题、起草 PRD、初始化 Bun monorepo、拆分工作包、检查集成 | 指定前后端技术栈，决定复用现有系统并扩展练习范围。目录、包和抽象都需要有当前用途。 |
| 数据与学校匹配 | 批量审计、写清洗和导入脚本、生成候选、复核队列和校验报告 | 依据字段口径决定哪些数据可公开、哪些映射需要更多证据。CSV 校验能检查字段和决定是否合法，具体院校归属还涉及缩写、校区和目录范围。 |
| 录取基线 | 写标签转换、时间切分、训练、指标和评分入口 | 检查标签合并和预测时点，决定哪些结果能对外解释。训练集和留出集上的指标由程序计算。 |
| Advisor 与评测 | 实现工具契约、CLI、Web 对话、自动评测和故障用例 | 检查数据来源、账号范围和失败回退。需要借助真实模型试跑来评价真实回答；固定评测验证的是工具和接口行为。 |
| Offer 页与验收 | 接入搜索、分页、缺失状态和路由，构建和运行测试 | 在界面里核对分页、返回路径、登录和模型配置，发现问题后给出具体更改要求。 |

## 开发对话整理

1. **初始化。** 我先把面试题原件交给 Codex，要求搭 Bun monorepo、出 PRD。前端用 Vue、Tailwind CSS、daisyUI、Eden 和 TanStack Query，后端用 Elysia、ts-grm、PostgreSQL 和 pi Agent SDK。随后几段会话分别处理 Matt Pocock skills、oxfmt/oxlint、contracts 包的必要性、ts-grm 迁移与日志，以及根目录和前后端各自的 `AGENTS.md`。认证单独推进，落地邮箱验证码和账户模型。
2. **从题目到实现。** 我决定复用现有系统练习全部方向。Codex 先用文档核实需求，再把数据管线、学生档案、模型配置、学校匹配、Python 模型、Offer 卡片、Advisor、评测和对话界面拆成工作包。子代理提供实现和规格核对，合并时检查迁移编号、接口类型、生成物和回归用例。数据管线产出审计、字段字典、校验断言和导入清单。模型保留原始标签，排除 `Waiting` 和可能泄漏结果的字段，按入学年份做留出验证。Advisor 接入历史统计、案例搜索、学校解析、账号档案和评分，UI 提供错误、重试与中断状态。
3. **集成后审代码和数据。** 我回头检查了申请 DTO、`getSql` 动态导入、全局工程约定、学校复核的 `0/30` 状态、分页组件和分页服务。接口改用调用方需要的 DTO 投影。Offer 搜索收敛到 `POST /offers`，表单筛选和页码放在请求体，后端调用 `page`。学校映射继续保留低置信度和目录外结果，复核决定仍能追溯到队列。Python 训练、单测和评分服务后来用 `uv.lock` 和 `uv run` 统一入口。
4. **实际跑前后端。** 本地验收会话暴露了筛选区布局、API 地址和验证码请求问题。Codex 检查容器与浏览器请求，修正前端基于当前 origin 的 API 地址。后续会话集中账户鉴权、调整登录页配图和处理 GitHub issue。我反馈模型配置保存提示和可用模型下拉，当前实现加入模型发现接口。随后检查了 Offer、设置和 Advisor 的返回链接，以及历史卡片里的 `unmatched` 提示。Advisor 演示和排查会话也纳入回看，自动评测结果与交互验收分别记录。
5. **检查提交证据。** 我问题目是否完整完成。Codex 复跑了测试、构建、评测和学校校验，处理了格式、mock 类型及 uv 缓存权限。之后我明确要求用全部项目对话整理中文交接，并要求回到题目原文逐项检查。这里把会话中的修改要求和落地证据串起来，重点核对当时的完成声明是否超出了工具结果。

以上过程依据 2026 年 12 月 29 日至 30 日的项目会话整理，涵盖 25 段用户会话和 26 段子代理记录涉及的开发、集成、验收及交接。自动审批回执用于核对工具能否执行。业务结论以数据、代码和报告为依据。[README](README.md) · [数据管线](docs/data-pipeline.md) · [录取基线](docs/admission-risk-model.md) · [Offer 卡片](docs/product/offer-cards.md) · [Advisor](docs/product/agent-advisor.md)

## 关键提示词与输出审查

以下引文保留项目对话里的用户原话，长消息只引用与决策直接相关的一段。

### 1. 先搭骨架，再审需求

> 先完成这个基础搭建 以及按照面试题说明理清一下需求生成一个 prd 我先看看

我把工程骨架和 PRD 放在第一步，方便先确认依赖和业务边界。Codex 搭起了前后端，给出了需求分解。随后我继续确认 contracts 包的用途，并要求把数据库、日志和包级规则接入当前项目。技术栈探索最终落在可运行的 Bun workspace 和包级约束上。

### 2. 复用项目，扩展练习范围

> 我不单单是想完成这个试题 也想多练练手 所以我选择完成全部 不需要管时间 Q1 可以的 复用现在的系统

我希望做出从原始数据到 UI 的连贯流程。Codex 分开推进数据、模型、Agent 和页面，又拆出跨模块共同依赖的学生档案和模型配置。后续通过合并检查解决迁移顺序和投影接口之间的依赖，并补上聊天界面和评测的工作包。

### 3. 收紧 DTO 输出

> 代码中很多 ts-grm 的查询写的很冗余 如果抓取的字段比较多的情况下可以使用 `$allScalars.exclude(...)` 得写法 以及应该使用 dto.view 的

我检查了 AI 写出的 SQL DSL，发现重复字段清单和手写响应类型给维护增加了负担。随后我又要求检查其余 DTO，以及能由投影推导的类型。当前学生档案用 `dto.view` 定义投影，Offer 卡片查询从 DTO 推导行类型，公开投影仍显式排除敏感字段。

### 4. 把复核进度和复核来源分开核验

> 学校复核表仍是 0/30 不是说让你审核吗 为什么还是 0/30

用户从报告发现复核流程还没给出预期结果。Codex 为抽样队列填写了决定并复跑校验。CSV 现有 30 条有效决定，但审核人全部标为 `Codex (AI-assisted)`。这能证明决定已录入且通过校验，独立人工逐条确认仍缺证据。交接时保留审核人的真实来源，避免把 `Verified 30/30` 解释为已完成独立人工复核。

### 5. 按分页契约改服务

> 这个服务的写法很有问题 明明是分页为什么是 list

> 全部分页都改为了 post 了吗

我在评审服务时追问返回行的查询次数，并要求把分页参数放到请求体。Codex 检查了路由、服务命名和页面查询。Offer 列表现在由 `POST /offers` 接收搜索结构并调用 `OfferCardsBusinessService.page`，详情保持独立入口。核验落在具体路由和调用上，不能由服务改名推断整条链路已经更新。

### 6. 模型下拉以服务商返回为输入

> 其实下拉选项可以通过这个接口获取模型

配置界面的选项需要结合用户所用凭据能访问的模型。Codex 实现了 `POST /model-config/models`，请求 DeepSeek 模型列表并按系统支持范围过滤。测试覆盖列表过滤和凭据被拒绝的结果，发现模型的请求和保存配置各有入口。

### 7. 修正“返回首页”的语义

> 我发现有多个页面有返回首页按钮 直接返回到登录页面了 有问题 应该回到学生资料页面

我在页面验收时发现已登录用户从三个页面回到了登录入口。Codex 将对应链接改到 `/dashboard`，并用路由渲染测试核对 Offers、Advisor 和 Settings 的目标路径。这个问题需要对照登录后的操作路径才能发现，类型检查本身只能验证路由参数是否有效。

## 我如何发现并修正 AI 的输出

| 发现 | 修正与证据 |
| --- | --- |
| **分页实现语义和行为不清楚。** 我读到 `list` 服务与分页查询并存，追问为何需要重复读行，并要求搜索条件走请求体。 | 重新检查 ts-grm 分页返回和调用链，将 Offer 搜索改为调用 `page` 的 POST 路由。可对照 [路由](apps/server/src/modules/offer-cards/index.ts)、[查询服务](apps/server/src/modules/offer-cards/service.ts) 和 [接口测试](apps/server/tests/offer-cards.test.ts)。 |
| **AI 写出的 DTO 有重复类型和字段选择。** 我指出 ts-grm 已能从视图推导行结构，并要求把同一问题在其余 DTO 上扫一遍。 | 学生档案与 Offer 卡片继续使用视图，保留用到的字段及关联。集成后跑类型检查，确认前后端都能使用原入口。[学生档案服务](apps/server/src/modules/student-profile/service.ts) · [Offer 卡片服务](apps/server/src/modules/offer-cards/service.ts) |
| **可运行的导航仍回错页面。** 我从浏览器实际点击，明确回到学生档案的预期。 | 更新三个已登录页面的链接，并逐页断言 `/dashboard`。[导航回归测试](apps/web/src/profile-navigation.test.ts) |
| **Codex 曾直接把 `30/30` 写成已完成的人工复核。** 数字来自校验器，随后复查 CSV 发现审核人是 Codex。 | 保留 30 条有效决定和原始标记。A2 要求至少人工复核 30 条，目前记录无法确认人工逐条复核。部分简称和校区名即使能从候选中推断，也应保留证据和不确定性。[决定 CSV](data/derived/school-review-decisions.csv) · [校验报告](data/derived/school-review-validation-report.json) |

录取建模还有两项业务取舍。`Waiting` 表示结果未决，训练时将其排除，`Reject` 才进入二分类负类。`Offer` 和 `AD` 系列合并成“任意录取”是工作假设，原标签继续保留，结果类别模型单独比较。语料仅覆盖美国申请，并带有自报和时间分布偏差，评分仅作历史参考。自由文本 `additional_background_info` 可能含个人信息和结果线索，公开 JSONL、Offer 投影、训练特征和外部模型上下文均排除该字段。[数据口径](docs/data-pipeline.md) · [模型报告](docs/admission-risk-model.md)

## 完整脱敏 tool trace

这是 `agent:evaluate` 的 **`tool-recovery-1`** 单次交互。问题原文为 `Retry historical statistics for Example University after a temporary failure 1.`。测试使用合成数据与固定响应的模拟供应商，故意使首次读取历史记录失败。

| 顺序 | 事件 | 工具参数与返回 | 目的与后续动作 |
| --- | --- | --- | --- |
| 1 | `tool-start` | `historical_statistics`，`{"school":"Example University"}` | 查询该学校的历史样本。 |
| 2 | `tool-failure` | `Tool failed. Retry or continue with available evidence.` | 首次读取故障已注入。此时没有可引用的查询结果。 |
| 3 | `tool-start` | `historical_statistics`，`{"school":"Example University"}` | 模拟供应商按原参数重新调用。 |
| 4 | `tool-result` | `available, 12 records`。来源 `HistoricalApplicationRecord shared corpus`。 | 重试返回样本，评测检查答案的样本数短语和来源名。 |

该用例的预设回答为 “The historical corpus has 12 cases from 2019–2023. Source: HistoricalApplicationRecord shared corpus. Case 5.” 年份来自合成夹具，保留的工具事件摘要只显示记录数。首次失败和第二次调用均在轨迹中，其他评测用例保存在报告里。[评测代码](apps/server/src/modules/advisor/evaluation.ts) · [生成的完整评测报告](apps/server/evaluation/agent-evaluation-report.md)

整套确定性评测运行 28 条用例。工具选择、答案短语、来源名一致性和 4 次故障重试均达到本套断言，显式保证或声称 100% 录取的表达检出率为 0%。答案正确性只检查规定短语，来源一致性只检查语料库名称。更换真实供应商后，工具选择、措辞和恢复行为仍需独立验证。[指标定义](apps/server/evaluation/agent-evaluation-report.md)

## Harness 边界、验证与恢复

- **上下文。** 历史任务跨多个会话和工作区。中断后先看 Git diff、题目、工作包验收项和最近一次命令结果，再补读相关代码。上下文截断时，提交、生成报告和可复跑入口能恢复状态。模型生成的上下文摘要只能用于定位，关键结论回查原记录。
- **工具与确定性。** Codex 负责读写和编排，字段分布、哈希、模型指标由脚本计算。确认工具是否执行时回查实际命令、退出码和输出文件，并用第二条证据交叉核对。此次用 `shasum -a 256` 核对三份原始文件，结果与 manifest 逐项一致。评测单测连续执行两次并比较完整对象，逻辑回归固定输入、时间断点、迭代和正则化参数，训练不依赖随机种子。
- **模型和成本。** Bun 依赖由 `bun.lock` 固定，Python 环境由 `uv.lock` 固定，评分版本与输入哈希写入 `report.json`。Codex 和项目 Advisor 的模型版本、温度与生成随机性都会改变回答。迭代接口时用固定响应复现工具分支，真实模型验收另记模型标识、运行参数和脱敏 trace。Advisor 用只读工具查询受限数据，案例搜索只取少量结果，并有请求超时。
- **隐私。** 提交材料保留必要原话及脱敏事件。申请者自由文本、账号信息和凭据留在各自的访问边界内。日志、评测与交接使用合成示例。
- **失败恢复。** 首轮 Python 单测因默认 uv 缓存目录不可写退出，换到可写临时缓存后 5 项通过。类型或 lint 故障定位到具体文件后再修再跑。导入失败时事务回滚，按来源 ID 重试。评分服务不可用时 Advisor 返回历史统计回退。工具结果为空或学校身份仍歧义时，回答说明证据缺口。

## 复现与本地验收

以下命令从仓库根目录执行。数据生成与模型训练写入 `data/derived/`，评测命令写入评测报告。

```sh
bun install --frozen-lockfile
uv sync --locked
bun run --cwd apps/server data:prepare
bun run --cwd apps/server data:resolve-schools
bun run --cwd apps/server data:validate-school-reviews
bun run --cwd apps/server model:train
bun run --cwd apps/server model:test
bun run --cwd apps/server agent:evaluate
bun run fmt:check
bun run lint
bun run typecheck
bun run build:web
bun run test
shasum -a 256 data/application_details.json data/school_rank.json 'data/软科总榜单.csv'
```

| 复核项 | 观察结果 |
| --- | --- |
| 数据 | Manifest 记录 9,191 条，审计覆盖 20 个字段。三份源文件哈希与 manifest 一致。复核决定校验为 30/30，待处理 0，非法 0。审核人来源见上文。 |
| Python | 5 项模型单测通过。时间留出集基线 ROC-AUC 约 0.625，PR-AUC 约 0.775，Brier score 约 0.210。完整混淆矩阵和校准分箱由训练生成。 |
| 应用 | Server 71 项、Web 8 项测试通过。格式、Lint、TypeScript 和前端构建通过。 |
| Agent | 28 条确定性评测通过。真实模型演示需本地模型配置和可用数据库，本次交接的可复现记录以自动评测为依据。 |

[数据清单](data/derived/manifest.json) · [审计产物](data/derived/audit-report.json) · [Python 生成报告](data/derived/admission-risk/report.json) · [本地启动与验证](README.md)

## 如果再做一次

我会给每个工作包附一条可执行验收和一条失败路径，先固定字段口径、公开投影与 target，再并行做 UI 和工具。提示词会明确输入文件、可读取的字段、预期输出以及必须跑的命令，并要求保留用户纠正前后的结果。学校匹配会尽早让人工逐条确认分层样本并记录理由。Agent 评测会添加伪造年份、数量或学校名的反例，用真实工具输出逐项检查回答，并为真实模型保留一轮脱敏试跑。
