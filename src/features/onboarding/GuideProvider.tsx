// 新手引导状态机（Provider）：持有当前 step，负责页面交棒、事件推进与持久化。
// 只做逻辑，不做视觉——遮罩/金框/提示框/跳过全在 GuideLayer。
// 交棒规则：
//   selector-pick 点朝代卡 → stage=viewer → viewer-disk（NEXT_STEP 同款落点）
//   viewer-back 点归卷    → stage=selector → selector-scroll
//   selector-scroll 点阅卷 → stage=scroll   → scroll-progress
//   刷新后 step 与当前 stage 匹配不上 → 显示该 stage 第一步，不自动跳页。
// 事件推进：
//   selector-next：EraSelector 通知 phase 变化（按钮或键盘 ←/→ 都算翻页成功）→ selector-prev；
//                  phase 异常回 0（prev 不存在）→ 直接 selector-pick。
//   viewer-model：ArtifactView 通知文物已激活 → 遮罩立即退场（paused），4.2s 反馈停留后 → viewer-gesture。
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  FIRST_STEP_OF_STAGE, NEXT_STEP, STEP_STAGE,
  isGuideDone, guideDisabledByQuery, markGuideDone, readGuideStep, writeGuideStep,
  type GuideStage, type GuideStep,
} from './onboardingState';
import GuideLayer from './GuideLayer';

// 单步定义：目标选择器（多元素取并集框）、锁定模式、压暗、文案与提示框摆位
export interface GuideStepDef {
  step: GuideStep;
  target: string;
  pad: number;
  // 洞内需要挖掉的区域（viewer-model 避开右上手势开关）：evenodd 第三子路径重新盖回
  notch?: string;
  // 额外可点的洞（如 selector-pick 放行「上一阶段」）：压暗开黑＋锁定放行，不画金框；目标缺失自动忽略
  extraHoles?: string[];
  // any=整屏捕获点击即进下一步；lock=只许点洞内；open=不加锁定层（滚轮可用，窗口级 pointerdown 推进）
  mode: 'any' | 'lock' | 'open';
  // 压暗 alpha：0 为不压暗（阅卷页只框 .sp-count）
  dim: number;
  main?: string;
  sub?: string;
  cont: string;
  // 提示框摆位：auto=下→上→右→左择优；left=固定在目标左侧
  panel?: 'auto' | 'left';
}

export const GUIDE_STEP_DEFS: Record<GuideStep, GuideStepDef> = {
  'selector-cards': {
    step: 'selector-cards', target: '.ps-piece--building', pad: 12, mode: 'any', dim: 0.62,
    main: '朝代卡', sub: '点开进入对应朝代', cont: '—— 点任意区域继续 ——',
  },
  'selector-next': {
    step: 'selector-next', target: '[data-nav="next"]', pad: 8, mode: 'lock', dim: 0.62,
    main: '章节切换', sub: '点右下“下一页”，看更多朝代', cont: '—— 点“下一页”继续 ——',
  },
  'selector-prev': {
    step: 'selector-prev', target: '[data-nav="prev"]', pad: 8, mode: 'any', dim: 0.62,
    main: '上一阶段', sub: '想回上一页，点左上这里', cont: '—— 点任意区域继续 ——',
  },
  'selector-pick': {
    step: 'selector-pick', target: '.ps-piece--building', pad: 12, mode: 'lock', dim: 0.62,
    extraHoles: ['[data-nav="prev"]'],
    main: '现在点一张喜欢的朝代卡', sub: '想回上一页，点左上这里', cont: '—— 点朝代卡继续 ——',
  },
  'viewer-disk': {
    step: 'viewer-disk', target: '.wg-left', pad: 12, mode: 'any', dim: 0.62,
    main: '左侧圆盘', sub: '滚轮切换文物', cont: '—— 点任意区域继续 ——',
  },
  'viewer-model': {
    step: 'viewer-model', target: '.wg-right', pad: 12, notch: '.wg-gesture-toggle', mode: 'lock', dim: 0.62,
    main: '文物模型', sub: '拖动旋转，点一下试试', cont: '—— 点文物继续 ——',
  },
  'viewer-gesture': {
    step: 'viewer-gesture', target: '.wg-gesture-toggle', pad: 8, mode: 'any', dim: 0.62,
    main: '手势模式', sub: '挥挥手也能触发互动', cont: '—— 点任意区域继续 ——',
  },
  'viewer-zoom': {
    step: 'viewer-zoom', target: '.wg-right', pad: 12, mode: 'open', dim: 0.32,
    main: '滑动鼠标滚轮，还能放大缩小哦', cont: '—— 点任意区域继续 ——',
  },
  'viewer-back': {
    step: 'viewer-back', target: '.wg-back', pad: 8, mode: 'lock', dim: 0.62,
    main: '点击 归卷 返回', cont: '—— 点“归卷”继续 ——',
  },
  'selector-scroll': {
    step: 'selector-scroll', target: '.ps-open', pad: 8, mode: 'lock', dim: 0.62,
    main: '点击阅卷按钮', cont: '—— 点“阅卷”继续 ——',
  },
  'scroll-progress': {
    step: 'scroll-progress', target: '.sp-count', pad: 10, mode: 'any', dim: 0,
    main: '阅卷进度', sub: '这里可以查看各朝代文物的收集情况', cont: '—— 点任意区域结束 ——', panel: 'left',
  },
};

