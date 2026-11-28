// 万古恒卷 业务路由（Task 9 / A9）。依赖注入仅用于本地测试；index.ts 保留 Deno.serve。
// 访问模型：匿名 sessionId（brief 要求，无真实登录）。进度按不可猜测的 UUID sessionId 归集，
// 站点默认 private；这不是强隔离方案，不宣称生产级用户隔离。Function 拥有授权与数据访问，
// 浏览器从不直连数据库。requireUser 由入口注入但本应用不调用（全部路由匿名）。
export function application({ db, storage, requireUser, BackendError }) {
  void requireUser; // 保留注入签名以兼容技能入口/本地运行器；本应用匿名访问。
  const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
  const safeId = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);
  const fail = (code, status) => { throw new BackendError(code, status); };
  const rows = result => { if (result.error) fail(result.error.code, result.error.status); return result.data; };
  const json = v => (typeof v === 'string' ? JSON.parse(v) : (v ?? null));

  async function input(request) {
    if (!request.headers.get('content-type')?.startsWith('application/json')) fail('invalid_input', 400);
    const reader = request.body?.getReader(); if (!reader) fail('invalid_input', 400);
    let size = 0; const chunks = [];
    try {
      while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 8192) { await reader.cancel(); fail('payload_too_large', 413); } chunks.push(value); }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { fail('invalid_input', 400); }
  }

  async function readBytes(request, maxBytes) {
    const reader = request.body?.getReader(); if (!reader) fail('invalid_input', 400);
    let size = 0; const chunks = [];
    try {
      while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > maxBytes) { await reader.cancel(); fail('payload_too_large', 413); } chunks.push(value); }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    return bytes;
  }

  const toDynasty = r => ({ id: r.id, name: r.name, order: r.sort_order, period: r.period, narrative: r.narrative, unlockCondition: r.unlock_condition });
  const toArtifact = r => ({
    id: r.id, dynastyId: r.dynasty_id, name: r.name, modelUrl: r.model_url,
    ...(r.texture_url ? { textureUrl: r.texture_url } : {}),
    ...(r.cover_url ? { coverUrl: r.cover_url } : {}),
    infoCard: json(r.info_card), hasUseInteraction: r.has_use_interaction,
    ...(r.gesture_action ? { gestureAction: json(r.gesture_action) } : {}),
    license: r.license,
  });

  return async ctx => {
    const request = ctx.request;
    const url = new URL(request.url);
    // 网关保留后缀，把 app 替换为部署的物理 Function 名；Provider 可能剥掉 /functions/v1。
    const match = url.pathname.match(/^\/(?:functions\/v1\/)?(?:app|app-d[0-9a-f]{32})(\/.*)?$/);
    if (!match) fail('not_found', 404);
    const path = match[1] || '/';

    if (path === '/api/health' && request.method === 'GET') return Response.json({ ok: true });

    if (path === '/api/dynasties' && request.method === 'GET') {
      const data = rows(await db.from('dynasties').select('id,name,sort_order,period,narrative,unlock_condition').order('sort_order', { ascending: true }).limit(100));
      return Response.json((data ?? []).map(toDynasty));
    }

    if (path === '/api/artifacts' && request.method === 'GET') {
      const dynastyId = url.searchParams.get('dynastyId');
      if (!safeId(dynastyId)) fail('invalid_input', 400);
      const data = rows(await db.from('artifacts').select('id,dynasty_id,name,model_url,texture_url,cover_url,info_card,has_use_interaction,gesture_action,license').eq('dynasty_id', dynastyId).order('id', { ascending: true }).limit(100));
      return Response.json((data ?? []).map(toArtifact));
    }

    if (path === '/api/progress' && request.method === 'GET') {
      const sessionId = url.searchParams.get('sessionId');
      if (!uuid(sessionId)) fail('invalid_input', 400);
      const data = rows(await db.from('unlock_progress').select('artifact_id,viewed,use_success_count').eq('session_id', sessionId).limit(1000));
      const viewed = {}, useSuccess = {};
      for (const r of data ?? []) {
        if (r.viewed === true) viewed[r.artifact_id] = true;
        if (Number.isInteger(r.use_success_count) && r.use_success_count > 0) useSuccess[r.artifact_id] = r.use_success_count;
      }
      return Response.json({ viewed, useSuccess });
    }

    if (path === '/api/progress' && request.method === 'POST') {
      const body = await input(request);
      const sessionId = body?.sessionId;
      if (!uuid(sessionId)) fail('invalid_input', 400);
      const viewed = body?.viewed ?? {}, useSuccess = body?.useSuccess ?? {};
      if (typeof viewed !== 'object' || viewed === null || Array.isArray(viewed)) fail('invalid_input', 400);
      if (typeof useSuccess !== 'object' || useSuccess === null || Array.isArray(useSuccess)) fail('invalid_input', 400);
      const ids = new Set([...Object.keys(viewed), ...Object.keys(useSuccess)]);
      if (ids.size > 200) fail('invalid_input', 400);
      for (const id of ids) {
        if (!safeId(id)) fail('invalid_input', 400);
        if (viewed[id] !== undefined && viewed[id] !== true) fail('invalid_input', 400);
        const count = useSuccess[id];
        if (count !== undefined && (!Number.isInteger(count) || count < 0 || count > 1_000_000)) fail('invalid_input', 400);
      }
      const now = new Date().toISOString();
      for (const id of ids) {
        const artifact = rows(await db.from('artifacts').select('id,dynasty_id').eq('id', id).limit(1));
        // 种子与 DB 行漂移（新增文物未同步）时跳过未知 id，避免整批进度写入失败。
        if (!artifact?.length) continue;
        // 单调合并：viewed 取 OR、count 取 max。读改写非原子，真并发（双标签/卸载 keepalive）
        // 仍有窄窗口；前端串行链 + 最大合并已把下调风险压到最小。
        const existing = rows(await db.from('unlock_progress').select('viewed,use_success_count').eq('session_id', sessionId).eq('artifact_id', id).limit(1));
        const prev = existing?.[0];
        const values = {
          viewed: prev?.viewed === true || viewed[id] === true,
          use_success_count: Math.max(Number.isInteger(prev?.use_success_count) ? prev.use_success_count : 0, useSuccess[id] ?? 0),
        };
        // SDK 无通用 upsert：先 insertIfAbsent（复合主键冲突返回 []），冲突再 update。
        const inserted = rows(await db.from('unlock_progress').insertIfAbsent({ session_id: sessionId, artifact_id: id, dynasty_id: artifact[0].dynasty_id, ...values, unlocked_at: now }, { onConflict: 'session_id,artifact_id' }).select('artifact_id'));
        if (!inserted?.length) rows(await db.from('unlock_progress').update(values).eq('session_id', sessionId).eq('artifact_id', id).select('artifact_id'));
      }
      return Response.json({ ok: true });
    }

    if (path === '/api/events' && request.method === 'POST') {
      const body = await input(request);
      const e = body ?? {};
      if (!uuid(e.id) || !uuid(e.sessionId) || !safeId(e.artifactId)) fail('invalid_input', 400);
      if (!['gesture', 'click'].includes(e.method)) fail('invalid_input', 400);
      if (e.gestureType !== undefined && !['nod', 'ok', 'wave'].includes(e.gestureType)) fail('invalid_input', 400);
      if (typeof e.action !== 'string' || !e.action || e.action.length > 128) fail('invalid_input', 400);
      if (typeof e.success !== 'boolean') fail('invalid_input', 400);
      if (!Number.isInteger(e.latencyMs) || e.latencyMs < 0 || e.latencyMs > 600_000) fail('invalid_input', 400);
      const artifact = rows(await db.from('artifacts').select('id').eq('id', e.artifactId).limit(1));
      if (!artifact?.length) fail('invalid_input', 400);
      // 客户端时间仅在 ±24h 内可信，否则以服务端时间为准，防伪造历史时间污染分析。
      const parsedAt = typeof e.createdAt === 'string' ? Date.parse(e.createdAt) : NaN;
      const createdAt = Number.isFinite(parsedAt) && Math.abs(Date.now() - parsedAt) <= 24 * 3600 * 1000 ? new Date(parsedAt).toISOString() : new Date().toISOString();
      // 幂等：id 为主键，重试同一事件不重复插入。
      rows(await db.from('interaction_events').insertIfAbsent({
        id: e.id, artifact_id: e.artifactId, session_id: e.sessionId, method: e.method,
        gesture_type: e.gestureType ?? null, action: e.action, success: e.success,
        latency_ms: e.latencyMs, created_at: createdAt,
      }, { onConflict: 'id' }).select('id'));
      return Response.json({ ok: true });
    }

    // 文物模型公共读路由（显式应用策略：44 件展馆器物 + placeholder 只读公开，其余键不可读）。
    // 发布包配额装不下 60MB 模型，线上模型统一由本路由从 Storage 流式下发（本地 dev 仍读 public/models）。
    const eraModelIds = new Set('juer songshi taogei yazhang jue zhong xiaozun wuding ding gui yupei he bingmayong chema banliang quan changxin torma susha yuyi lianhua baici wuzhu youchun sancai yinhu liujun jing ruyao haierzhen tuhao qingming guiguzi fuchun falang wubai doucai xuanlu fengguan tianbai falangcai cuibai zisha guangcai'.split(' '));
    const assetGet = path.match(/^\/api\/assets\/models\/([a-z0-9-]+\.glb)$/);
    if (assetGet && request.method === 'GET' && (assetGet[1].startsWith('placeholder-') || eraModelIds.has(assetGet[1].slice(0, -4)))) {
      let file;
      try { file = await storage.download(`models/${assetGet[1]}`); }
      catch (error) { if (error?.code === 'storage_object_not_found') fail('not_found', 404); fail('storage_unavailable', 503); }
      return new Response(file.body, { headers: { 'content-type': 'model/gltf-binary', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' } });
    }

    // MediaPipe .task 公共读（显式白名单）：发布包配额装不下 11MB 模型，线上由 Storage 下发。
    const taskGet = path.match(/^\/api\/assets\/mediapipe\/(face|hand)_landmarker\.task$/);
    if (taskGet && request.method === 'GET') {
      let file;
      try { file = await storage.download(`mediapipe/${taskGet[1]}_landmarker.task`); }
      catch (error) { if (error?.code === 'storage_object_not_found') fail('not_found', 404); fail('storage_unavailable', 503); }
      return new Response(file.body, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' } });
    }

    // 资产上传（uploadAsset 后端）：白名单键 + 字节上限 + GLB 魔数校验，upsert 覆盖需显式应用许可。
    if (path === '/api/assets' && request.method === 'POST') {
      const key = url.searchParams.get('key');
      if (typeof key !== 'string' || !/^models\/placeholder-[a-z0-9-]+\.glb$/.test(key)) fail('invalid_input', 400);
      const bytes = await readBytes(request, 10 * 1024 * 1024);
      if (bytes.length < 4 || bytes[0] !== 0x67 || bytes[1] !== 0x6c || bytes[2] !== 0x54 || bytes[3] !== 0x46) fail('invalid_upload', 422);
      try { await storage.upload(key, bytes, { contentType: 'model/gltf-binary', upsert: true }); }
      catch { fail('storage_unavailable', 503); }
      return Response.json({ url: `/functions/v1/app/api/assets/${key}` });
    }

    fail('not_found', 404);
  };
}