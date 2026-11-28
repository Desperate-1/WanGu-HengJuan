import { create } from 'zustand';
import { getProgress, saveProgress, requestBackend } from '../services/api';

const SESSION_KEY = 'wg-session-id';
function fallbackSessionId(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
// 隐私模式/非安全源（局域网 http 等）下 localStorage 与 randomUUID 可能抛错：内存 UUID 兜底，
// 本页可玩（刷新后重置），避免模块导入即白屏。服务端要求合法 UUID，故兜底也按 v4 格式生成。
function getSessionId(): string {
  try {
    let id = localStorage.getItem(SESSION_KEY);
    if (!id) { id = crypto.randomUUID(); localStorage.setItem(SESSION_KEY, id); }
    return id;
  } catch {
    return fallbackSessionId();
  }
}
function initSessionId(): string {
  try { return typeof localStorage === 'undefined' ? 'node' : getSessionId(); }
  catch { return getSessionId(); }
}

interface ProgressState {
  sessionId: string;
  viewed: Record<string, true>;
  useSuccess: Record<string, number>;
  currentDynastyId: string | null;
  currentArtifactId: string | null;
  hydrated: boolean;
  hydrate: (sessionId: string) => Promise<void>;
  markViewed: (id: string) => void;
  recordUseSuccess: (id: string) => void;
  selectDynasty: (id: string) => void;
  selectArtifact: (id: string) => void;
}

export const useProgressStore = create<ProgressState>((set) => ({
  sessionId: initSessionId(),
  viewed: {},
  useSuccess: {},
  currentDynastyId: null,
  currentArtifactId: null,
  hydrated: false,
  // 重进续玩：从 Sites Database 拉取进度并合并（viewed 取并集，useSuccess 取逐文物最大值，
  // 避免丢失 hydrate 完成前的本地增量）。失败只 warn，保留本地状态，不阻塞玩法。
  hydrate: async (sessionId) => {
    try {
      const remote = await getProgress(sessionId);
      set(s => {
        const useSuccess: Record<string, number> = { ...s.useSuccess };
        for (const [id, count] of Object.entries(remote.useSuccess)) useSuccess[id] = Math.max(useSuccess[id] ?? 0, count);
        return { viewed: { ...s.viewed, ...remote.viewed }, useSuccess, hydrated: true };
      });
    } catch (error) {
      console.warn('[progress] hydrate 失败，保留本地进度：', error);
      set({ hydrated: true });
    }
    // 水合门控期间积压的本地增量在 hydrate 落定后补发（此时状态已是合并后的完整进度）。
    if (dirty) scheduleSave();
  },
  markViewed: (id) => { set(s => ({ viewed: { ...s.viewed, [id]: true } })); scheduleSave(); },
  recordUseSuccess: (id) => { set(s => ({ useSuccess: { ...s.useSuccess, [id]: (s.useSuccess[id] ?? 0) + 1 } })); scheduleSave(); },
  selectDynasty: (id) => set({ currentDynastyId: id, currentArtifactId: null }),
  selectArtifact: (id) => set({ currentArtifactId: id }),
}));

// 500ms 防抖 + 串行 promise 链：同 session 单写者，避免并发 upsert。失败只 warn，不影响玩法。
const DEBOUNCE_MS = 500;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let saveChain: Promise<void> = Promise.resolve();
let dirty = false;

function scheduleSave(): void {
  dirty = true;
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveTimer = null; flushSave(); }, DEBOUNCE_MS);
}

function flushSave(): void {
  const { sessionId, viewed, useSuccess, hydrated } = useProgressStore.getState();
  // 水合前快照可能缺远端已有进度，绝对 upsert 会下调服务端；门控保留 dirty，hydrate 落定后补发。
  if (!hydrated) return;
  saveChain = saveChain
    .then(() => saveProgress(sessionId, viewed, useSuccess))
    .then(() => { if (saveTimer === null) dirty = false; })
    .catch(error => { console.warn('[progress] saveProgress 失败（不阻塞玩法）：', error); });
}

// 页面隐藏/卸载时用 keepalive 请求兜底未落盘的防抖进度（接口不变，仍走 /api/progress）。
// 不受水合门控：服务端单调合并保证水合前的兜底写也不会下调进度，卸载前不丢增量。
function keepaliveFlush(): void {
  if (!dirty) return;
  dirty = false;
  if (saveTimer !== null) { clearTimeout(saveTimer); saveTimer = null; }
  const { sessionId, viewed, useSuccess } = useProgressStore.getState();
  void requestBackend('/api/progress', {
    method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId, viewed, useSuccess }),
  }).catch(() => { /* 卸载兜底失败静默 */ });
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', keepaliveFlush);
  window.addEventListener('beforeunload', keepaliveFlush);
}