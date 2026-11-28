// 新手引导视觉层：压暗（羽化洞）＋ 金框 ＋ 锁定层 ＋ 提示框（带纸色小尾巴）＋ 跳过引导。
// 层级契约：.ps-nav 9999 < 锁定层/压暗 10000 < 金框/提示框/跳过 10001 < 已解锁 Toast 10002。
// 锁定语义：视觉羽化层 pointer-events:none；另做一层 clip-path(evenodd) 透明锁定层 pointer-events:auto，
// 洞内可点、洞外拦截——不用 CSS mask 锁点击（mask 不参与命中测试）。
// 目标框实时量取（rAF 循环）：纸片入场动画/窗口缩放期间框跟手；def=null（过场页/暂停）时只保留跳过按钮。
// prefers-reduced-motion：不做任何位移/呼吸/淡入，直接呈现。
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { GuideStepDef } from './GuideProvider';

interface Rect { x: number; y: number; w: number; h: number }

const round = (n: number) => Math.round(n);
const sameRect = (a: Rect | null, b: Rect | null) =>
  a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h);
const sameRects = (a: Rect[], b: Rect[]) =>
  a.length === b.length && a.every((r, i) => sameRect(r, b[i]));

const GAP = 18;      // 提示框与目标框的间距
const EDGE = 12;     // 提示框与视口边缘的最小留白

function unionRect(sel: string, pad: number): Rect | null {
  const els = Array.from(document.querySelectorAll<HTMLElement>(sel));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, found = false;
  for (const el of els) {
    const b = el.getBoundingClientRect();
    if (b.width <= 0 && b.height <= 0) continue;
    found = true;
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height);
  }
  if (!found) return null;
  return {
    x: Math.max(0, round(x0 - pad)), y: Math.max(0, round(y0 - pad)),
    w: round(Math.min(innerWidth, x1 + pad) - Math.max(0, x0 - pad)),
    h: round(Math.min(innerHeight, y1 + pad) - Math.max(0, y0 - pad)),
  };
}

