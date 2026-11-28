// 第十二卷 · 制器尚象：独立造物页（stage=forge），不是长卷沙盘。
// 两阶段：造物（形→材→纹三栏选料＋三行释义）→ 题跋（三行可改字、落印锁稿）。
// 版面：整屏站点纸色底，中间一张纸（不贴边、不圆角、无标题，sr-only 供无障碍）；
// 桌面横版纸内左右分半（左图样、右造物/题跋，右栏内容整体左移 48px、纸的中线与左图不动），
// 手机竖版（图样在上、选项/题跋在下）。
// 按钮状态只认「锁稿态」（locked=题跋页且无草稿且有落印存档）：
//   锁稿：纸内左下「归卷」（回明清页）、右下「重新生成」、屏右下纸外「合卷」；
//   未锁稿（含重新生成后的再编辑）：左下「上一页」、右下「下一步」/「落印」、无「合卷」。
// 持久化走 services/forgeState（choices/name/题跋/seal/sealed/createdAt），刷新不丢。
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  FORGE_MATERIALS, FORGE_PATTERNS, FORGE_SHAPES,
  artifactName, choicesComplete, draftTiga, isRead, provenanceLabel,
  shapeById, materialById, patternById, type ForgeChoices, type Provenance,
} from '../../data/forge';
import {
  readForgeRecord, saveForgeRecord,
  type ForgeRecord,
} from '../../services/forgeState';
import { playChipTap, playSeal } from '../../services/audio';
import PatternArt, { ShapeSilhouette, MaterialBlot, PatternSwatch } from './PatternArt';

const FADE = { duration: 0.7, ease: 'easeInOut' as const };
// 选料后左图样 0.4s 淡入淡出 + 轻微纸面位移
const SWAP = { duration: 0.4, ease: 'easeInOut' as const };

export type ForgeEntry = 'craft' | 'colophon';

// 标注三枚锚点与三个留白位的折线（% 坐标点数组，相对图样画框）：形→左、材→右、纹→下
const ANNOT_LAYOUT = {
  shape: { dot: [40, 26], line: [[40, 26], [25, 26], [25, 29], [24, 29]] },
  material: { dot: [52, 52], line: [[52, 52], [68, 52], [68, 20], [74, 20]] },
  pattern: { dot: [44, 40], line: [[44, 40], [66, 40], [66, 82], [62, 82]] },
} as const;

// 题跋三行小标题（任务书定值：来源／器名／落款，不可删行、可改字）
const TIGA_META = [
  { title: '来源', key: 'src' },
  { title: '器名', key: 'name' },
  { title: '落款', key: 'sign' },
] as const;

// 图样画框比例（viewBox 216×270）：左半内接最大画框，标注 % 坐标因此与器身精确对齐
const FRAME_RATIO = 216 / 270;