export interface GuideApi {
  enabled: boolean;
  step: GuideStep | null;
  paused: boolean;
  next: () => void;
  finish: () => void;
  notifyPhaseChange: (phase: number) => void;
  notifyModelActivated: () => void;
  notifyTargetMissing: () => void;
}

const NOOP_GUIDE: GuideApi = {
  enabled: false, step: null, paused: false,
  next: () => {}, finish: () => {},
  notifyPhaseChange: () => {}, notifyModelActivated: () => {}, notifyTargetMissing: () => {},
};

const GuideContext = createContext<GuideApi>(NOOP_GUIDE);

export const useGuide = (): GuideApi => useContext(GuideContext);

export default function GuideProvider({ stage, children }: { stage: string; children: ReactNode }) {
  // ?guide=off 或 wg-guide-done=1：整个引导永不挂载（dev 脚本绕行通道）
  const [enabled] = useState(() => !isGuideDone() && !guideDisabledByQuery());
  const [step, setStepState] = useState<GuideStep | null>(null);
  const [paused, setPaused] = useState(false);
  const stepRef = useRef<GuideStep | null>(null);
  const lastPhase = useRef<number | null>(null);
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearResume = () => {
    if (resumeTimer.current !== null) { clearTimeout(resumeTimer.current); resumeTimer.current = null; }
  };

  const applyStep = useCallback((s: GuideStep | null) => {
    stepRef.current = s;
    setStepState(s);
    if (s) writeGuideStep(s);
  }, []);

  const finish = useCallback(() => {
    clearResume();
    stepRef.current = null;
    setStepState(null);
    setPaused(false);
    markGuideDone();
  }, []);

  const next = useCallback(() => {
    const cur = stepRef.current;
    if (!cur) return;
    const nx = NEXT_STEP[cur];
    if (!nx) finish();
    else applyStep(nx);
  }, [applyStep, finish]);

  // 挂载即读回上次进度（刷新续引导）
  useEffect(() => {
    if (!enabled) return;
    applyStep(readGuideStep());
  }, [enabled, applyStep]);

  // stage 交棒/刷新兜底：step 属于当前页面则保持；流程交棒按 NEXT 同款落点；否则落该页第一步
  useEffect(() => {
    if (!enabled) return;
    if (stage !== 'selector' && stage !== 'viewer' && stage !== 'scroll') return;
    const st = stage as GuideStage;
    const cur = stepRef.current;
    if (cur && STEP_STAGE[cur] === st) return;
    if (cur && NEXT_STEP[cur] && STEP_STAGE[NEXT_STEP[cur] as GuideStep] === st) {
      applyStep(NEXT_STEP[cur] as GuideStep);
      return;
    }
    applyStep(FIRST_STEP_OF_STAGE[st]);
  }, [stage, enabled, applyStep]);

  const notifyPhaseChange = useCallback((phase: number) => {
    const prev = lastPhase.current;
    lastPhase.current = phase;
    if (prev === null || prev === phase) return;
    if (stepRef.current !== 'selector-next') return;
    // prev 按钮存在（phase>0）才进 selector-prev；异常回 phase 0 直接去选卡
    applyStep(phase > 0 ? 'selector-prev' : 'selector-pick');
  }, [applyStep]);

  const notifyModelActivated = useCallback(() => {
    if (stepRef.current !== 'viewer-model') return;
    // 遮罩立即退场，先让反馈纸签说话；4.2s 后进手势步
    setPaused(true);
    clearResume();
    resumeTimer.current = setTimeout(() => {
      resumeTimer.current = null;
      setPaused(false);
      applyStep('viewer-gesture');
    }, 4200);
  }, [applyStep]);

  // selector-prev 步目标缺失（异常回 phase 0）：直接去选卡；其余步缺目标只是短暂过渡，不推进
  const notifyTargetMissing = useCallback(() => {
    if (stepRef.current === 'selector-prev') applyStep('selector-pick');
  }, [applyStep]);

  useEffect(() => clearResume, []);

  const api = useMemo<GuideApi>(() => ({
    enabled, step, paused, next, finish, notifyPhaseChange, notifyModelActivated, notifyTargetMissing,
  }), [enabled, step, paused, next, finish, notifyPhaseChange, notifyModelActivated, notifyTargetMissing]);

  const def = step && STEP_STAGE[step] === stage && !paused ? GUIDE_STEP_DEFS[step] : null;

  return (
    <GuideContext.Provider value={api}>
      {children}
      {enabled && (
        <GuideLayer
          key={def?.step ?? 'idle'}
          def={def}
          onNext={next}
          onFinish={finish}
          onTargetMissing={notifyTargetMissing}
        />
      )}
    </GuideContext.Provider>
  );
}
