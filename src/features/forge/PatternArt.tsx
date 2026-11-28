// 第十二卷图样画芯：纯 2D SVG 平面构成——每器 3–4 块平涂几何色块「搭」出可辨认的鼎/壶/瓶/盏/灯/钟，
// 块与块可重叠、可留白（最多 0.5–1px 错位作构成手法）；只用 1px 墨线勾关键结构，可断、可少，不做完整外轮廓。
// 无渐变、无高光、无阴影、无墨晕、无纸纹；构图略偏左、留白多，七分像器、三分像图。
// 材质只改颜色＋极细表面颗粒/明度（1px 级散点，裁切进器身，无任何可读纹样）；
// 纹样按形固定槽位自动落位：等比缩放、重复次数取整、不拉伸不歪斜，单色 40–60% 透明度、留白不铺满。
// 款印：落印后图样右下角两字竖排朱文小印——SiyinSong＋SVG 毛边滤镜（feTurbulence+feDisplacementMap），
// 略旋转 1.5°、朱砂 #B33A2F、透明度 88%、multiply；不要厚边/纯白字/大红块/完美直角。
// thumb 模式供阅卷第十二格缩略图用（同一枚小印）。
import { useId } from 'react';
import {
  shapeById, materialById, patternById, FORGE_MATERIALS,
  type GrainId, type MaterialId, type PatternId, type ShapeId,
} from '../../data/forge';

// 未选材质时的中性墨色三阶（形已选、材未选：器物以素墨呈现）
const NEUTRAL = { base: '#8B8578', deep: '#5E594F', pale: '#B7B1A3' };

export interface Palette { base: string; deep: string; pale: string; }

export function paletteOf(material: MaterialId | null): Palette {
  if (!material) return NEUTRAL;
  const m = FORGE_MATERIALS.find((x) => x.id === material);
  return m ? { base: m.base, deep: m.deep, pale: m.pale } : NEUTRAL;
}

// 站点色：金（一点金）与朱砂（款印），平涂、不进材质三阶
const GOLD = '#C5A059';
const CINNABAR = '#B33A2F';
const INK = '#33302B';

type Tone = 'base' | 'deep' | 'pale' | 'gold';

interface Vessel {
  // 3–4 块平涂几何色块（同色块合并为一条 path 的多个子路径）
  blocks: { d: string; tone: Tone }[];
  // 1px 墨线：只勾关键结构，可断（每器一两条短段）
  lines: string[];
  // 剪影裁切框（造物「形」栏 48px 小剪影用）：[x, y, w, h]
  box: [number, number, number, number];
}