export default function ForgePage({ entry, visited, onBack, onCombine }: {
  entry: ForgeEntry | null;
  visited: Record<string, string>;
  onBack: () => void;
  onCombine: () => void;
}) {
  const [rec, setRec] = useState<ForgeRecord>(() => {
    const r = readForgeRecord();
    // 从阅卷第 12 格（已落印）点回题跋：按规格呈只读锁稿，弃掉上一次未落印就离开的残稿
    return entry === 'colophon' && r.sealed ? { ...r, draft: null } : r;
  });
  const [stage, setStage] = useState<'craft' | 'colophon'>(() => {
    if (entry) return entry;
    return rec.sealed ? 'colophon' : 'craft';
  });
  const [annotVisible, setAnnotVisible] = useState(true);
  const reduceMotion = useReducedMotion();

  // 左半画框：ResizeObserver 量出内接 216:270 的最大矩形（图样放大由 viewBox 收紧完成，位置不变）
  const fitRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = fitRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      let w = width;
      let h = w / FRAME_RATIO;
      if (h > height) { h = height; w = h * FRAME_RATIO; }
      setFrame({ w: Math.floor(w), h: Math.floor(h) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => { saveForgeRecord(rec); }, [rec]);

  const { shape, material, pattern } = rec.choices;
  const sealed = rec.sealed;
  const draft = rec.draft;
  const complete = choicesComplete(rec.choices);
  // 锁稿态：题跋页、无草稿、有落印存档——「归卷/重新生成/合卷」只在此态出现；
  // 重新生成后的再编辑（旧版存档仍在）不算锁稿，左下回到「上一页」、合卷收起。
  const locked = stage === 'colophon' && draft === null && sealed !== null;

  const choose = (patch: Partial<ForgeChoices>) => {
    playChipTap();
    setRec((r) => ({
      ...r,
      choices: { ...r.choices, ...patch },
      createdAt: r.createdAt ?? new Date().toISOString(),
    }));
  };

  // 造物 →「下一步」：按当前选择生成（或复用未落印的）草稿题跋
  const toColophon = () => {
    if (!complete) return;
    setAnnotVisible(true);
    setRec((r) => ({ ...r, draft: r.draft ?? draftTiga(r.choices, visited) }));
    setStage('colophon');
  };

  // 题跋 →「上一页」／锁稿「重新生成」：三样保留、草稿清空；再点「下一步」按当前选择重新生成
  const toCraft = () => {
    setRec((r) => ({ ...r, draft: null }));
    setStage('craft');
  };

  const editLine = (i: number, value: string) => {
    setRec((r) => {
      if (!r.draft) return r;
      const next: [string, string, string] = [...r.draft] as [string, string, string];
      next[i] = value;
      return { ...r, draft: next };
    });
  };

  const canSeal = draft !== null && draft.every((line) => line.trim() !== '');

  const doSeal = () => {
    if (!draft) return;
    const { shape: s, material: m, pattern: p } = rec.choices;
    if (!s || !m || !p) return;
    playSeal();
    setRec((r) => ({
      ...r,
      draft: null,
      sealed: {
        name: artifactName(m, p, s),
        tiga: draft,
        seal: shapeById(s).seal,
        sealedAt: new Date().toISOString(),
      },
    }));
  };

  const tiga = draft ?? sealed?.tiga ?? null;
  const sealChars = locked ? sealed?.seal ?? null : null;

  // 题跋标注：三处出处按 visited 判灰（未阅 #8C8A82）/金（已阅 #C5A059）
  const annots = useMemo(() => {
    if (!shape || !material || !pattern) return null;
    return [
      { key: 'shape' as const, label: '形', p: shapeById(shape) },
      { key: 'material' as const, label: '材', p: materialById(material) },
      { key: 'pattern' as const, label: '纹', p: patternById(pattern) },
    ];
  }, [shape, material, pattern]);

  const artKey = `${shape ?? '-'}|${material ?? '-'}|${pattern ?? '-'}`;

  return (
    <motion.div
      className="fg"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={FADE}
      data-stage="forge"
      data-sealed={sealed ? '1' : undefined}
      data-locked={locked ? '1' : undefined}
    >
      <h1 className="sr-only">第十二卷 · 制器尚象</h1>

      <div className="fg-paper">
        {/* 左半：图样。未选形＝干净纸面（不加墨晕/底色/网格）；选形后色块直接落定 */}
        <div className="fg-left">
          <div className="fg-left-fit" ref={fitRef}>
            <div className="fg-art-frame" style={{ width: frame.w || undefined, height: frame.h || undefined }}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={artKey}
                  className="fg-art-wrap"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={SWAP}
                >
                  <PatternArt shape={shape} material={material} pattern={pattern} seal={sealChars} />
                </motion.div>
              </AnimatePresence>

              {/* 题跋阶段：三框自动错峰渐显（0.25s 一个），折线一起画出；小点只做锚点，不是按钮 */}
              {stage === 'colophon' && annotVisible && annots && (
                <AnnotationLayer visited={visited} annots={annots} frame={frame} reduce={!!reduceMotion} />
              )}
            </div>
          </div>

          {/* 左半右上：四字无框小按钮，仅题跋阶段 */}
          {stage === 'colophon' && (
            <button
              type="button"
              className="fg-annot-toggle"
              onClick={() => setAnnotVisible((v) => !v)}
              aria-label={annotVisible ? '隐藏标注：收起图样上的出处锚点与标注框' : '显示标注：恢复图样上的出处标注'}
            >
              {annotVisible ? '隐藏标注' : '显示标注'}
            </button>
          )}
        </div>

        {/* 右半：造物（标题＋形材纹三栏＋三行释义）或卷尾题跋；内容整体左移 48px（CSS） */}
        <div className="fg-right">
          <div className="fg-right-inner">
            {stage === 'craft' && (
              <div className="fg-craft">
                <div className="fg-craft-top">
                  {/* 标题：右半顶部左对齐，与形/材/纹三行左边缘对齐；副标同基线 */}
                  <div className="fg-head">
                    <h2 className="fg-title">制器尚象</h2>
                    <span className="fg-subtitle">亲手制作一件属于你的器物</span>
                  </div>

                  <div className="fg-rows">
                    <ForgeRow label="形">
                      {FORGE_SHAPES.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className="fg-chip fg-chip--shape"
                          data-on={shape === s.id ? '1' : undefined}
                          aria-pressed={shape === s.id}
                          aria-label={`形：${s.name}`}
                          title={s.name}
                          onClick={() => choose({ shape: s.id })}
                        >
                          {/* 48px 小剪影：与图样同一份色块数据，单色平涂 */}
                          <span className="fg-chip-face" aria-hidden="true">
                            <ShapeSilhouette id={s.id} />
                          </span>
                          <span className="fg-chip-name">{s.name}</span>
                        </button>
                      ))}
                    </ForgeRow>

                    <ForgeRow label="材">
                      {FORGE_MATERIALS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className="fg-chip fg-chip--material"
                          data-on={material === m.id ? '1' : undefined}
                          aria-pressed={material === m.id}
                          aria-label={`材：${m.name}`}
                          title={m.name}
                          onClick={() => choose({ material: m.id })}
                        >
                          {/* 28px 不规则色斑：只改颜色＋极细颗粒，无可读纹样 */}
                          <span className="fg-chip-face" aria-hidden="true">
                            <MaterialBlot id={m.id} />
                          </span>
                          <span className="fg-chip-name">{m.name}</span>
                        </button>
                      ))}
                    </ForgeRow>

                    <ForgeRow label="纹">
                      {FORGE_PATTERNS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className="fg-chip fg-chip--pattern"
                          data-on={pattern === p.id ? '1' : undefined}
                          aria-pressed={pattern === p.id}
                          aria-label={`纹：${p.name}`}
                          title={p.name}
                          onClick={() => choose({ pattern: p.id })}
                        >
                          {/* 28px 纹样小样：与图样同一份纹样单元（不是单字图标） */}
                          <span className="fg-chip-face" aria-hidden="true">
                            <PatternSwatch id={p.id} />
                          </span>
                          <span className="fg-chip-name">{p.name}</span>
                        </button>
                      ))}
                    </ForgeRow>
                  </div>
                </div>

                <div className="fg-craft-gap" aria-hidden="true" />

                {/* 下部 30%：三行释义。未选＝完全空白；选中慢慢淡入（0.6s＋4px 上浮），换选项淡换；
                    预留两行高度不跳版；行前 3px 朱点＋6px 空心圈，悬挂在左缘外与上方三行对齐 */}
                <div className="fg-gloss">
                  <GlossLine text={shape ? shapeById(shape).gloss : null} />
                  <GlossLine text={material ? materialById(material).gloss : null} />
                  <GlossLine text={pattern ? patternById(pattern).gloss : null} />
                </div>
              </div>
            )}

            {stage === 'colophon' && tiga && (
              /* 卷尾题跋：一栏，从靠近中缝处起，栏宽约右半 68%，左对齐、右侧留白，不要表单感。
                 每行：小标题（来源/器名/落款，赭石金、字距 0.16em）→ 正文 → 行间 1px 细线分隔。 */
              <div className="fg-colophon">
                <p className="fg-colophon-cap">卷尾题跋</p>
                {tiga.map((line, i) => (
                  <div key={TIGA_META[i].key} className={`fg-tiga-row fg-tiga-row--${TIGA_META[i].key}`}>
                    <p className="fg-tiga-head">{TIGA_META[i].title}</p>
                    {locked ? (
                      <p className="fg-tiga-line fg-tiga-line--locked">{line}</p>
                    ) : (
                      <label className="fg-tiga-field">
                        <span className="sr-only">题跋第{'一二三'[i]}行 · {TIGA_META[i].title}</span>
                        <input
                          type="text"
                          value={line}
                          onChange={(e) => editLine(i, e.target.value)}
                          aria-label={TIGA_META[i].title}
                        />
                      </label>
                    )}
                    {i < 2 && <div className="fg-tiga-sep" aria-hidden="true" />}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 纸内左下：锁稿「归卷」（回明清页）；未锁稿「上一页」（题跋回造物、造物回长卷） */}
        <button
          type="button"
          className="fg-btn fg-btn--left"
          onClick={locked ? onBack : stage === 'colophon' ? toCraft : onBack}
          aria-label={locked ? '归卷：回到明清长卷页' : stage === 'colophon' ? '上一页：回到造物' : '上一页：回到长卷'}
        >
          {locked ? '归卷' : '上一页'}
        </button>

        {/* 纸内右下：造物「下一步」（三样齐了灰变低饱和金）、题跋「落印」、锁稿「重新生成」 */}
        {stage === 'craft' && (
          <button
            type="button"
            className="fg-btn fg-btn--right"
            data-ready={complete ? '1' : undefined}
            disabled={!complete}
            onClick={toColophon}
            aria-label={complete ? '下一步：去题跋' : '下一步：形材纹三样选齐后可点'}
          >
            下一步
          </button>
        )}
        {stage === 'colophon' && (locked ? (
          <button type="button" className="fg-btn fg-btn--right" data-ready="1" onClick={toCraft} aria-label="重新生成：回造物改三样，旧版保留至新落印">
            重新生成
          </button>
        ) : (
          <button
            type="button"
            className="fg-btn fg-btn--right"
            data-ready={canSeal ? '1' : undefined}
            disabled={!canSeal}
            onClick={doSeal}
            aria-label={canSeal ? '落印：钤朱红款印，锁稿' : '落印：三行题跋都非空后可点'}
          >
            落印
          </button>
        ))}
      </div>

      {/* 屏幕右下、纸外：合卷＋细金线，仅锁稿态出现，去旧 FuturePage */}
      <AnimatePresence>
        {locked && (
          <motion.button
            type="button"
            className="fg-combine"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={FADE}
            onClick={onCombine}
            aria-label="合卷：进入卷终页"
          >
            合卷
          </motion.button>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// 标注层子组件：抽出来是为了「隐藏/显示标注」重挂载时「一线画出」入场能重播。
// 折线用原生 polyline＋JS 算出的精确折线长 L 做 dasharray「L L」＋dashoffset 过渡，
// 不再让 framer 碰 pathLength——非等比缩放下它收尾残留的 1px dash 会渲染成 50% 虚线。
function AnnotationLayer({ visited, annots, frame, reduce }: {
  visited: Record<string, string>;
  annots: { key: keyof typeof ANNOT_LAYOUT; label: string; p: Provenance }[];
  frame: { w: number; h: number };
  reduce: boolean;
}) {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  if (frame.w <= 0 || frame.h <= 0) return null; // ResizeObserver 首帧是 0×0
  return (
    <div className="fg-annot-layer">
      <svg className="fg-annot-lines" viewBox={`0 0 ${frame.w} ${frame.h}`} aria-hidden="true">
        {annots.map((a, i) => {
          const pts = ANNOT_LAYOUT[a.key].line.map(([x, y]) => [(x / 100) * frame.w, (y / 100) * frame.h]);
          let L = 0;
          for (let j = 1; j < pts.length; j++) L += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
          return (
            <polyline
              key={a.key}
              points={pts.map((p) => p.join(',')).join(' ')}
              fill="none"
              strokeWidth={1}
              strokeLinejoin="round"
              stroke={isRead(a.p.era, visited) ? '#C5A059' : '#8C8A82'}
              opacity={0.65}
              style={{
                strokeDasharray: `${L} ${L}`,
                strokeDashoffset: reduce ? 0 : drawn ? 0 : L,
                transition: reduce ? 'none' : `stroke-dashoffset .45s ease-out ${i * 0.25}s`,
              }}
            />
          );
        })}
      </svg>
      {annots.map((a, i) => {
        const read = isRead(a.p.era, visited);
        const [dx, dy] = ANNOT_LAYOUT[a.key].dot;
        return (
          <span key={a.key}>
            <span
              className="fg-annot-dot"
              style={{ left: `${dx}%`, top: `${dy}%`, '--dot-color': read ? '#C5A059' : '#8C8A82' } as CSSProperties}
              aria-hidden="true"
            />
            <motion.div
              className={`fg-annot-box fg-annot-box--${a.key}`}
              data-read={read ? '1' : undefined}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45, delay: i * 0.25, ease: 'easeOut' }}
            >
              <span className="fg-annot-src">
                {a.label}：{provenanceLabel(a.p, visited)}
              </span>
              <span className="fg-annot-note">{a.p.note}</span>
            </motion.div>
          </span>
        );
      })}
    </div>
  );
}

function ForgeRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="fg-row">
      <span className="fg-row-label" aria-hidden="true">{label}</span>
      <div className="fg-row-chips" role="group" aria-label={`选${label}`}>
        {children}
      </div>
    </div>
  );
}

// 释义一行：预留两行高度；选中文案 0.6s 淡入＋4px 上浮，换选项淡换（退场更快）
function GlossLine({ text }: { text: string | null }) {
  return (
    <div className="fg-gloss-line">
      <AnimatePresence mode="wait" initial={false}>
        {text && (
          <motion.p
            key={text}
            className="fg-gloss-text"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
          >
            <span className="fg-gloss-mark" aria-hidden="true">
              <i className="fg-gloss-dot" />
              <i className="fg-gloss-ring" />
            </span>
            {text}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}