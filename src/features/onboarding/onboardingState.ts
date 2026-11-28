// 首次新手引导的持久化状态：localStorage 键 wg-guide-step / wg-guide-done。
// 隐私模式/无存储环境一律 try/catch 吞错，回落到「未开始」，不影响正常游玩。
// done 之后永久不再出现；刷新后按已存 step 在对应页面继续（匹配不上显示该页第一步，不自动跳页——
// 页面归属判断在 GuideProvider，本模块只管读写与校验）。

export const GUIDE_STEP_KEY = 'wg-guide-step';
export const GUIDE_DONE_KEY = 'wg-guide-done';

// 11 步全流程：沙盘 4 步 → 展馆 5 步 → 沙盘阅卷入口 1 步 → 阅卷页 1 步
export const GUIDE_STEPS = [
  'selector-cards',
  'selector-next',
  'selector-prev',
  'selector-pick',
  'viewer-disk',
  'viewer-model',
  'viewer-gesture',
  'viewer-zoom',
  'viewer-back',
  'selector-scroll',
  'scroll-progress',
] as const;

export type GuideStep = (typeof GUIDE_STEPS)[number];

export const isGuideStep = (v: unknown): v is GuideStep =>
  typeof v === 'string' && (GUIDE_STEPS as readonly string[]).includes(v);

// 每一步归属的页面：GuideProvider 据此判断刷新/交棒后该落在哪一步
export type GuideStage = 'selector' | 'viewer' | 'scroll';

export const STEP_STAGE: Record<GuideStep, GuideStage> = {
  'selector-cards': 'selector',
  'selector-next': 'selector',
  'selector-prev': 'selector',
  'selector-pick': 'selector',
  'viewer-disk': 'viewer',
  'viewer-model': 'viewer',
  'viewer-gesture': 'viewer',
  'viewer-zoom': 'viewer',
  'viewer-back': 'viewer',
  'selector-scroll': 'selector',
  'scroll-progress': 'scroll',
};

export const FIRST_STEP_OF_STAGE: Record<GuideStage, GuideStep> = {
  selector: 'selector-cards',
  viewer: 'viewer-disk',
  scroll: 'scroll-progress',
};

// 点「任意区域继续」类步骤的顺序推进表；selector-next 走 phase 变化事件、
// viewer-model 走文物激活事件（4.2s 反馈停留后进 viewer-gesture），此表只作兜底。
export const NEXT_STEP: Partial<Record<GuideStep, GuideStep>> = {
  'selector-cards': 'selector-next',
  'selector-prev': 'selector-pick',
  'selector-pick': 'viewer-disk',
  'viewer-disk': 'viewer-model',
  'viewer-gesture': 'viewer-zoom',
  'viewer-zoom': 'viewer-back',
  'viewer-back': 'selector-scroll',
  'selector-scroll': 'scroll-progress',
  // scroll-progress 无后继：next 即 done
};

export function isGuideDone(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(GUIDE_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markGuideDone(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(GUIDE_DONE_KEY, '1');
    localStorage.removeItem(GUIDE_STEP_KEY);
  } catch {
    /* 存不下不影响玩法 */
  }
}

export function readGuideStep(): GuideStep | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(GUIDE_STEP_KEY);
    return isGuideStep(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function writeGuideStep(step: GuideStep): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(GUIDE_STEP_KEY, step);
  } catch {
    /* 存不下不影响玩法 */
  }
}

// dev 校验脚本用：清空引导状态让首次流程可重放
export function clearGuideState(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(GUIDE_DONE_KEY);
    localStorage.removeItem(GUIDE_STEP_KEY);
  } catch {
    /* 同上 */
  }
}

// 现有 dev 脚本绕过引导：?guide=off
export function guideDisabledByQuery(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('guide') === 'off';
  } catch {
    return false;
  }
}
