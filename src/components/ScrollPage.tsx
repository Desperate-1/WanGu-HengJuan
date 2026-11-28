// 独立「阅卷」页：一整屏宣纸分三行——夏商周／秦汉隋唐宋元明清／未来，行间两条极淡金线。
// 进过的朝代盖朱印，未阅是空白虚框。第三行「未来」即第十二格：
// 未开始「未定」朱印＋灰雾不可点；
// 有未落印草稿视觉仍「未定」、可点回造物；已落印出缩略图＋两字款印、点击回题跋（只读）。
// 第十二格不计入「已阅 N/十一」，旧 FuturePage 与十一朝「卷成」逻辑不动。
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { motion } from 'framer-motion';
import { ERA_DATA, ERA_ORDER, seedModelByEraArtifact, type EraId } from '../data/eras';
import {
  SCROLL_GROUPS, SCROLL_SEGMENTS, cnNumber, isScrollComplete, visitedCount,
} from '../data/scroll';
import { useProgressStore } from '../stores/progressStore';
import { useGuide } from '../features/onboarding/GuideProvider';
import type { ForgeSnapshot } from '../services/forgeState';
import type { ForgeEntry } from '../features/forge/ForgePage';
import PatternArt from '../features/forge/PatternArt';
import { playSeal } from '../services/audio';

const FADE = { duration: 0.7, ease: 'easeInOut' as const };

const DONE_SEAL_FRAME = 'M1 1h42v42H1z M6 6h32v32H6z M1 12h5V6h6 M43 12h-5V6h-6 M1 32h5v6h6 M43 32h-5v6h-6';

