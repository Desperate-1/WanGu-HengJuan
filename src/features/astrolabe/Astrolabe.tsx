// 圆盘（展馆左侧星轨；任务书里称 OrbitDial）：三层同心盘固定不动——轨道层（100%）/ 纹样层（80%）/
// 中心图片层（35%）。滚轮只改变标签的角度 offset：每枚标签挂在自己的公转臂上（臂 inset:0 + rotate），
// 臂转 = 标签沿外圈轨道上下滑动，标签再反向 rotate(-臂角) 抵消，文字恒正立。
// 圆盘本体不参与旋转，故背景三层纹样始终静止。
//
// 停靠位为什么是「正右 3 点钟 = 0°」：盘体 translateX(-60%) 把左边的 3/5 藏进屏幕外，
// 右半圆是唯一完整的可见窗口，0° 正好是这个窗口的几何中点——滚轮停下后就把最近的一枚送到这里。
//
// 颜色：本组件不写死任何朝代色。高亮边框与选中细环都取 var(--theme-color)（由展馆页最外层注入），
// 换朝代只是 CSS 变量在变，React 树不为此重挂样式。
import { useEffect, useRef, useState } from 'react';
import { orbGeometry } from '../../lib/geom';
import type { EraArtifact } from '../../data/eras';
import { playTick, playThud, type ScaleGroupId } from '../../services/audio';
import orbPlaceholder from '../../assets/orb-placeholder.svg';

// 扇形半角上限（度，3 点钟 = 0°，顺时针为正）：offset 从 0 扫到 (count−1)·spacing，故任一时刻整把标签
// 张成的扇形宽＝(count−1)·spacing，它必须整个落在 [−FAN, +FAN] 内。56° 是两条界取小的那条：
//   · 屏幕界——盘心 x≈30、轨道半径≈382，|θ| ≤ 70 时标签盒仍完整在视口内；
//   · 「返」字印界——印在左下角且 z-index 60 高于圆盘列 50，θ=70 时末签落点实测 (161, 808) 正被印整块盖住，点不动。
const FAN = 56;
// 相邻标签的基准角间距；首尾那一枚要能一路排进扇形，标签多时自动收紧
const BASE_SPACING = 40;
// 落定窗口：每来一个滚轮事件就重挂这一个定时器，连续 200ms 无新事件才把最近的一枚选中。
const SETTLE_MS = 200;

