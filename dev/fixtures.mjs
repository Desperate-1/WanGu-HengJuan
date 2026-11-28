// 本地开发 fixtures（Task 9 / A9）。仅注入无凭据的内存 db/storage 到真实 application() 路由。
// 本目录在 dist/ 与 functions/ 之外，不随站点上传。数据为 src/data/seed.ts + 云端种子的本地镜像。
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export class LocalError extends Error { constructor(code, status) { super(code); this.code = code; this.status = status; } }

// 与云端 insert_database_rows 一致的种子（model_url 为 Storage 公共读路由）。
export const seedDynasties = [
  { id: 'd1', name: '夏商周', sort_order: 1, period: '约前2070–前256', narrative: '青铜时代：礼与乐铸成秩序。（占位引言，待 B 撰写）', unlock_condition: '浏览全部文物并成功触发一次标杆用途' },
  { id: 'd2', name: '秦汉', sort_order: 2, period: '前221–220', narrative: '大一统气象：事死如事生。（占位引言，待 B 撰写）', unlock_condition: '浏览全部文物' },
  { id: 'd3', name: '唐宋', sort_order: 3, period: '618–1279', narrative: '盛世釉色：生活与审美的高峰。（占位引言，待 B 撰写）', unlock_condition: '浏览全部文物' },
];
export const seedArtifacts = [
  { id: 'a1', dynasty_id: 'd1', name: '青铜爵（占位模型）', model_url: '/functions/v1/app/api/assets/models/placeholder-jue.glb', texture_url: null, cover_url: null, info_card: { dynasty: '商周', usage: '温酒/饮酒礼器', craft: '块范法铸造', story: '爵是商周礼制中的酒器，三足可加热。（占位知识卡，待 B 按模板撰写）' }, has_use_interaction: true, gesture_action: { gesture: 'wave', animation: 'warm-wine', feedbackText: '酒香渐暖——商人以爵温酒祭神，礼由此成。（占位，待 B 终审）' }, license: 'placeholder：待 B sourcing 并留凭证' },
  { id: 'a2', dynasty_id: 'd1', name: '编钟（占位模型）', model_url: '/functions/v1/app/api/assets/models/placeholder-bianzhong.glb', texture_url: null, cover_url: null, info_card: { dynasty: '战国', usage: '打击乐器', craft: '范铸+调音', story: '曾侯乙编钟一钟双音。（占位知识卡，待 B 撰写）' }, has_use_interaction: true, gesture_action: { gesture: 'wave', animation: 'bell-ring', feedbackText: '钟声悠扬——金石以和，礼乐相成。（占位，待 B 终审）' }, license: 'placeholder：待 B sourcing 并留凭证' },
  { id: 'a3', dynasty_id: 'd2', name: '兵马俑（占位模型）', model_url: '/functions/v1/app/api/assets/models/placeholder-bingmayong.glb', texture_url: null, cover_url: null, info_card: { dynasty: '秦', usage: '帝陵陪葬军阵', craft: '陶塑+彩绘', story: '千人千面的地下军团。（占位知识卡，待 B 撰写）' }, has_use_interaction: false, gesture_action: null, license: 'placeholder：待 B sourcing 并留凭证' },
  { id: 'a4', dynasty_id: 'd3', name: '唐三彩（占位模型）', model_url: '/functions/v1/app/api/assets/models/placeholder-tangsancai.glb', texture_url: null, cover_url: null, info_card: { dynasty: '唐', usage: '随葬明器', craft: '低温铅釉陶', story: '黄绿褐三彩流动交融。（占位知识卡，待 B 撰写）' }, has_use_interaction: false, gesture_action: null, license: 'placeholder：待 B sourcing 并留凭证' },
];
const modelFiles = ['placeholder-jue.glb', 'placeholder-bianzhong.glb', 'placeholder-bingmayong.glb', 'placeholder-tangsancai.glb'];

export async function createLocalRuntime({ modelDir }) {
  const tables = {
    dynasties: seedDynasties.map(r => ({ ...r })),
    artifacts: seedArtifacts.map(r => ({ ...r })),
    unlock_progress: [],
    interaction_events: [],
  };
  const objects = new Map();
  for (const file of modelFiles) {
    const bytes = new Uint8Array(await readFile(resolve(modelDir, file)));
    objects.set(`models/${file}`, { bytes, type: 'model/gltf-binary' });
  }

  const db = { from(table) {
    if (!(table in tables)) throw new LocalError('invalid_table', 400);
    const filters = [], order = []; let mode = 'read', values, conflict, columns, count = 1000;
    const query = {
      select(value) { columns = value; return query; },
      eq(key, value) { filters.push([key, value]); return query; },
      order(key, options = {}) { order.push([key, options.ascending !== false]); return query; },
      limit(value) { count = value; return query; },
      insert(value) { mode = 'insert'; values = value; return query; },
      insertIfAbsent(value, options) { mode = 'insert'; values = value; conflict = options.onConflict.split(','); return query; },
      update(value) { mode = 'update'; values = value; return query; },
      then(fulfilled, rejected) {
        return Promise.resolve().then(() => {
          let result;
          if (mode === 'insert') {
            if (conflict && tables[table].some(row => conflict.every(key => row[key] === values[key]))) result = [];
            else { const row = { ...values }; tables[table].push(row); result = [row]; }
          } else {
            result = tables[table].filter(row => filters.every(([key, value]) => row[key] === value));
            if (mode === 'update') result.forEach(row => Object.assign(row, values));
          }
          for (const [key, asc] of [...order].reverse()) result = [...result].sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (asc ? 1 : -1));
          result = result.slice(0, count).map(row => columns ? Object.fromEntries(columns.split(',').map(key => [key, row[key]])) : { ...row });
          return { data: result, error: null };
        }).then(fulfilled, rejected);
      },
    };
    return query;
  } };

  const storage = {
    async download(path) {
      const object = objects.get(path);
      if (!object) throw new LocalError('storage_object_not_found', 404);
      return new Response(object.bytes, { headers: { 'content-type': object.type, 'content-length': String(object.bytes.length) } });
    },
    async upload(path, bytes, options = {}) {
      const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(await new Response(bytes).arrayBuffer());
      objects.set(path, { bytes: data, type: options.contentType ?? 'application/octet-stream' });
      return { ok: true, path };
    },
    async createSignedUrl(path, seconds) { return { signedUrl: `/storage/v1/object/sign/local/${path}?expires=${seconds}` }; },
  };

  return {
    db, storage, tables, objects,
    BackendError: LocalError,
    requireUser() { return { id: 'local-anonymous' }; },
  };
}