// 六形构成（0 0 240 300 画布，器身略偏左，右侧留白给款印）
export const VESSELS: Record<ShapeId, Vessel> = {
  ding: {
    blocks: [
      // 深阶：双耳＋口沿＋三足（一色一块）
      { tone: 'deep', d: 'M74 74 h12 v20 h-12 Z M122 74 h12 v20 h-12 Z M64 92 h80 v13 h-80 Z M76 160 h11 l-5 36 h-11 Z M99 160 h11 v36 h-11 Z M121 160 h11 l5 36 h-11 Z' },
      // 主阶：梯形腹
      { tone: 'base', d: 'M66 105 h76 l-7 55 h-62 Z' },
      // 浅阶：腹左一面板（与主阶留 1px 白缝，构成手法）
      { tone: 'pale', d: 'M67 106 L86 106 L84 159 L74 159 Z' },
      // 一点金：口沿小方
      { tone: 'gold', d: 'M100 95 h9 v6 h-9 Z' },
    ],
    lines: ['M65 107.5 h36', 'M110 107.5 h33'],
    box: [60, 70, 92, 130],
  },
  hu: {
    blocks: [
      // 深阶：提梁＋盖＋颈＋足
      { tone: 'deep', d: 'M84 92 q20 -30 40 0 l-8 5 q-12 -18 -24 0 Z M94 84 h20 v8 h-20 Z M98 94 h12 v14 h-12 Z M86 196 h36 v12 h-36 Z' },
      // 主阶：折面腹
      { tone: 'base', d: 'M78 108 L130 108 L142 142 L124 196 L84 196 L66 142 Z' },
      // 浅阶：腹左折面
      { tone: 'pale', d: 'M79 109 L96 109 L90 195 L84 195 L67 142 Z' },
      { tone: 'gold', d: 'M100 124 h10 v5 h-10 Z' },
    ],
    lines: ['M80 110.5 h22', 'M112 110.5 h16'],
    box: [62, 58, 86, 154],
  },
  ping: {
    blocks: [
      // 深阶：莲瓣撇口＋足
      { tone: 'deep', d: 'M84 68 L124 68 L114 86 L94 86 Z M90 202 h28 v10 h-28 Z' },
      // 主阶：颈连折面腹
      { tone: 'base', d: 'M98 86 L110 86 L110 122 L130 154 L124 202 L84 202 L78 154 L98 122 Z' },
      // 浅阶：腹左折面
      { tone: 'pale', d: 'M98 123 L104 123 L96 201 L85 201 L79 154 Z' },
      { tone: 'gold', d: 'M96 119 h16 v3.5 h-16 Z' },
    ],
    lines: ['M86 70.5 h16', 'M108 70.5 h14'],
    box: [74, 64, 62, 152],
  },
  zhan: {
    blocks: [
      // 主阶：撇口斜腹
      { tone: 'base', d: 'M60 116 L148 116 L126 166 L82 166 Z' },
      // 深阶：圈足＋托
      { tone: 'deep', d: 'M96 166 h16 v14 h-16 Z M82 180 h44 v9 h-44 Z' },
      // 浅阶：腹左折面
      { tone: 'pale', d: 'M61 117 L84 117 L94 165 L83 165 Z' },
      { tone: 'gold', d: 'M128 118 h7 v5 h-7 Z' },
    ],
    lines: ['M62 118.5 h40', 'M112 118.5 h34'],
    box: [56, 112, 96, 81],
  },
  // 长信灯：宫女执灯——灯罩＋举臂宽袖（烟道）＋跪坐身＋座，四块搭出可辨认剪影
  deng: {
    blocks: [
      // 深阶：灯顶＋举臂宽袖＋首＋座
      { tone: 'deep', d: 'M66 74 L106 74 L97 61 L75 61 Z M102 70 L118 76 L126 118 L112 122 L106 84 Z M98 110 h13 v14 h-13 Z M82 198 h60 v10 h-60 Z' },
      // 主阶：灯体＋跪坐身
      { tone: 'base', d: 'M68 74 L104 74 L108 110 L64 110 Z M94 122 L130 122 L138 198 L86 198 Z' },
      // 浅阶：身左一面板
      { tone: 'pale', d: 'M95 123 L106 123 L100 197 L87 197 Z' },
      // 一点金：灯炷
      { tone: 'gold', d: 'M82 78 h8 v7 h-8 Z' },
    ],
    lines: ['M68 76.5 h14', 'M90 76.5 h12'],
    box: [60, 57, 84, 155],
  },
  zhong: {
    blocks: [
      // 深阶：悬钮＋舞
      { tone: 'deep', d: 'M98 62 h12 v14 h-12 Z M84 76 h40 v11 h-40 Z' },
      // 主阶：合瓦钟体（下阔）
      { tone: 'base', d: 'M88 87 L120 87 L133 192 L75 192 Z' },
      // 浅阶：右侧一竖面板（钟脊）
      { tone: 'pale', d: 'M110 88 L119 88 L132 191 L120 191 Z' },
      // 一点金：两枚
      { tone: 'gold', d: 'M93 118 h5 v5 h-5 Z M93 134 h5 v5 h-5 Z' },
    ],
    lines: ['M78 190 h28', 'M112 190 h18'],
    box: [71, 58, 66, 138],
  },
};

// 颗粒区（极细表面颗粒/明度落在这里，裁切进器身）
const GRAIN_ZONE: Record<ShapeId, [number, number, number, number]> = {
  ding: [70, 108, 66, 50],
  hu: [70, 112, 66, 82],
  ping: [80, 126, 48, 74],
  zhan: [64, 118, 80, 46],
  deng: [88, 126, 46, 70],
  zhong: [78, 90, 52, 100],
};

