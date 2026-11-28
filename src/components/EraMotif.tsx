// 朝代纸片卡面 v3：六种几何基元（taper/fan/ring/podium/zigzag/mirror）拼构成，纯平涂硬边，色阶仅 100%/45%。
import type { ReactNode } from 'react';

const MOTIF_IDS: readonly string[] = ['xia', 'shang', 'zhou'];

export const hasEraMotif = (eraId: string): boolean => MOTIF_IDS.includes(eraId);

type Pt = [number, number];
const NEAR = 'ps-art-near';
const FAR = 'ps-art-far';
const r1 = (n: number) => Math.round(n * 10) / 10;
const fmt = (p: Pt) => `${r1(p[0])},${r1(p[1])}`;

// taper：折线＋逐顶点宽度 → miter 接合的单枚多边形
function taperPoints(pts: Pt[], widths: number[]): string {
  const n = pts.length;
  const segN = (a: Pt, b: Pt): Pt => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    return [-dy / len, dx / len];
  };
  const normals = pts.map((_, i) => {
    if (i === 0) return segN(pts[0], pts[1]);
    if (i === n - 1) return segN(pts[n - 2], pts[n - 1]);
    const n1 = segN(pts[i - 1], pts[i]);
    const n2 = segN(pts[i], pts[i + 1]);
    let nx = n1[0] + n2[0];
    let ny = n1[1] + n2[1];
    const len = Math.hypot(nx, ny);
    nx /= len;
    ny /= len;
    const dot = Math.max(Math.abs(n1[0] * nx + n1[1] * ny), 0.4);
    return [nx / dot, ny / dot] as Pt;
  });
  const side = (s: number) =>
    pts.map(
      ([x, y], i) =>
        [x + (s * normals[i][0] * widths[i]) / 2, y + (s * normals[i][1] * widths[i]) / 2] as Pt,
    );
  return [...side(1), ...side(-1).reverse()].map(fmt).join(' ');
}

function Taper({
  pts,
  widths,
  opacity,
  layer,
}: {
  pts: Pt[];
  widths: number[];
  opacity?: number;
  layer: string;
}) {
  return <polygon className={layer} opacity={opacity} points={taperPoints(pts, widths)} />;
}

function fanPath(cx: number, cy: number, r: number, from: number, to: number): string {
  const rad = (d: number) => (d * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad(from));
  const y1 = cy + r * Math.sin(rad(from));
  const x2 = cx + r * Math.cos(rad(to));
  const y2 = cy + r * Math.sin(rad(to));
  const large = Math.abs(to - from) > 180 ? 1 : 0;
  const sweep = to > from ? 1 : 0;
  return `M${cx},${cy} L${r1(x1)},${r1(y1)} A${r},${r} 0 ${large} ${sweep} ${r1(x2)},${r1(y2)} Z`;
}

function Fan({
  cx,
  cy,
  r,
  from,
  to,
  opacity,
  layer,
}: {
  cx: number;
  cy: number;
  r: number;
  from: number;
  to: number;
  opacity?: number;
  layer: string;
}) {
  return <path className={layer} opacity={opacity} d={fanPath(cx, cy, r, from, to)} />;
}

// ring：给 w 为 evenodd 圆环（描边即形）；不给 w 为实心圆，可填纸色作负形
function Ring({
  cx,
  cy,
  r,
  w,
  fill,
  opacity,
  layer,
}: {
  cx: number;
  cy: number;
  r: number;
  w?: number;
  fill?: string;
  opacity?: number;
  layer: string;
}) {
  if (!w) {
    return <circle className={layer} opacity={opacity} cx={cx} cy={cy} r={r} fill={fill} />;
  }
  const arc = (rr: number) =>
    `M${r1(cx - rr)},${cy} a${r1(rr)},${r1(rr)} 0 1,0 ${r1(2 * rr)},0 a${r1(rr)},${r1(rr)} 0 1,0 ${r1(-2 * rr)},0 Z`;
  return (
    <path
      className={layer}
      opacity={opacity}
      fillRule="evenodd"
      d={`${arc(r + w / 2)} ${arc(r - w / 2)}`}
    />
  );
}