export default function GuideLayer({ def, onNext, onFinish, onTargetMissing }: {
  def: GuideStepDef | null;
  onNext: () => void;
  onFinish: () => void;
  onTargetMissing: () => void;
}) {
  const [rect, setRect] = useState<Rect | null>(null);
  const [notch, setNotch] = useState<Rect | null>(null);
  const [extraRects, setExtraRects] = useState<Rect[]>([]);
  const [panelBox, setPanelBox] = useState<Rect | null>(null);
  const [placed, setPlaced] = useState<{ left: number; top: number; tail: 'bottom' | 'top' | 'left' | 'right'; tailOffset: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const missingSince = useRef<number | null>(null);
  const missingFired = useRef(false);
  const reduce = useRef(false);

  useEffect(() => {
    reduce.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }, []);

  // 目标实时量取；缺失超 1.2s 回报一次（selector-prev 异常回 phase 0 的兜底在 Provider）
  useEffect(() => {
    if (!def) { setRect(null); setNotch(null); setExtraRects([]); return; }
    missingFired.current = false;
    let raf = 0;
    const measure = () => {
      raf = requestAnimationFrame(measure);
      // 额外洞独立量取：目标暂缺时也要放行（selector 不存在则 unionRect 返回 null，自动忽略）
      if (def.extraHoles?.length) {
        const rs: Rect[] = [];
        for (const sel of def.extraHoles) {
          const er = unionRect(sel, def.pad);
          if (er) rs.push(er);
        }
        setExtraRects((prev) => (sameRects(prev, rs) ? prev : rs));
      } else setExtraRects((prev) => (prev.length === 0 ? prev : []));
      const r = unionRect(def.target, def.pad);
      if (!r) {
        setRect(null);
        if (missingSince.current === null) missingSince.current = performance.now();
        else if (!missingFired.current && performance.now() - missingSince.current > 1200) {
          missingFired.current = true;
          onTargetMissing();
        }
        return;
      }
      missingSince.current = null;
      setRect((prev) => (sameRect(prev, r) ? prev : r));
      if (def.notch) {
        const n = unionRect(def.notch, 6);
        setNotch((prev) => (sameRect(prev, n) ? prev : n));
      } else setNotch(null);
    };
    raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [def, onTargetMissing]);

  // 提示框量自身尺寸后摆位：left 步固定在目标左侧；auto 按 下→上→右→左 择优，最后夹回视口
  useLayoutEffect(() => {
    if (!def || !rect || !panelRef.current) { setPlaced(null); return; }
    const pb = panelRef.current.getBoundingClientRect();
    const box = { x: round(pb.x), y: round(pb.y), w: round(pb.width), h: round(pb.height) };
    setPanelBox((prev) => (sameRect(prev, box) ? prev : box));
    const b = panelBox ?? box;
    const vw = innerWidth, vh = innerHeight;
    const fits = (left: number, top: number) =>
      left >= EDGE && top >= EDGE && left + b.w <= vw - EDGE && top + b.h <= vh - EDGE;
    const clamp = (v: number, max: number) => Math.min(Math.max(v, EDGE), Math.max(EDGE, max - b.w));
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
    let p: { left: number; top: number; tail: 'bottom' | 'top' | 'left' | 'right'; tailOffset: number } | null = null;
    const cands: Array<{ left: number; top: number; tail: 'bottom' | 'top' | 'left' | 'right' }> = def.panel === 'left'
      ? [{ left: rect.x - GAP - b.w, top: cy - b.h / 2, tail: 'right' }]
      : [
          { left: cx - b.w / 2, top: rect.y + rect.h + GAP, tail: 'bottom' },
          { left: cx - b.w / 2, top: rect.y - GAP - b.h, tail: 'top' },
          { left: rect.x + rect.w + GAP, top: cy - b.h / 2, tail: 'left' },
          { left: rect.x - GAP - b.w, top: cy - b.h / 2, tail: 'right' },
        ];
    for (const c of cands) {
      if (fits(c.left, c.top)) { p = { ...c, tailOffset: 0 }; break; }
    }
    if (!p) {
      const c = cands[0];
      p = { left: clamp(c.left, vw), top: clamp(c.top, vh), tail: c.tail, tailOffset: 0 };
    }
    // 尾巴横向对准目标中心（夹在面板内）；left/right 摆放时对准目标纵向中心
    const tailOffset = (p.tail === 'bottom' || p.tail === 'top')
      ? Math.min(Math.max(cx - p.left, 20), b.w - 20)
      : Math.min(Math.max(cy - p.top, 16), b.h - 16);
    setPlaced({ ...p, left: round(p.left), top: round(p.top), tailOffset: round(tailOffset) });
  }, [def, rect, panelBox]);

  // open 步（viewer-zoom）：无锁定层，滚轮直达画布；窗口级 pointerdown 推进（跳过按钮除外）
  useEffect(() => {
    if (!def || def.mode !== 'open') return;
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('.wg-guide-skip')) return;
      onNext();
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [def, onNext]);

  // 锁定层 clip-path：外框全屏 ＋ 洞 ＋ notch（evenodd 第三子路径把洞内手势开关重新盖回）
  // ＋ 额外洞（extraHoles，追加子路径放行，如「上一阶段」）
  const clipId = 'wg-guide-lock-clip';
  const clipPath = def && def.mode === 'lock' && rect
    ? `url(#${clipId})`
    : undefined;
  const holePath = rect
    ? `M${rect.x} ${rect.y}h${rect.w}v${rect.h}h${-rect.w}Z`
    : '';
  const notchPath = notch
    ? `M${notch.x} ${notch.y}h${notch.w}v${notch.h}h${-notch.w}Z`
    : '';
  const extraPaths = extraRects
    .map((r) => `M${r.x} ${r.y}h${r.w}v${r.h}h${-r.w}Z`)
    .join('');

  return (
    <>
      {/* 跳过引导：永远在遮罩之上、可点；点击即 done。只在有引导步骤的页面出现；
          scroll-progress 点任意区域即结束，不渲染跳过（左上会压住 .sp-back 返印） */}
      {def && def.step !== 'scroll-progress' && (
        <button type="button" className="wg-guide-skip" data-step={def.step} onClick={onFinish}>跳过引导&gt;&gt;</button>
      )}

      {def && rect && (
        <>
          {/* 压暗（羽化洞）：纯视觉，pointer-events:none */}
          {def.dim > 0 && (
            <svg className="wg-guide-dim" width="100%" height="100%" aria-hidden="true">
              <defs>
                <filter id="wg-guide-feather" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="5" />
                </filter>
                <mask id="wg-guide-dim-mask">
                  <rect width="100%" height="100%" fill="#fff" />
                  <rect
                    x={rect.x} y={rect.y} width={rect.w} height={rect.h}
                    fill="#000" filter="url(#wg-guide-feather)"
                  />
                  {/* 额外洞同样开黑（变亮），与锁定层放行一致 */}
                  {extraRects.map((r, i) => (
                    <rect
                      key={i} x={r.x} y={r.y} width={r.w} height={r.h}
                      fill="#000" filter="url(#wg-guide-feather)"
                    />
                  ))}
                  {/* notch（手势开关）重新压暗：只锁不暗会显得可点 */}
                  {notch && (
                    <rect
                      x={notch.x} y={notch.y} width={notch.w} height={notch.h}
                      fill="#fff" filter="url(#wg-guide-feather)"
                    />
                  )}
                </mask>
              </defs>
              <rect width="100%" height="100%" fill={`rgba(24, 21, 17, ${def.dim})`} mask="url(#wg-guide-dim-mask)" />
            </svg>
          )}

          {/* 目标金框：2px 实线金 #D8B871 ＋ 外圈 1px 深色线，不做虚角括号 */}
          <div
            className="wg-guide-frame"
            aria-hidden="true"
            style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
          />

          {/* 锁定层：any=整屏捕获；lock=evenodd clip 洞内放行、洞外拦截；open=不渲染 */}
          {def.mode === 'any' && (
            <div className="wg-guide-lock wg-guide-lock--full" onClick={onNext} aria-hidden="true" />
          )}
          {def.mode === 'lock' && (
            <>
              <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
                <defs>
                  <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
                    <path
                      d={`M0 0h${innerWidth}v${innerHeight}H0Z${holePath}${notchPath}${extraPaths}`}
                      clipRule="evenodd"
                    />
                  </clipPath>
                </defs>
              </svg>
              <div className="wg-guide-lock" style={{ clipPath }} aria-hidden="true" />
            </>
          )}

          {/* 提示框：宣纸底＋2px 金边＋硬投影＋纸色小尾巴（两边 1px 金线） */}
          <div
            ref={panelRef}
            className="wg-guide-panel"
            role="status"
            aria-live="polite"
            style={placed ? { left: placed.left, top: placed.top } : { left: -9999, top: -9999 }}
          >
            {def.main && <p className="wg-guide-main">{def.main}</p>}
            {def.sub && <p className="wg-guide-sub">{def.sub}</p>}
            <p className="wg-guide-cont">{def.cont}</p>
            {placed && (
              <span
                className={`wg-guide-tail wg-guide-tail--${placed.tail}`}
                aria-hidden="true"
                style={
                  placed.tail === 'bottom' || placed.tail === 'top'
                    ? { left: placed.tailOffset }
                    : { top: placed.tailOffset }
                }
              />
            )}
          </div>
        </>
      )}
    </>
  );
}