// 纹样固定槽位（按形设定，自动落位）：[x, y, w, h]；hu/ping 为腹部主区＋颈部窄带两槽
const PATTERN_SLOTS: Record<ShapeId, [number, number, number, number][]> = {
  ding: [[74, 112, 60, 13]],            // 口沿下横带
  hu: [[80, 124, 52, 54], [99, 97, 10, 8]],   // 腹部主区＋颈部窄带
  ping: [[84, 156, 40, 42], [99, 92, 10, 24]], // 腹部主区＋颈部窄带
  zhan: [[72, 124, 64, 22]],           // 外壁一周
  deng: [[70, 90, 32, 11]],            // 灯体横带
  zhong: [[86, 98, 36, 14]],           // 钟体篆带
};

const r1 = (n: number) => Math.round(n * 10) / 10;

// 确定性伪随机：同一颗粒在同一器物上永远长一个样（不闪烁、不随渲染漂移）
function seedRand(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// 材质颗粒：只做 1px 级散点/发丝线/明度微差，不构成任何可读纹样
const GRAIN_SPEC: Record<GrainId, { n: number; tone: 'deep' | 'pale'; opacity: number; kind: 'speck' | 'hair' | 'dash' | 'diamond' }> = {
  patina: { n: 14, tone: 'deep', opacity: 0.2, kind: 'speck' },
  crackle: { n: 6, tone: 'deep', opacity: 0.16, kind: 'hair' },
  mist: { n: 12, tone: 'pale', opacity: 0.5, kind: 'speck' },
  sand: { n: 22, tone: 'deep', opacity: 0.24, kind: 'speck' },
  wheel: { n: 8, tone: 'deep', opacity: 0.16, kind: 'dash' },
  glint: { n: 12, tone: 'pale', opacity: 0.5, kind: 'diamond' },
};

function Grain({ shape, grain, pal }: { shape: ShapeId; grain: GrainId; pal: Palette }) {
  const [x, y, w, h] = GRAIN_ZONE[shape];
  const spec = GRAIN_SPEC[grain];
  const rnd = seedRand(shape.length * 31 + grain.length * 7 + 11);
  const color = spec.tone === 'deep' ? pal.deep : pal.pale;
  const marks = [];
  for (let i = 0; i < spec.n; i++) {
    const px = r1(x + rnd() * w);
    const py = r1(y + rnd() * h);
    if (spec.kind === 'hair') {
      marks.push(<path key={i} d={`M${px} ${py} l${r1(3 - rnd() * 6)} ${r1(3 + rnd() * 4)}`} fill="none" stroke={color} strokeWidth={0.6} />);
    } else if (spec.kind === 'dash') {
      marks.push(<rect key={i} x={px} y={py} width={3} height={0.7} fill={color} />);
    } else if (spec.kind === 'diamond') {
      marks.push(<path key={i} d={`M${px} ${r1(py - 0.9)} l0.9 0.9 l-0.9 0.9 l-0.9 -0.9 Z`} fill={color} />);
    } else {
      marks.push(<rect key={i} x={px} y={py} width={1.3} height={1.3} fill={color} />);
    }
  }
  return <g aria-hidden="true" opacity={spec.opacity}>{marks}</g>;
}

// 七纹样单元（12×12 单位格）：线稿为主、平涂单色；素面不施纹
const MOTIFS: Record<Exclude<PatternId, 'sumian'>, { strokes: string[]; fills?: string[] }> = {
  // 云雷：方回旋
  yunlei: { strokes: ['M1.5 10.5 V1.5 H10.5 V10.5 H4.5 V4.5 H7.5 V7.5'] },
  // 窃曲：回旋曲线
  qiequ: { strokes: ['M1 10 C2 3 6 2 8 5 C10 8 11 8 11 10', 'M4 9 C4.5 6 6.5 5.5 7.5 7'] },
  // 莲瓣：层叠花瓣单元
  lianban: { strokes: ['M6 1.5 L10 8.5 C8 10.8 4 10.8 2 8.5 Z', 'M6 3.5 L6 9'] },
  // 缠枝：连续枝蔓＋菱花
  chanzhi: { strokes: ['M1 9 C3 3 5 3 6 6 C7 9 9 9 11 3'], fills: ['M6 4.2 l1.6 1.8 l-1.6 1.8 l-1.6 -1.8 Z'] },
  // 谷纹：谷粒凸起＋短尾
  guwen: { strokes: ['M8.6 6.1 C10 6.1 10.6 5 10.4 3.6'], fills: ['M6 3.5 l2.6 2.6 l-2.6 2.6 l-2.6 -2.6 Z'] },
  // 水波：连续波浪线
  shuibo: { strokes: ['M0 5 Q3 1.5 6 5 Q9 1.5 12 5', 'M0 10 Q3 6.5 6 10 Q9 6.5 12 10'] },
};

// 纹样落位：等比缩放到槽位、重复次数取整、居中留白，不拉伸不歪斜
function PatternBand({ slot, pattern, color }: {
  slot: [number, number, number, number];
  pattern: Exclude<PatternId, 'sumian'>;
  color: string;
}) {
  const [x, y, w, h] = slot;
  const pad = 1.5;
  const aw = w - pad * 2;
  const ah = h - pad * 2;
  const unit = 12;
  const scale = Math.min(ah, aw, 16) / unit;
  const cell = unit * scale;
  const gap = cell * 0.25;
  const pitch = cell + gap;
  const cols = Math.max(1, Math.floor((aw + gap) / pitch));
  const rows = Math.max(1, Math.floor((ah + gap) / pitch));
  const ox = x + (w - (cols * pitch - gap)) / 2;
  const oy = y + (h - (rows * pitch - gap)) / 2;
  const motif = MOTIFS[pattern];
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cells.push(
        <g key={`${r}-${c}`} transform={`translate(${r1(ox + c * pitch)} ${r1(oy + r * pitch)}) scale(${r1(scale * 100) / 100})`}>
          {motif.strokes.map((d, i) => (
            <path key={i} d={d} fill="none" stroke={color} strokeWidth={r1((1.1 / scale) * 100) / 100} />
          ))}
          {motif.fills?.map((d, i) => <path key={`f${i}`} d={d} fill={color} />)}
        </g>,
      );
    }
  }
  return <g aria-hidden="true" opacity={0.5}>{cells}</g>;
}

