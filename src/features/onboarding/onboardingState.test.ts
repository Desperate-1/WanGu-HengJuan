import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  GUIDE_STEPS, GUIDE_STEP_KEY, GUIDE_DONE_KEY, STEP_STAGE, FIRST_STEP_OF_STAGE, NEXT_STEP,
  isGuideStep, isGuideDone, markGuideDone, readGuideStep, writeGuideStep, clearGuideState,
} from './onboardingState';

// node 环境无 localStorage：手工挂一个内存桩，另测「无存储/抛错」时的回落
function installStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const stub = {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => { map.set(k, String(v)); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() { return map.size; },
  };
  (globalThis as any).localStorage = stub;
  return map;
}

beforeEach(() => { installStorage(); });
afterEach(() => { delete (globalThis as any).localStorage; vi.restoreAllMocks(); });

describe('onboardingState 步骤表', () => {
  it('11 步齐全且顺序正确', () => {
    expect(GUIDE_STEPS).toEqual([
      'selector-cards', 'selector-next', 'selector-prev', 'selector-pick',
      'viewer-disk', 'viewer-model', 'viewer-gesture', 'viewer-zoom', 'viewer-back',
      'selector-scroll', 'scroll-progress',
    ]);
  });
  it('每步都有页面归属，三个页面各有第一步', () => {
    for (const s of GUIDE_STEPS) expect(['selector', 'viewer', 'scroll']).toContain(STEP_STAGE[s]);
    expect(FIRST_STEP_OF_STAGE.selector).toBe('selector-cards');
    expect(FIRST_STEP_OF_STAGE.viewer).toBe('viewer-disk');
    expect(FIRST_STEP_OF_STAGE.scroll).toBe('scroll-progress');
  });
  it('推进表落点与页面归属一致（交棒不跳错页）', () => {
    for (const [from, to] of Object.entries(NEXT_STEP)) {
      expect(GUIDE_STEPS).toContain(to);
      // selector-pick→viewer-disk / viewer-back→selector-scroll / selector-scroll→scroll-progress 是合法跨页交棒
      if (STEP_STAGE[from as keyof typeof STEP_STAGE] !== STEP_STAGE[to!]) {
        expect([['selector-pick', 'viewer-disk'], ['viewer-back', 'selector-scroll'], ['selector-scroll', 'scroll-progress']])
          .toContainEqual([from, to]);
      }
    }
  });
  it('isGuideStep 拒绝脏数据', () => {
    expect(isGuideStep('viewer-disk')).toBe(true);
    expect(isGuideStep('nonsense')).toBe(false);
    expect(isGuideStep(null)).toBe(false);
    expect(isGuideStep(42)).toBe(false);
  });
});

describe('onboardingState 持久化', () => {
  it('默认未开始：done=false、step=null', () => {
    expect(isGuideDone()).toBe(false);
    expect(readGuideStep()).toBe(null);
  });
  it('step 读写往返', () => {
    writeGuideStep('viewer-model');
    expect(readGuideStep()).toBe('viewer-model');
    expect(localStorage.getItem(GUIDE_STEP_KEY)).toBe('viewer-model');
  });
  it('step 脏值回落 null（刷新后匹配不上不炸）', () => {
    localStorage.setItem(GUIDE_STEP_KEY, 'bogus-step');
    expect(readGuideStep()).toBe(null);
  });
  it('done 后永久不再出现：markGuideDone 落 1 并清 step', () => {
    writeGuideStep('viewer-disk');
    markGuideDone();
    expect(isGuideDone()).toBe(true);
    expect(localStorage.getItem(GUIDE_DONE_KEY)).toBe('1');
    expect(readGuideStep()).toBe(null);
  });
  it('clearGuideState 复位（dev 重放用）', () => {
    markGuideDone();
    clearGuideState();
    expect(isGuideDone()).toBe(false);
    expect(readGuideStep()).toBe(null);
  });
  it('隐私模式（localStorage 抛错）回落未开始且写入静默', () => {
    (globalThis as any).localStorage = {
      getItem() { throw new Error('denied'); },
      setItem() { throw new Error('denied'); },
      removeItem() { throw new Error('denied'); },
    };
    expect(isGuideDone()).toBe(false);
    expect(readGuideStep()).toBe(null);
    expect(() => writeGuideStep('viewer-disk')).not.toThrow();
    expect(() => markGuideDone()).not.toThrow();
  });
});
