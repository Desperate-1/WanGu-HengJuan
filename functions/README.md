# functions/ — Qoder Sites Function 后端（Task 9 / A9）

部署到 Qoder Sites 的 `function_backend` Worker。平台在部署时注入 `_qoder/backend.mjs`、
`_qoder/storage.mjs` 与数据库凭据；**源码包不包含 `_qoder/`、凭据或 schema.sql**。

## 文件
- `index.ts`：入口，保留 `Deno.serve`，组装平台 SDK 与业务路由。
- `routes.mjs`：`application({db, storage, requireUser, BackendError})` 返回 `async ctx => Response`。
  依赖注入仅用于本地测试（见 `dev/`）。

## 路由（同源 `/functions/v1/app` 前缀，网关剥除后匹配）
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 匿名探活 |
| GET | `/api/dynasties` | 朝代列表（`sort_order`→`order`） |
| GET | `/api/artifacts?dynastyId=` | 按朝代取文物（snake_case→camelCase） |
| GET | `/api/progress?sessionId=` | 无记录返回 `{viewed:{},useSuccess:{}}` |
| POST | `/api/progress` | upsert 进度（insertIfAbsent→update，复合主键 session_id+artifact_id） |
| POST | `/api/events` | 交互事件落库（id 主键幂等） |
| GET | `/api/assets/models/placeholder-*.glb` | 占位模型公共读（显式应用策略，流式转发 Storage） |
| POST | `/api/assets?key=models/placeholder-*.glb` | 资产上传（白名单 + ≤10MiB + GLB 魔数，upsert） |

## 访问模型
匿名 `sessionId`（不可猜测 UUID），无真实登录；站点默认 private。进度按 sessionId 归集，
**非强隔离**，不宣称生产级用户隔离。Function 拥有授权与数据访问，浏览器不直连数据库。

## 打包
`prepare_site` 时 `functionDirectory: "functions"`、`databaseAccess: "read_write"`、
同一 projectId 的已验证 schemaRef。schema 见 `db/migrations/0001-initial.sql`（经迁移工具提交，不入此目录）。