const toneFill = (tone: Tone, pal: Palette): string =>
  tone === 'base' ? pal.base : tone === 'deep' ? pal.deep : tone === 'pale' ? pal.pale : GOLD;

export default function PatternArt({ shape, material, pattern, seal, thumb }: {
  shape: ShapeId | null;
  material: MaterialId | null;
  pattern: PatternId | null;
  seal?: string | null;
  thumb?: boolean;
}) {
  const uid = useId();
  const pal = paletteOf(material);
  const mat = material ? materialById(material) : null;
  const vessel = shape ? VESSELS[shape] : null;
  const clipId = `fg-clip-${uid}`;

  return (
    <svg
      className="fg-art"
      viewBox="12 15 216 270"
      role="img"
      aria-label={
        shape
          ? `第十二卷图样：${mat ? mat.name : '素'}${pattern && pattern !== 'sumian' ? patternById(pattern).name : ''}${shapeById(shape).name}${seal ? `，已落「${seal}」款印` : ''}`
          : '第十二卷图样：空白纸面，待选形'
      }
    >
      <defs>
        {/* 毛边滤镜：款印专用（feTurbulence + feDisplacementMap），固定 seed 不闪烁 */}
        <filter id={`fg-seal-rough-${uid}`} x="-25%" y="-25%" width="150%" height="150%">
          <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves={2} seed={7} result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale={1.7} xChannelSelector="R" yChannelSelector="G" />
        </filter>
        {/* 器身裁切：颗粒与纹样只落在色块内，不洒到纸面 */}
        {vessel && (
          <clipPath id={clipId}>
            {vessel.blocks.map((b, i) => <path key={i} d={b.d} />)}
          </clipPath>
        )}
      </defs>

      {/* 未选形＝干净纸面：不打墨晕、不加底色、不加网格，靠右侧排版撑住画面 */}
      {vessel && (
        <g>
          {vessel.blocks.map((b, i) => (
            <path key={i} d={b.d} fill={toneFill(b.tone, pal)} />
          ))}
          {/* 1px 墨线：只勾关键结构，可断、可少 */}
          {vessel.lines.map((d, i) => (
            <path key={i} d={d} fill="none" stroke={INK} strokeWidth={1} opacity={0.55} />
          ))}
          <g clipPath={`url(#${clipId})`}>
            {mat && <Grain shape={shape!} grain={mat.grain} pal={pal} />}
            {pattern && pattern !== 'sumian' && PATTERN_SLOTS[shape!].map((slot, i) => (
              <PatternBand key={i} slot={slot} pattern={pattern} color={pal.deep} />
            ))}
          </g>
        </g>
      )}

      {/* 款印：右下角留白处两字竖排朱文小印，毛边、略旋转、multiply，不压器物 */}
      {seal && (
        <g
          className="fg-seal"
          aria-hidden="true"
          opacity={0.88}
          style={{ mixBlendMode: 'multiply' }}
          transform="rotate(1.5 186.5 247)"
        >
          <g filter={`url(#fg-seal-rough-${uid})`}>
            <rect x={thumb ? 178.5 : 177.5} y={thumb ? 230 : 228} width="18" height="38"
              fill="none" stroke={CINNABAR} strokeWidth={thumb ? 1.6 : 1.2} />
            <text x={thumb ? 187.5 : 186.5} y={thumb ? 247.5 : 245.5} textAnchor="middle" fontSize={thumb ? 14 : 13}
              fill={CINNABAR} style={{ fontFamily: 'var(--font-serif)' }}>{seal[0]}</text>
            <text x={thumb ? 187.5 : 186.5} y={thumb ? 263 : 261} textAnchor="middle" fontSize={thumb ? 14 : 13}
              fill={CINNABAR} style={{ fontFamily: 'var(--font-serif)' }}>{seal[1]}</text>
          </g>
        </g>
      )}
    </svg>
  );
}