export default function Astrolabe({
  items,
  currentId,
  onSelect,
  groupId = 'bronze',
}: {
  items: EraArtifact[];
  currentId: string | null;
  onSelect: (id: string) => void;
  /** 刻度音的五声调式取组（F3）：默认 bronze，展馆传朝代所属大时代 */
  groupId?: ScaleGroupId;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  // offset 用未归一化的连续角度（旧实现把角度折进 [-180,180)，±180 处会二次落到 12 点钟，
  // 表现为"点了没换"），连续角度下停靠位唯一、每次点击都确定。
  const [offset, setOffset] = useState(0);
  // F3 刻度声：ref 同步最新 offset（wheel 原生监听里读，避免闭包陈旧）；
  // 发声绝不在 setState updater 里（StrictMode 双调用会响两次）
  const offsetRef = useRef(0);
  const lastNotch = useRef(0);
  const orbRef = useRef<HTMLDivElement>(null);
  // 定时器句柄与「当次渲染的最新入参」都放 ref：wheel 是原生监听，若把它挂在 offset 变化的依赖上，
  // 每滚一格就重挂一次监听；走 ref 只需挂一次，落定时读到的仍是那一刻的最新值。
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ items, offset, onSelect });

  const count = items.length;
  // 间距上限＝FAN/(count−1)，不是 2·FAN/(count−1)：offset 必须从 0 扫到 (count−1)·spacing 才轮得到末签停靠，
  // 于是任一时刻整把标签张成的扇形宽＝(count−1)·spacing，它得整个塞进锚点一侧。按 2·FAN 算，四件器物
  // 会得到 44°→封顶 40° 的间距，末签甩到 120°——先撞进左下角那枚印，再转进屏幕外。
  const spacing = count > 1 ? Math.min(BASE_SPACING, FAN / (count - 1)) : 0;
  // 偏移界＝[0, 末签角]：每一枚标签都轮得到 0° 锚点。
  // 旧写法把下界设成 (count−1)·spacing−FAN，四件器物时区间只剩 50°~70°，
  // 谁也别想正对着锚点——滚轮几乎不动、落定也只能在两枚之间猜。
  const offsetMin = 0;
  const offsetMax = Math.max(offsetMin, (count - 1) * spacing);
  const clamp = (v: number) => Math.min(offsetMax, Math.max(offsetMin, v));

  // 标签数变化（＝换朝代）后重新收束角度界，避免残留在越界位置
  useEffect(() => {
    setOffset(o => { const v = clamp(o); offsetRef.current = v; return v; });
  }, [offsetMin, offsetMax]);
  // 换朝代＝整套器物换掉，旧朝代的角度对新盘子没有意义，回到首签停靠位（0°＝第 0 枚）
  useEffect(() => { offsetRef.current = 0; lastNotch.current = 0; setOffset(0); }, [items]);

  useEffect(() => { latest.current = { items, offset, onSelect }; });

  // 落定选中：按三角函数现算每枚标签的屏幕坐标，取与正右方 0° 点物理距离最近的一枚交给 onSelect。
  // 不走 round(offset / spacing) 这类算式捷径——屏幕上量到的就是这两个坐标，公式与画面同源才不会错选。
  const settle = () => {
    const { items: its, offset: off, onSelect: choose } = latest.current;
    if (!its.length) return;
    const { cx, cy, r } = orbGeometry();
    const anchorX = cx + r; // 0°（正右 3 点钟）的物理位置
    const anchorY = cy;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < its.length; i++) {
      const rad = ((i * spacing - off) * Math.PI) / 180;
      const dist = Math.hypot(cx + r * Math.cos(rad) - anchorX, cy + r * Math.sin(rad) - anchorY);
      if (dist < bestDist) { bestDist = dist; best = i; }
    }
    // 落定即停靠：把选中那枚的角度对齐到 0°，与点击（pick）走同一条不变式——
    // 谁被选中，谁就正对着锚点；否则高亮在 8° 外、看着却不像当前项。
    const snapped = clamp(best * spacing);
    offsetRef.current = snapped;
    setOffset(snapped);
    playThud(); // 落定一声低频「笃」（−28dB）
    choose(its[best].id);
  };

  // 滚轮操控：事件里只挪角度；防抖是「重挂同一个定时器」，故快速滑动一连串事件只在停止 200ms 后落定一次。
  // 用原生监听（非 React onWheel）以便 preventDefault，避免滚动穿透到页面。
  useEffect(() => {
    const el = orbRef.current;
    if (!el || count < 2) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // 一格＝一枚标签。步长小于半个间距时，落定吸附会把这枚送回原处，单次滚动看着像没反应。
      const dir = e.deltaY > 0 ? 1 : -1;
      // F3：用 ref 同步最新 offset（不进 setState updater，StrictMode 双调用不会响两次）；
      // 每跨过一枚刻度（round(offset/spacing) 变化）响一声竹节「咔」，限流在 playTick 内（14 次/秒）
      const next = clamp(offsetRef.current + dir * spacing);
      offsetRef.current = next;
      setOffset(next);
      const notch = Math.round(next / spacing);
      if (notch !== lastNotch.current) { lastNotch.current = notch; playTick(notch, groupId); }
      if (settleTimer.current !== null) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(() => { settleTimer.current = null; settle(); }, SETTLE_MS);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      if (settleTimer.current !== null) { clearTimeout(settleTimer.current); settleTimer.current = null; }
    };
  }, [count, spacing, offsetMin, offsetMax, groupId]);

  const pick = (id: string, index: number) => {
    // 点击是明确意图：撤掉在途的落定定时器，免得它随后再 onSelect 一次
    if (settleTimer.current !== null) { clearTimeout(settleTimer.current); settleTimer.current = null; }
    const snapped = clamp(index * spacing);
    offsetRef.current = snapped;
    lastNotch.current = index;
    setOffset(snapped);
    playThud(300); // 点击同款「笃」，300ms 限流
    onSelect(id);
  };

  return (
    <div className="wg-orb" ref={orbRef} data-offset={offset} data-spacing={spacing}>
      {/* 第三层：中心图片层（35%，缩小后给纹样层让出空间） */}
      <div className="alb-core" aria-hidden="true">
        <img className="alb-img" src={orbPlaceholder} alt="" aria-hidden="true" />
      </div>

      {/* 第二层：纹样层（80%）。环形边框取 var(--theme-color)，未来纹样背景图仍置于此处 */}
      <div className="alb-pattern" aria-hidden="true" />

      {/* 第一层：轨道层（100%，透明底 + 1px 细线圆）。标签沿其右半圆公转 */}
      <div className="alb-orbit">
        {items.map((a, i) => {
          // θ 为标签在屏幕上的轨道角（3 点钟 = 0°）；x = r·cosθ 决定它是否还在右半圆
          const theta = i * spacing - offset;
          const rad = (theta * Math.PI) / 180;
          const visible = Math.cos(rad) > 0;
          // 臂角自 12 点钟起算，故 3 点钟 = 90°
          const arm = 90 + theta;
          const active = a.id === currentId;
          const isHovered = a.id === hovered;
          return (
            <div
              key={a.id}
              className={`alb-spoke${visible ? '' : ' is-hidden'}`}
              style={{ transform: `rotate(${arm}deg)` }}
              data-index={i}
              // data-theta 供取景校验用同一条公式复算屏幕坐标，不必去猜标签的像素位置
              data-theta={theta}
            >
              <button
                type="button"
                className={`alb-dot${active ? ' is-active' : ''}${isHovered ? ' is-hovered' : ''}`}
                style={{ transform: `translate(-50%, -50%) rotate(${-arm}deg)` }}
                onMouseEnter={() => setHovered(a.id)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(a.id)}
                onBlur={() => setHovered(null)}
                onClick={() => pick(a.id, i)}
                aria-pressed={active}
                aria-label={a.label}
                tabIndex={visible ? 0 : -1}
              >
                {a.label.slice(0, 2)}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
