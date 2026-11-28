# db/ — 数据库 schema 与迁移记录

- `migrations/0001-initial.sql`：四表初始 schema（dynasties / artifacts / unlock_progress / interaction_events），字段对齐 `src/types/index.ts`（§9）。
- 迁移不落本地执行：通过 Qoder Sites MCP `create_database_migration` → 审阅 → `apply_database_migration` 提交到站点数据库（`function_backend` 模型，固定私有策略，`accessPolicies: []`）。
- 列名 snake_case；`dynasties.order` → `sort_order` 列（平台受限 DDL 拒绝 `"order"` 引号保留字标识符，实测 `unsupported_ddl`）；Function（`functions/routes.mjs`）负责与前端 camelCase 类型互转。
- 种子数据（3 朝代 + 4 文物）不写入迁移 SQL（平台限制 DML），经 Owner 管理工具 `insert_database_rows` 写入，来源 `src/data/seed.ts`。
- 站点：万古恒卷（site `01a1b99b-9fd0-787e-9a8d-32c1f19a4926`，project `01a1b99b-9fce-7541-b0a1-36b321045fb4`）。