// podium：矩形柱＋可选梯形檐（台/阙）
function Podium({
  x,
  top,
  bottom,
  w,
  eaveW,
  eaveH = 9,
  layer,
}: {
  x: number;
  top: number;
  bottom: number;
  w: number;
  eaveW?: number;
  eaveH?: number;
  layer: string;
}) {
  const col = <rect x={r1(x - w / 2)} y={top} width={w} height={bottom - top} />;
  if (!eaveW) return <g className={layer}>{col}</g>;
  const tw = eaveW * 0.7;
  return (
    <g className={layer}>
      <polygon
        points={`${r1(x - eaveW / 2)},${top} ${r1(x + eaveW / 2)},${top} ${r1(x + tw / 2)},${top - eaveH} ${r1(x - tw / 2)},${top - eaveH}`}
      />
      {col}
    </g>
  );
}

// zigzag：底边三角齿列，齿尖朝上，齿根可越下缘出血
function Zigzag({
  y,
  toothH,
  toothW,
  opacity,
  layer,
}: {
  y: number;
  toothH: number;
  toothW: number;
  opacity?: number;
  layer: string;
}) {
  const base = y + toothH;
  const pts: string[] = [`${-toothW},${base}`];
  for (let x = -toothW / 2; x < 300 + toothW; x += toothW) {
    pts.push(`${r1(x)},${y}`, `${r1(x + toothW / 2)},${base}`);
  }
  return <polygon className={layer} opacity={opacity} points={pts.join(' ')} />;
}

// mirror：沿 x=150 镜像复制一份子节点
function Mirror({ children }: { children: ReactNode }) {
  return <g transform="translate(300,0) scale(-1,1)">{children}</g>;
}

export default function EraMotif({ eraId }: { eraId: string }) {
  if (!hasEraMotif(eraId)) return null;
  return (
    <svg viewBox="0 0 300 300" preserveAspectRatio="xMidYMax slice" fill="currentColor" focusable="false">
      {eraId === 'xia' && (
        <>
          {/* 向上兜：大兜托三足，柔环套字作气口 */}
          <Ring layer={FAR} opacity={0.45} cx={150} cy={20} r={64} w={2.5} />
          <Taper layer={NEAR} pts={[[8, 300], [96, 214], [204, 214], [292, 300]]} widths={[56, 34, 34, 56]} />
          <Taper layer={FAR} opacity={0.45} pts={[[54, 286], [232, 232]]} widths={[12, 2]} />
          <Podium layer={NEAR} x={96} top={236} bottom={300} w={18} />
          <Podium layer={NEAR} x={150} top={236} bottom={300} w={18} />
          <Podium layer={NEAR} x={204} top={236} bottom={300} w={18} />
        </>
      )}
      {eraId === 'shang' && (
        <>
          {/* 中轴放射：镜像扇＋纸色双眼正负形＝兽面 */}
          <Fan layer={NEAR} cx={150} cy={150} r={168} from={-160} to={-20} />
          <Mirror>
            <Fan layer={NEAR} cx={150} cy={150} r={168} from={-160} to={-20} />
          </Mirror>
          <Ring layer={NEAR} cx={112} cy={120} r={26} fill="var(--paper)" />
          <Ring layer={NEAR} cx={188} cy={120} r={26} fill="var(--paper)" />
          <Zigzag layer={FAR} opacity={0.45} y={268} toothH={34} toothW={32} />
          <Podium layer={NEAR} x={64} top={180} bottom={300} w={14} />
          <Podium layer={NEAR} x={236} top={180} bottom={300} w={14} />
        </>
      )}
      {eraId === 'zhou' && (
        <>
          {/* 右上→左下横扫：带压城阙，车轮车辕沉左下 */}
          <Taper layer={NEAR} pts={[[306, 140], [-6, 272]]} widths={[46, 14]} />
          <Fan layer={FAR} opacity={0.45} cx={150} cy={300} r={220} from={200} to={340} />
          <Podium layer={NEAR} x={58} top={246} bottom={300} w={16} eaveW={44} />
          <Podium layer={NEAR} x={118} top={228} bottom={300} w={18} eaveW={52} />
          <Podium layer={NEAR} x={188} top={256} bottom={300} w={14} eaveW={38} />
          <Ring layer={FAR} opacity={0.45} cx={44} cy={262} r={30} w={7} />
          <Taper layer={FAR} opacity={0.45} pts={[[74, 262], [238, 214]]} widths={[5, 2]} />
        </>
      )}
    </svg>
  );
}
