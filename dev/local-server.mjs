// 本地后端运行器（Task 9 / A9）。把无凭据内存 db/storage 注入真实 application() 路由，
// 在 127.0.0.1:8000 提供 /functions/v1/app/*；Vite（npm run dev，5173）经代理转发到此。
// 用法：node dev/local-server.mjs  （另开终端 npm run dev）。数据随进程重启清空，不连接云端。
import { createServer } from 'node:http';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { application } from '../functions/routes.mjs';
import { createLocalRuntime, LocalError } from './fixtures.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const runtime = await createLocalRuntime({ modelDir: resolve(root, 'public/models') });
const handle = application(runtime);
const port = Number(process.env.PORT || 8000);

const server = createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url, `http://${incoming.headers.host}`);
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw new LocalError('invalid_host', 403);
    // 仅本地运行器的验证观测口（不进 functions/、不随站点部署）：dump 内存四表供 Step 6 行数核对。
    if (url.pathname === '/__inspect' && incoming.method === 'GET') {
      outgoing.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      outgoing.end(JSON.stringify({ tables: runtime.tables }));
      return;
    }
    // Vite 字符串简写代理默认 changeOrigin:true 会改写 Host，严格 origin 全等会误拒本地开发 POST；
    // 本运行器仅绑定 127.0.0.1，故只要求 Origin 主机名也是本机（拒绝外部站点跨源写入）。
    if (!['GET', 'HEAD'].includes(incoming.method) && incoming.headers.origin) {
      let originHost; try { originHost = new URL(incoming.headers.origin).hostname; } catch { throw new LocalError('invalid_origin', 403); }
      if (!['127.0.0.1', 'localhost'].includes(originHost)) throw new LocalError('invalid_origin', 403);
    }
    let size = 0; const chunks = [];
    for await (const chunk of incoming) { size += chunk.length; if (size > 11 * 1024 * 1024) throw new LocalError('payload_too_large', 413); chunks.push(chunk); }
    const request = new Request(url, { method: incoming.method, headers: incoming.headers, ...(['GET', 'HEAD'].includes(incoming.method) ? {} : { body: Buffer.concat(chunks) }) });
    const response = await handle({ request, user: null });
    outgoing.writeHead(response.status, { ...Object.fromEntries(response.headers), 'cache-control': 'no-store' });
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    outgoing.writeHead(error instanceof LocalError ? error.status : 500, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    outgoing.end(JSON.stringify({ error: error instanceof LocalError ? error.code : 'local_failure' }));
  }
});

await new Promise((resolveListen, rejectListen) => { server.once('error', rejectListen); server.listen(port, '127.0.0.1', resolveListen); });
console.log(`[local-backend] http://127.0.0.1:${server.address().port}/functions/v1/app/api/health`);
console.log('[local-backend] 内存 fixtures，重启清空；前端请另跑 npm run dev（Vite 代理 /functions/v1/app → 8000）。');

const stop = () => { server.close(() => process.exit(0)); };
process.once('SIGINT', stop);
process.once('SIGTERM', stop);