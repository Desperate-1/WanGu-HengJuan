import { describe, it, expect } from 'vitest';
import { application } from '../../functions/routes.mjs';

const SID = '7a5e8d02-d89e-4b05-8ecb-44b56de4591e';
type Row = Record<string, any>;

// 与 dev/fixtures.mjs 同语义的最小内存 db（insertIfAbsent 冲突返回 []）。
function makeDb(tables: Record<string, Row[]>) {
  return {
    from(table: string) {
      const filters: [string, any][] = [];
      let mode = 'read', values: Row = {}, conflict: string[] = [], columns = '', count = 1000;
      const query: any = {
        select(c: string) { columns = c; return query; },
        eq(k: string, v: any) { filters.push([k, v]); return query; },
        limit(n: number) { count = n; return query; },
        insertIfAbsent(v: Row, o: { onConflict: string }) { mode = 'insert'; values = v; conflict = o.onConflict.split(','); return query; },
        update(v: Row) { mode = 'update'; values = v; return query; },
        then(res: any, rej: any) {
          return Promise.resolve().then(() => {
            let result: Row[];
            if (mode === 'insert') {
              result = tables[table].some(r => conflict.every(k => r[k] === values[k])) ? [] : [{ ...values }];
              if (result.length) tables[table].push(result[0]);
            } else {
              result = tables[table].filter(r => filters.every(([k, v]) => r[k] === v));
              if (mode === 'update') result.forEach(r => Object.assign(r, values));
            }
            const data = result.slice(0, count).map(r => Object.fromEntries(columns.split(',').map(k => [k, r[k]])));
            return { data, error: null };
          }).then(res, rej);
        },
      };
      return query;
    },
  };
}

class BackendError extends Error {
  code: string; status: number;
  constructor(code: string, status: number) { super(code); this.code = code; this.status = status; }
}

function makeApp() {
  const tables: Record<string, Row[]> = { artifacts: [{ id: 'a1', dynasty_id: 'd1' }], unlock_progress: [], interaction_events: [] };
  const handle = application({ db: makeDb(tables), storage: {}, requireUser: () => ({}), BackendError });
  const post = (viewed: Row, useSuccess: Row) => handle({
    request: new Request('http://local/functions/v1/app/api/progress', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: SID, viewed, useSuccess }),
    }),
  });
  const get = async () => {
    const res = await handle({ request: new Request(`http://local/functions/v1/app/api/progress?sessionId=${SID}`) });
    return res!.json();
  };
  const postEvent = (body: Row) => handle({
    request: new Request('http://local/functions/v1/app/api/events', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }),
  });
  return { tables, post, get, postEvent };
}

describe('POST /api/progress 单调合并（修复轮 1 回归）', () => {
  it('低计数快照不下调服务端计数', async () => {
    const { post, get } = makeApp();
    await post({ a1: true }, { a1: 3 });
    await post({}, { a1: 1 });
    expect(await get()).toEqual({ viewed: { a1: true }, useSuccess: { a1: 3 } });
  });
  it('仅含 useSuccess 的快照不清除已 viewed 标记', async () => {
    const { post, get } = makeApp();
    await post({ a1: true }, {});
    await post({}, { a1: 1 });
    expect(await get()).toEqual({ viewed: { a1: true }, useSuccess: { a1: 1 } });
  });
  it('未知文物的进度 id 跳过，不阻断已知 id 落库', async () => {
    const { post, get } = makeApp();
    await post({ a1: true }, { zz9: 1 });
    expect(await get()).toEqual({ viewed: { a1: true }, useSuccess: {} });
  });
});

describe('POST /api/events 输入校验（最终修复批）', () => {
  const evt = (overrides: Row = {}) => ({
    id: crypto.randomUUID(), sessionId: SID, artifactId: 'a1', method: 'click',
    action: 'warm-wine', success: true, latencyMs: 5, ...overrides,
  });
  it('未知文物被拒绝', async () => {
    const { postEvent } = makeApp();
    await expect(postEvent(evt({ artifactId: 'zz9' }))).rejects.toMatchObject({ code: 'invalid_input', status: 400 });
  });
  it('时间超出 ±24h 时以服务端时间为准', async () => {
    const { postEvent, tables } = makeApp();
    const res = await postEvent(evt({ createdAt: '2000-01-01T00:00:00Z' }));
    expect(res!.status).toBe(200);
    expect(new Date(tables.interaction_events[0].created_at).getFullYear()).toBeGreaterThanOrEqual(2026);
  });
});