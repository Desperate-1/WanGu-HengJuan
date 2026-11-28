// 万古恒卷 Function 入口（Task 9 / A9）。
// 平台在部署时注入 _qoder/backend.mjs 与 _qoder/storage.mjs；源码包不含 _qoder/ 与任何凭据。
// 保留 Deno.serve 与 index.ts 形态（sites-building function-backend 契约）。
import { createDatabaseClient, createSiteContext, requireUser, errorResponse, BackendError } from './_qoder/backend.mjs';
import { createStorageClient } from './_qoder/storage.mjs';
import { application } from './routes.mjs';

const handle = application({ db: createDatabaseClient(), storage: createStorageClient(), requireUser, BackendError });
Deno.serve(async request => {
  let context;
  try { context = createSiteContext(request); return await handle(context); }
  catch (error) { return errorResponse(error, context?.requestId); }
});