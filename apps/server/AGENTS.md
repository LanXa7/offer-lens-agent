## 数据库模型约定

- `src/model` 中每个 ts-grm 实体的持久化属性都必须有 JSDoc 描述。迁移生成会将属性描述写入 PostgreSQL column comment。
- 字段 JSDoc 使用中文并采用多行格式，由 oxfmt 格式化。正文写面向维护者的字段含义；`@param`、`@returns` 等标签不会写入数据库注释。
- 实体字符串字段默认使用 `prop.text()`。
- 实体关联声明为双向映射：持有外键的一侧使用 `prop.m2o()`，反向集合使用 `prop.o2m().mappedBy(...)` 指向同一关联。映射须与迁移中的列名、可空性和外键删除行为一致。
- Snowflake ID 使用 `prop.i64().asString()` 声明，以字符串表示 64 位 ID。已通过实体关联映射外键时，复用关联派生的 ID 属性。
- 数据库结构变更时，从仓库根目录运行 `bun run --cwd apps/server db:migrate:generate --name <name>` 生成迁移，审阅 SQL 后再运行 `bun run --cwd apps/server db:migrate:apply`。修订已应用的迁移需要新建迁移。

## 查询与 DTO

- 查询回调参数命名为 `q`，更新回调参数命名为 `u`。每个 DSL 操作单独写一条语句；查询先分别调用 `q.where(...)`、`q.orderBy(...)` 等方法，最后 `return q.select(...)`。多个同时成立的条件分别调用 `where`；OR 等复合条件用 `dsl.or(...)` 表达。更新中的 `u.set(...)` 和 `u.where(...)` 也分别调用。
- 用 `dto.view` 声明查询投影，只选择调用方需要的字段。投影关联字段时通过 `.with(...)` 使用已声明的实体关联；需要扁平字段时使用 `$flat(...).with(...)`。

## 后端模块约定

- 独立认证模块放在 `src/auth`。后续业务模块放在 `src/modules/<模块名>`。
- 认证模块和业务模块均由 `index.ts`、`service.ts`、`model.ts` 组成。
- `index.ts` 定义 Elysia 路由并导出模块实例，供 `src/app.ts` 组合。
- `service.ts` 承载业务逻辑。
- `model.ts` 定义模块的请求与响应校验模型，不定义 ts-grm 实体。
- 业务数据读写统一通过 ts-grm 的 SQL client；PostgreSQL pool 供迁移基础设施使用。
- 业务异常放在 `src/error`，按实际领域场景提供错误码和消息。`BusinessError` 通过错误处理插件以 HTTP 200 和 `{ success: false, error: ... }` 返回；`AuthError` 独立于业务异常，由错误处理插件按其 HTTP 状态返回。
- Elysia 插件放在 `src/plugins`。JWT 通过 `Authorization: Bearer <JWT>` 请求头传递。需要当前账号上下文的模块按需挂载 `userContext()`；它通过 `derive` 提供已验证 JWT 对应的账号 ID，未登录时为 `null`。
- 所有 ts-grm 实体统一放在 `src/model`，并遵循本文件已有的模型与迁移约定。
