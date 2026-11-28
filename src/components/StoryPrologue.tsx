// 文字过场（第二十七轮）：首页与画卷之间插一段宣纸独白。
// 整屏 paper 底、文字居中、逐字「墨渗」（opacity+blur 微焦），共 4 屏；
// 鼠标左键 / 空格 / 回车推进：打字中点击＝补全整屏，holding 再点击＝翻屏，末屏点击＝散字收尾交棒 story。
// 状态机挂 data-phase/data-screen/data-shown/data-total 供 dev/narration-check.mjs 逐项校验。
// 所有字符第一帧全量渲染进 DOM（未显示仅 opacity:0），版面宽度恒定，出字零重排。
import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

const SCREENS: string[][] = [
  ['一个再寻常不过的午后，你在网页《万古恒卷》里随意浏览着。'],
  ['突然，画面闪烁。', '你下意识眨了下眼，再睁开，脚下已不是地板，你也不再是平常的你。'],
  ['面前是一座安静的、如画的庭院。', '青石铺地，白墙围出几进院落，屋檐下挂着半卷的竹帘。', '你回头看了一眼，身后没有门，也没有来时的屏幕。'],
  ['而不远处的廊门后，似乎有别样的光亮。', '不去看看吗？'],
];

const CHAR_MS   = 83;      // 12 字/秒
const PUNCT: Record<string, number> = { '，':120,'、':120,'：':120,'；':120,'。':300,'！':300,'？':300,'…':200,'—':200 };
const LINE_GAP  = 400;     // 一行打完，停 400ms 再打下一行
const DOT_DELAY = 400;     // 整屏打完，停 300~400ms 再浮出墨点
const LINE_OUT  = 220;     // 翻屏：旧屏 220ms 淡出
const OUT_FADE  = 500;     // 收尾：文字 500ms 淡出
const BLANK     = 400;     // 空纸静置 400ms
const ARM_MS    = 250;     // 挂载后 250ms 内的输入一律忽略
const IDLE_MS   = 8000;    // 闲置 8s 后墨点呼吸变慢变淡
const ENTER_MS  = 350;     // 外层入场淡入时长；首字＝入场落定 + ARM 静置（0.6s）

type Phase = 'typing' | 'holding' | 'advancing' | 'out';

// 每屏摊平成字符序列：lineEnd 标记行末字（其后补 LINE_GAP），OFFSETS 供渲染时算全局序号
const FLATS = SCREENS.map(lines => {
  const chars: { ch: string; lineEnd: boolean }[] = [];
  for (const line of lines) {
    const a = Array.from(line);
    a.forEach((ch, i) => chars.push({ ch, lineEnd: i === a.length - 1 }));
  }
  return { chars, total: chars.length };
});
const OFFSETS = SCREENS.map(lines => {
  let acc = 0;
  return lines.map(line => { const base = acc; acc += Array.from(line).length; return base; });
});

interface PrologueState { screen: number; shown: number; phase: Phase; dot: boolean; idle: boolean }

export default function StoryPrologue({ onComplete }: { onComplete: () => void }) {
  const reduced = useReducedMotion();
  const [view, setView] = useState<PrologueState>({ screen: 0, shown: 0, phase: 'typing', dot: false, idle: false });

  const st = useRef<PrologueState>({ screen: 0, shown: 0, phase: 'typing', dot: false, idle: false });
  const timers = useRef(new Set<number>());
  const mountedAt = useRef(0);
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const commit = () => setView({ ...st.current });
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => { timers.current.delete(id); fn(); }, ms);
      timers.current.add(id);
    };
    const clearAll = () => { timers.current.forEach(id => clearTimeout(id)); timers.current.clear(); };

    const toHolding = (dotDelay: number) => {
      const s = st.current;
      s.phase = 'holding';
      s.dot = false;
      s.idle = false;
      commit();
      later(() => { st.current.dot = true; commit(); }, dotDelay);
      later(() => { st.current.idle = true; commit(); }, IDLE_MS);
    };

    const typeNext = () => {
      const s = st.current;
      const flat = FLATS[s.screen];
      s.shown += 1;
      commit();
      if (s.shown >= flat.total) { toHolding(DOT_DELAY); return; }
      const just = flat.chars[s.shown - 1];
      const delay = CHAR_MS + (PUNCT[just.ch] ?? 0) + (just.lineEnd ? LINE_GAP : 0);
      later(typeNext, delay);
    };

    const advance = () => {
      const s = st.current;
      if (s.phase === 'typing') {
        // 补全：清链、整屏立现、转 holding；不许借这一下直接翻屏
        clearAll();
        s.shown = FLATS[s.screen].total;
        commit();
        toHolding(DOT_DELAY / 2);
      } else if (s.phase === 'holding') {
        clearAll();
        s.dot = false;
        s.idle = false;
        if (s.screen < SCREENS.length - 1) {
          s.phase = 'advancing';
          commit();
          later(() => {
            const n = st.current;
            n.screen += 1;
            n.shown = 0;
            n.phase = 'typing';
            commit();
            typeNext();
          }, LINE_OUT);
        } else {
          s.phase = 'out';
          commit();
          later(() => later(() => onCompleteRef.current(), BLANK), reducedRef.current ? 200 : OUT_FADE);
        }
      }
      // advancing / out：锁，一切输入无效
    };

    const editable = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    };
    // 全局静音按钮的点击/按键不推进剧情
    const inAudioToggle = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && !!el.closest && !!el.closest('.wg-audio-toggle');
    };
    const onPointer = (e: PointerEvent) => {
      if (e.button !== 0 || editable(e.target) || inAudioToggle(e.target)) return;
      if (performance.now() - mountedAt.current < ARM_MS) return;
      e.preventDefault();
      advance();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (e.repeat || editable(e.target) || inAudioToggle(e.target)) return;
      if (performance.now() - mountedAt.current < ARM_MS) return;
      if (e.key === ' ') e.preventDefault();
      advance();
    };

    mountedAt.current = performance.now();
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);

    if (reducedRef.current) {
      st.current.shown = FLATS[0].total;
      st.current.dot = true;
      st.current.phase = 'holding';
      commit();
      later(() => { st.current.idle = true; commit(); }, IDLE_MS);
    } else {
      later(typeNext, ENTER_MS + ARM_MS);
    }

    return () => {
      clearAll();
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const linesStyle =
    view.phase === 'advancing'
      ? { opacity: 0, transition: `opacity ${LINE_OUT}ms ease-in-out` }
      : view.phase === 'out'
        ? { opacity: 0, transition: `opacity ${reduced ? 200 : OUT_FADE}ms ease-in-out` }
        : { opacity: 1, transition: 'none' };

  return (
    <motion.div
      className="sl"
      data-phase={view.phase}
      data-screen={view.screen}
      data-shown={view.shown}
      data-total={FLATS[view.screen].total}
      role="button"
      tabIndex={0}
      aria-label="文字过场：点击或按空格继续"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: 'easeInOut' }}
    >
      <div className="sl-lines" aria-hidden="true" style={linesStyle}>
        {SCREENS[view.screen].map((line, li) => (
          <p className="sl-line" key={li}>
            {Array.from(line).map((ch, ci) => (
              <span key={ci} className={`sl-ch${OFFSETS[view.screen][li] + ci < view.shown ? ' is-shown' : ''}`}>{ch}</span>
            ))}
          </p>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">{SCREENS[view.screen].join('')}</p>
      <div className={`sl-tip${view.dot ? ' is-on' : ''}${view.idle ? ' is-idle' : ''}`} aria-hidden="true" />
    </motion.div>
  );
}