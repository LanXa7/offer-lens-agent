## 数据库模型约定

- `src/model` 中每个 ts-grm 实体的持久化属性都必须有 JSDoc 描述。迁移生成会将属性描述写入 PostgreSQL column comment。
- JSDoc 正文写面向维护者的字段含义，`@param`、`@returns` 等标签不会写入数据库注释。
- 数据库结构变更时，从仓库根目录运行 `bun run --cwd apps/server db:migrate:generate --name <name>` 生成迁移，审阅 SQL 后再运行 `bun run --cwd apps/server db:migrate:apply`。修订已应用的迁移需要新建迁移。