// 造物「形」栏 48px 小剪影：同一份色块数据单色平涂（无墨线、无颗粒）
export function ShapeSilhouette({ id }: { id: ShapeId }) {
  const v = VESSELS[id];
  const [x, y, w, h] = v.box;
  return (
    <svg className="fg-silh" viewBox={`${x} ${y} ${w} ${h}`} aria-hidden="true" focusable="false">
      {v.blocks.filter((b) => b.tone !== 'gold').map((b, i) => (
        <path key={i} d={b.d} fill="currentColor" />
      ))}
    </svg>
  );
}

// 造物「材」栏 28px 不规则色斑：平涂底＋几粒极细颗粒（只改颜色/明度，无可读纹样）
export function MaterialBlot({ id }: { id: MaterialId }) {
  const m = materialById(id);
  const spec = GRAIN_SPEC[m.grain];
  const color = spec.tone === 'deep' ? m.deep : m.pale;
  const rnd = seedRand(id.length * 13 + 5);
  const dots = [];
  for (let i = 0; i < 6; i++) {
    dots.push(<rect key={i} x={r1(7 + rnd() * 14)} y={r1(6 + rnd() * 15)} width={1.4} height={1.4} fill={color} opacity={0.45} />);
  }
  return (
    <svg className="fg-blot" viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      {/* 不规则多角色斑：棱边不齐、非硬方块、非完美圆 */}
      <path d="M6 4 L17 2.5 L25 8 L26 18 L19 25.5 L8 24 L3 15 Z" fill={m.base} />
      {dots}
    </svg>
  );
}

// 造物「纹」栏 28px 纹样小样：同一份纹样单元的单色线稿（不是单字图标）；素面＝一枚净框
export function PatternSwatch({ id }: { id: PatternId }) {
  if (id === 'sumian') {
    return (
      <svg className="fg-swatch" viewBox="0 0 28 28" aria-hidden="true" focusable="false">
        <rect x="5" y="5" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={1} opacity={0.4} />
      </svg>
    );
  }
  const motif = MOTIFS[id];
  return (
    <svg className="fg-swatch" viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      <g transform="translate(4 4) scale(1.667)" opacity={0.85}>
        {motif.strokes.map((d, i) => (
          <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth={0.75} />
        ))}
        {motif.fills?.map((d, i) => <path key={`f${i}`} d={d} fill="currentColor" />)}
      </g>
    </svg>
  );
}