const firstReadDate = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export default function ScrollPage({ visited, phase, sealEraId, forge, onBack, onJumpEra, onSealDone, onOpenForge }: {
  visited: Record<string, string>;
  phase: number;
  sealEraId?: EraId;
  forge: ForgeSnapshot;
  onBack: () => void;
  onJumpEra: (era: EraId) => void;
  onSealDone: () => void;
  onOpenForge: (target: ForgeEntry) => void;
}) {
  const [dropEra, setDropEra] = useState<EraId | null>(null);
  const [replay, setReplay] = useState(0);
  const playedRef = useRef(false);

  // 引导第 10/11 步落在本页：去掉 0.7s 淡入（否则截图发白、金框量到半透明页）
  const guide = useGuide();
  const guideHere = guide.step === 'selector-scroll' || guide.step === 'scroll-progress';

  // 器物收集计数：每朝 4 件，按「看过」计——viewed 里记的是 seed id（爵/编钟等桥表四件）
  // 或朝代器物 id，两边任一命中即算，避免爵/编钟少算。「未来」格不计数。
  const viewed = useProgressStore((s) => s.viewed);
  const seenCount = (eraId: EraId): number =>
    ERA_DATA[eraId].artifacts.filter((a) => {
      const seedId = seedModelByEraArtifact[a.id];
      return Boolean(viewed[a.id] || (seedId && viewed[seedId]));
    }).length;
  const collected = ERA_ORDER.reduce((n, id) => n + seenCount(id), 0);

  // 挂载时一次性落印（ref 挡 StrictMode 双调用）；减弱动效只关动画，声音照放。
  useEffect(() => {
    if (sealEraId && visited[sealEraId] && !playedRef.current) {
      playedRef.current = true;
      setDropEra(sealEraId);
      playSeal();
      onSealDone();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const count = visitedCount(visited);
  const total = SCROLL_SEGMENTS.length;
  const done = isScrollComplete(visited);
  const currentGroupId = SCROLL_GROUPS[phase]?.groupId;

  const renderGroup = (g: (typeof SCROLL_GROUPS)[number]) => (
    <div key={g.groupId} className="sp-group">
      <span className="sp-group-name" data-current={currentGroupId === g.groupId ? '1' : undefined}>
        {g.name}
      </span>
      <div className="sp-cells">
        {g.segments.map((seg) => {
          const at = visited[seg.eraId];
          const date = at ? firstReadDate(at) : '';
          return (
            <button
              key={seg.eraId}
              type="button"
              className="sp-cell"
              style={{ '--theme-color': seg.themeColor } as CSSProperties}
              data-era-id={seg.eraId}
              data-visited={at ? '1' : undefined}
              disabled={!at}
              aria-disabled={!at}
              aria-label={at ? `进入${seg.name}卷 · 首阅 ${date}` : `${seg.name}卷 · 未阅`}
              onClick={at ? () => onJumpEra(seg.eraId) : undefined}
            >
              <span className="sp-cell-name">{seg.name}</span>
              {at && (
                <span className="sp-seal" data-drop={dropEra === seg.eraId ? '1' : undefined} aria-hidden="true">
                  <svg viewBox="0 0 48 48" focusable="false"><path d={seg.logo} /></svg>
                </span>
              )}
              {at && date && <span className="sp-date" aria-hidden="true">{date}</span>}
              <span className="sp-cell-count" aria-hidden="true">{seenCount(seg.eraId)}/4</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <motion.div
      className="sp"
      initial={guideHere ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={guideHere ? { duration: 0 } : FADE}
      aria-label="阅卷：已到访的朝代"
      data-visited-count={count}
    >
      <div className="sp-head">
        <button type="button" className="sp-back" onClick={onBack} aria-label="返回朝代画卷">
          <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
            <defs>
              <path id="sp-back-fret" d="M12 24V12h14v10h-8v-6h2" />
            </defs>
            <path className="sp-back-frame" d="M22 4h20l18 18v20L42 60H22L4 42V22z" />
            <path className="sp-back-frame sp-back-frame--inner" d="M25 9h14l16 16v14L39 55H25L9 39V25z" />
            <g className="sp-back-frets">
              <use href="#sp-back-fret" />
              <use href="#sp-back-fret" transform="rotate(90 32 32)" />
              <use href="#sp-back-fret" transform="rotate(180 32 32)" />
              <use href="#sp-back-fret" transform="rotate(270 32 32)" />
            </g>
            <text className="sp-back-glyph" x="32" y="42">返</text>
          </svg>
        </button>
        <h1 className="sp-title">阅卷</h1>
        <span className="sp-count">
          已阅 {cnNumber(count)} / {cnNumber(total)}
          <span className="sp-collect">已收集 {collected}/44</span>
        </span>
      </div>

      <div className="sp-stage">
        <div className="sp-sheet">
          <div className="sp-row">
            {SCROLL_GROUPS.slice(0, 1).map(renderGroup)}
          </div>
          <div className="sp-rule" aria-hidden="true" />
          <div className="sp-row">
            {SCROLL_GROUPS.slice(1).map(renderGroup)}
          </div>
          <div className="sp-rule" aria-hidden="true" />
          <div className="sp-row">
            {/* 第十二格：不计入「已阅 N/十一」 */}
            <div className="sp-group">
              <span className="sp-group-name">未来</span>
              <div className="sp-cells">
                {forge.sealed && forge.sealedInfo ? (
                  <button
                    type="button"
                    className="sp-cell sp-forge-cell"
                    data-forge="sealed"
                    onClick={() => onOpenForge('colophon')}
                    aria-label={`第十二卷 · ${forge.sealedInfo.name}：查看题跋（已落「${forge.sealedInfo.seal}」印）`}
                  >
                    <span className="sp-forge-thumb" aria-hidden="true">
                      <PatternArt
                        thumb
                        shape={forge.choices.shape}
                        material={forge.choices.material}
                        pattern={forge.choices.pattern}
                        seal={forge.sealedInfo.seal}
                      />
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="sp-cell sp-forge-cell"
                    data-forge={forge.started ? 'draft' : 'none'}
                    disabled={!forge.started}
                    aria-disabled={!forge.started}
                    onClick={forge.started ? () => onOpenForge('craft') : undefined}
                    aria-label={forge.started ? '第十二卷 · 有未落印草稿：回到造物页' : '第十二卷 · 未定'}
                  >
                    <span className="sp-forge-fog" aria-hidden="true" />
                    <span className="sp-forge-undone" aria-hidden="true">未定</span>
                  </button>
                )}
              </div>
            </div>
          </div>
          {done && (
            <div className="sp-colophon" key={replay}>
              <span className="sp-colophon-text">十一朝阅尽，卷成。</span>
              <button
                type="button"
                className="sp-done-seal"
                onClick={() => setReplay((r) => r + 1)}
                aria-label="卷成印：重放题跋"
              >
                <svg viewBox="0 0 44 44" aria-hidden="true" focusable="false"><path d={DONE_SEAL_FRAME} /></svg>
                <span aria-hidden="true">卷成</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}