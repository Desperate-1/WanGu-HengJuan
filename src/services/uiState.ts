// UI 本地持久化：只剩已阅朝代（页码不持久化，真源是 App 的会话内 state）。
// localStorage 在隐私模式/非安全源可能抛错，一律吞掉；node（单测）环境无 window 时直接回落。
import { ERA_ORDER } from '../data/eras';

const VISITED_KEY = 'wg-scroll-visited';

// 已阅朝代（ISO 首阅时间戳）：只认 ERA_ORDER 内的 id 且值为字符串，脏数据一律丢弃。
export function readVisitedEras(): Record<string, string> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(VISITED_KEY);
    if (raw === null) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [id, at] of Object.entries(parsed)) {
      if ((ERA_ORDER as string[]).includes(id) && typeof at === 'string') out[id] = at;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveVisitedEras(visited: Record<string, string>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(VISITED_KEY, JSON.stringify(visited));
  } catch {
    /* 存不下不影响玩法 */
  }
}