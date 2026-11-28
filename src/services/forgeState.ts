// 第十二卷本地持久化：只存这一卷自己的状态（choices/name/题跋/seal/sealed/createdAt），
// 与长卷进度（wg-scroll-visited）互不读写。仿 uiState.ts：localStorage 抛错一律吞掉，
// node（单测）环境无 window 时回落内存默认值，脏数据逐项校验后丢弃。
import {
  FORGE_MATERIALS, FORGE_PATTERNS, FORGE_SHAPES,
  type ForgeChoices, type MaterialId, type PatternId, type ShapeId,
} from '../data/forge';

const FORGE_KEY = 'wg-forge-v1';

export interface ForgeSealed {
  name: string;
  tiga: [string, string, string];
  seal: string;
  sealedAt: string;
}

export interface ForgeRecord {
  choices: ForgeChoices;
  // 未落印草稿（落印后清空转入 sealed；刷新不丢）
  draft: [string, string, string] | null;
  sealed: ForgeSealed | null;
  // 首次造物时间（第一次选中任一选项时写入）
  createdAt: string | null;
}

export const EMPTY_FORGE: ForgeRecord = { choices: { shape: null, material: null, pattern: null }, draft: null, sealed: null, createdAt: null };

const pickId = <T extends string>(value: unknown, ids: readonly string[]): T | null =>
  typeof value === 'string' && ids.includes(value) ? (value as T) : null;

const pickTiga = (value: unknown): [string, string, string] | null => {
  if (!Array.isArray(value) || value.length !== 3) return null;
  if (!value.every((v) => typeof v === 'string')) return null;
  return value as [string, string, string];
};

export function readForgeRecord(): ForgeRecord {
  try {
    if (typeof localStorage === 'undefined') return { ...EMPTY_FORGE, choices: { ...EMPTY_FORGE.choices } };
    const raw = localStorage.getItem(FORGE_KEY);
    if (raw === null) return { ...EMPTY_FORGE, choices: { ...EMPTY_FORGE.choices } };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return { ...EMPTY_FORGE, choices: { ...EMPTY_FORGE.choices } };
    const p = parsed as Record<string, unknown>;
    const c = (typeof p.choices === 'object' && p.choices !== null ? p.choices : {}) as Record<string, unknown>;
    const choices: ForgeChoices = {
      shape: pickId<ShapeId>(c.shape, FORGE_SHAPES.map((s) => s.id)),
      material: pickId<MaterialId>(c.material, FORGE_MATERIALS.map((m) => m.id)),
      pattern: pickId<PatternId>(c.pattern, FORGE_PATTERNS.map((x) => x.id)),
    };
    let sealed: ForgeSealed | null = null;
    if (typeof p.sealed === 'object' && p.sealed !== null) {
      const s = p.sealed as Record<string, unknown>;
      const tiga = pickTiga(s.tiga);
      if (typeof s.name === 'string' && typeof s.seal === 'string' && typeof s.sealedAt === 'string' && tiga) {
        sealed = { name: s.name, tiga, seal: s.seal, sealedAt: s.sealedAt };
      }
    }
    return {
      choices,
      draft: pickTiga(p.draft),
      sealed,
      createdAt: typeof p.createdAt === 'string' ? p.createdAt : null,
    };
  } catch {
    return { ...EMPTY_FORGE, choices: { ...EMPTY_FORGE.choices } };
  }
}

export function saveForgeRecord(rec: ForgeRecord): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(FORGE_KEY, JSON.stringify(rec));
  } catch {
    /* 存不下不影响造物 */
  }
}

// 阅卷第十二格用的只读快照：未开始／有草稿／已落印三态
export interface ForgeSnapshot {
  started: boolean;   // 选过任一选项（含已落印）
  sealed: boolean;
  choices: ForgeChoices;
  sealedInfo: ForgeSealed | null;
}

export function readForgeSnapshot(): ForgeSnapshot {
  const rec = readForgeRecord();
  const { shape, material, pattern } = rec.choices;
  return {
    started: shape !== null || material !== null || pattern !== null || rec.sealed !== null,
    sealed: rec.sealed !== null,
    choices: rec.choices,
    sealedInfo: rec.sealed,
  };
}

export function hasDraft(rec: ForgeRecord): boolean {
  return rec.sealed === null && (rec.choices.shape !== null || rec.choices.material !== null || rec.choices.pattern !== null);
}