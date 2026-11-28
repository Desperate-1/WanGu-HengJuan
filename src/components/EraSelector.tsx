// 朝代选择页 · 2D 梯形卷轴沙盘（第十六轮：小件让出题签净空，背景占位卡并入统一浮现动画）。
// 相机在正前方微微俯视一张倾斜桌面：
//   .ps            纯 2D 容器（fixed 全屏、overflow hidden），宣纸底 + 墨雾氛围
//   ├ .ps-desk     梯形宣纸底座（clip-path CSS 定值，几何恒定，只做淡入）
//   └ .ps-stage    纯 2D 舞台（全屏左右各留 5%），纸片绝不翻转、无 preserve-3d 链
//     └ 阶段层     AnimatePresence mode="wait" 按 phaseId 整层换（主角已彻底移除）
//       └ .ps-slot left/bottom/z 定值 + scale(景深)（CSS 纯 scale，无任何扭曲）
//         └ .ps-piece framer 只动画 opacity/y；三类纸片（建筑/文物/背景装饰卡）
//           全部挂同一套 variants，无一静态渲染、无一跳帧闪现
//
// 景深规则：右下离镜头最近（scale 最大）、左上最远（scale 最小）。
// 层序：背景装饰卡 z5 < 建筑 z10–30 < 文物 z35；小件散置大件缝隙/下方空地/画面边缘，
// 只压大件空白底边，绝不遮中央题签。坐标取 data/scene/data.ts 任务书定值。
// 入场 { opacity: 0, y: 20 } → { opacity: 1, y: 0 }，1.2s easeOut，staggerChildren 远先近后
// （背景卡 z5 最先浮现）；退场 { opacity: 0, y: 20 }，0.6s easeInOut 后卸载，新层重新错峰。
// 全程无 spring。悬停：建筑纸片上浮 y-8 / scale1.02 ＋ 梦幻金色描边（0 0 15px rgba(212,175,55,.4)），0.3s。
// UI 绝对隔离：上一阶段/下一页在所有容器之外，z-index 9999，默认 opacity 0.3、hover 0.8，宋体无边框。
//
// 内容（朝代名/主题色/阶段）同源 data/phases.ts 与 data/eras.ts；卡面读 /assets/cards/
// 三组即梦插画（大卡 / artifacts / bg），建筑图加载失败时回落 EraMotif 几何剪影。
import { useEffect, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion, type Variants } from 'framer-motion';
import { useGuide } from '../features/onboarding/GuideProvider';
import { eraById, type EraId, type EraGroupId } from '../data/eras';
import {
  PHASE_DATA, nextPhaseIndex, phaseThemeColor,
  type PhaseArtifact, type PhaseBuilding,
} from '../data/phases';
import {
  PIECE_SIZE, placeBuildings, placeArtifacts,
  BACKGROUND_SLOTS,
  type SceneSlot, type BuildingRole,
} from '../data/scene/data';
import OpenScrollButton from './OpenScrollButton';
import EraMotif from './EraMotif';
import { playCardHover, playPageTurn } from '../services/audio';

// 铁律：平缓沉稳——浮现 1.2s easeOut（任务书定值）、退场 0.6s easeInOut、整屏遮罩 0.7s、悬停 0.3s
const RISE = { duration: 1.2, ease: 'easeOut' as const };
const FOLD = { duration: 0.6, ease: 'easeInOut' as const };
const VEIL = { duration: 0.7, ease: 'easeInOut' as const };
const DESK = { duration: 0.9, ease: 'easeInOut' as const };
const HOVER = { duration: 0.3, ease: 'easeOut' as const };

// left/bottom 是底边左锚点百分比；景深倍率走 --slot-scale，由 .ps-slot 的 CSS 统一
// 合成纯 scale（× --ps-piece-scale 窄屏倍率）——framer 的内联 transform 只落在内层纸片，抢不到姿态。
const slotStyle = (slot: SceneSlot): CSSProperties => ({
  left: slot.left,
  bottom: slot.bottom,
  width: PIECE_SIZE.w,
  height: PIECE_SIZE.h,
  zIndex: slot.z,
  '--slot-scale': slot.scale,
} as CSSProperties);

// 建筑大纸片：整块即按钮。卡面是 public/assets/cards/<eraId>.webp（3:4、透明、单色 duotone）。
// 图按「宽度 100%、底边对齐」放进 .ps-art（inset 25% / overflow hidden），顶部那圈留空正好被画框裁掉。
// 图片加载失败（离线演示、路径写错）时回落到 EraMotif 的几何剪影，保证卡面不是一块空白。
function BuildingPiece({ item, slot, role, variants, onSelect, flashEraId }: {
  item: PhaseBuilding;
  slot: SceneSlot;
  role: BuildingRole;
  variants: Variants;
  onSelect: (era: PhaseBuilding['eraId']) => void;
  flashEraId?: EraId;
}) {
  const era = eraById(item.eraId);
  const [broken, setBroken] = useState(false);
  return (
    <div className="ps-slot" style={slotStyle(slot)} data-type="building" data-role={role} data-z={slot.z}>
      <motion.button
        type="button"
        variants={variants}
        whileHover={{ y: -8, scale: 1.02 }}
        whileFocus={{ y: -8, scale: 1.02 }}
        transition={HOVER}
        className="ps-piece ps-piece--building"
        style={{ '--piece-theme': era?.themeColor, filter: slot.blur ? `blur(${slot.blur}px)` : undefined } as CSSProperties}
        onClick={() => onSelect(item.eraId)}
        // F2 纸片悬停：仅桌面鼠标触发（触摸/键盘不响），限流在 playCardHover 内
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') playCardHover(); }}
        aria-label={`进入${item.name}卷`}
        data-era-id={item.eraId}
        data-flash={flashEraId === item.eraId ? '1' : undefined}
      >
        <span className="ps-art" aria-hidden="true">
          {broken ? (
            <EraMotif eraId={item.eraId} />
          ) : (
            <img
              className="ps-art-img"
              src={`/assets/cards/${item.eraId}.webp`}
              alt=""
              draggable={false}
              onError={() => setBroken(true)}
            />
          )}
        </span>
        <span className="ps-piece-name">{item.name}</span>
        <span className="ps-piece-time">{era?.timeline}</span>
        <span className="ps-piece-cta">点击入卷</span>
      </motion.button>
    </div>
  );
}

// 文物小纸片：纯装饰，不接事件。卡面是 public/assets/cards/artifacts/<id>.webp（3:4、透明）。
// 版式：物件贴在右侧、底边略沉；竖排名签与朱印固定在左侧，避让物件。
function ArtifactPiece({ item, slot, variants }: {
  item: PhaseArtifact;
  slot: SceneSlot;
  variants: Variants;
}) {
  return (
    <div className="ps-slot" style={slotStyle(slot)} data-type="artifact" data-z={slot.z} aria-hidden="true">
      <motion.div
        variants={variants}
        className="ps-piece ps-piece--artifact"
        data-img={item.img}
      >
        <img
          className="ps-artifact-img"
          src={`/assets/cards/artifacts/${item.id}.webp`}
          alt=""
          draggable={false}
        />
        <span className="ps-art-name">{item.name}</span>
        <span className="ps-art-seal" />
      </motion.div>
    </div>
  );
}

// 背景卡：z5、纯装饰。按当前阶段的 groupId 取同色系的装饰底图——左侧山、右侧云。
// 十张图由 bg_gen 预先生成（五阶段 × 山/云），换页即换图，不参与任何交互。
// 与建筑/文物共用同一套 variants，随层错峰浮现/退场，绝不静态闪现。
function BackgroundFrame({ slot, variants, groupId, side }: {
  slot: SceneSlot;
  variants: Variants;
  groupId: EraGroupId;
  side: 'hill' | 'cloud';
}) {
  return (
    <div className="ps-slot" style={slotStyle(slot)} data-type="background" data-z={slot.z} aria-hidden="true">
      <motion.div variants={variants} className="ps-piece ps-piece--background">
        <img
          className="ps-bg-img"
          src={`/assets/cards/bg/bg-${side}-${groupId}.webp`}
          alt=""
          draggable={false}
        />
      </motion.div>
    </div>
  );
}

// 主角立牌已彻底移除：舞台上只有建筑、文物与背景装饰卡三类——
// 三类纸片全部挂同一套 variants，参与同一套入场/退场动画，无任何静态闪现元素。

export default function EraSelector({ onSelect, onForge, phase, onPhaseChange, flashEraId, onOpenScroll }: {
  onSelect: (era: PhaseBuilding['eraId']) => void;
  onForge: () => void;
  phase: number;
  onPhaseChange: (index: number) => void;
  flashEraId?: EraId;
  onOpenScroll: () => void;
}) {
  const reduce = useReducedMotion();

  // 新手引导第 2 步（章节切换）：右下按钮或键盘 ←/→ 让 phase 真变化即算翻页成功，
  // Provider 据此推进到「上一阶段」步；引导未激活时是空操作
  const guide = useGuide();
  const notifyPhaseChange = guide.notifyPhaseChange;
  useEffect(() => { notifyPhaseChange(phase); }, [phase, notifyPhaseChange]);

  // 引导进行到沙盘任一 selector-* 步时：纸片三态全显（opacity 1、无位移、时长 0），
  // 换层退场立即完成、新层立刻可见——引导绝不早于入场动画，首步不空白、第 4 步能点到真卡。
  // 正常用户（无引导）保留原 1.2s 错峰入场。
  const guiding = typeof guide.step === 'string' && guide.step.startsWith('selector-');

  const current = PHASE_DATA[phase];
  const theme = phaseThemeColor(current);
  const buildings = current.items.filter((i): i is PhaseBuilding => i.type === 'building');
  const artifacts = current.items.filter((i): i is PhaseArtifact => i.type === 'artifact');
  const isLast = phase === PHASE_DATA.length - 1;

  // 三类纸片（背景装饰卡＋建筑＋文物）合流后按 z 升序：远的先浮现、近的后浮现
  // （背景卡 z5 打头），DOM 顺序即 staggerChildren 次序。层序仍由 slot 的 z-index
  // 决定（小件压大件空白底边），与渲染顺序互不干涉。
  const pieces = [
    ...BACKGROUND_SLOTS.map((s, i) => ({
      kind: 'background' as const,
      key: `bg-${i}`,
      slot: s,
      side: (i === 0 ? 'hill' : 'cloud') as 'hill' | 'cloud',
    })),
    ...placeBuildings(buildings).map((p) => ({ kind: 'building' as const, ...p })),
    ...placeArtifacts(artifacts, buildings.length).map((p) => ({ kind: 'artifact' as const, ...p })),
  ].sort((a, b) => a.slot.z - b.slot.z);

  const layerVariants: Variants = guiding
    ? {
        rise: { transition: { staggerChildren: 0, delayChildren: 0 } },
        fold: { transition: { staggerChildren: 0, delayChildren: 0, duration: 0 } },
      }
    : {
        rise: { transition: { staggerChildren: reduce ? 0 : 0.18, delayChildren: reduce ? 0 : 0.2 } },
        fold: { transition: { staggerChildren: reduce ? 0 : 0.05 } },
      };

  // 只动画 opacity/y：姿态（纯 scale）恒定在 slot 的 CSS 里，绝不翻转。
  // 三类纸片（含背景装饰卡）共享同一组 initial/animate，无一静态渲染、无一跳帧闪现。
  // 减弱动效时直接呈现，不做位移。引导期间三态全部 opacity:1、无 y、时长 0。
  const pieceVariants: Variants = guiding
    ? {
        flat: { opacity: 1, transition: { duration: 0 } },
        rise: { opacity: 1, transition: { duration: 0 } },
        fold: { opacity: 1, transition: { duration: 0 } },
      }
    : reduce
    ? {
        flat: { opacity: 1 },
        rise: { opacity: 1 },
        fold: { opacity: 1 },
      }
    : {
        flat: { opacity: 0, y: 20 },
        rise: { opacity: 1, y: 0, transition: RISE },
        fold: { opacity: 0, y: 20, transition: FOLD },
      };

  // 整屏退场用一片宣纸遮罩淡入盖住（叶子节点 opacity），根节点不动 opacity——
  // 底盘与纸片的几何在退场途中不被压扁。
  const rootVariants: Variants = { show: {}, hide: {} };
  const veilVariants: Variants = {
    show: { opacity: 0, transition: { duration: 0 } },
    hide: { opacity: 1, transition: reduce ? { duration: 0 } : VEIL },
  };

  // 两条入口（左上/右下按钮、←→ 键盘）共用 nextPhaseIndex 一处夹持；真翻页才响 0.35s 纸页声
  const go = (dir: 1 | -1) => {
    const next = nextPhaseIndex(phase, dir);
    if (next !== phase) playPageTurn(dir);
    onPhaseChange(next);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); go(1); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(-1); }
  };

  return (
    <motion.div
      className="ps"
      style={{ '--theme-color': theme } as CSSProperties}
      variants={rootVariants}
      initial="show"
      animate="show"
      exit="hide"
      onKeyDown={onKeyDown}
      tabIndex={0}
      aria-label="朝代桌面沙盘：点沙盘上建筑纸片进入该朝展馆，右下按钮或 → 走向下一阶段，左上按钮或 ← 回到上一阶段"
      data-phase={phase}
      data-phase-name={current.phaseName}
      data-theme={theme}
    >
      {/* 氛围底：drifting 墨雾 + 纸纹，纯装饰叶子，不参与透视 */}
      <div className="ps-ambient" aria-hidden="true">
        <span className="ps-mist ps-mist--a" />
        <span className="ps-mist ps-mist--b" />
        <span className="ps-grain" />
      </div>

      {/* 卷轴底盘：2D 梯形宣纸（clip-path CSS 定值），几何恒定，只做淡入 */}
      <motion.div
        className="ps-desk"
        data-testid="desk"
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={reduce ? { duration: 0 } : DESK}
      />

      {/* 2D 舞台：纯 2D，纸片统一纯 scale 景深姿态，散落互遮、小件不压题签 */}
      <div className="ps-stage">
        {/* 三类纸片按 phaseId 整层换——旧层向下淡出卸载后新层错峰浮现 */}
        <AnimatePresence mode="wait">
          <motion.div
            key={phase}
            className="ps-layer"
            variants={layerVariants}
            initial="flat"
            animate="rise"
            exit="fold"
          >
            {pieces.map((p) => {
              if (p.kind === 'background') {
                return (
                  <BackgroundFrame
                    key={p.key}
                    slot={p.slot}
                    variants={pieceVariants}
                    groupId={current.groupId}
                    side={p.side}
                  />
                );
              }
              if (p.kind === 'building') {
                return (
                  <BuildingPiece
                    key={p.item.eraId}
                    item={p.item}
                    slot={p.slot}
                    role={p.role}
                    variants={pieceVariants}
                    onSelect={onSelect}
                    flashEraId={flashEraId}
                  />
                );
              }
              return (
                <ArtifactPiece
                  key={p.item.id}
                  item={p.item}
                  slot={p.slot}
                  variants={pieceVariants}
                />
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* 退场遮罩：宣纸色淡入盖住整屏，根节点 opacity 恒为 1，底盘透视不被压扁 */}
      <motion.div className="ps-veil" variants={veilVariants} aria-hidden="true" />

      {/* 当前阶段题签：极淡，非交互，给一眼方位 */}
      <p className="ps-phase" aria-live="polite">{current.phaseName}</p>

      {/* UI 绝对隔离：所有容器之外，z-index 9999，永不被纸片遮挡。
          默认 opacity 0.3，hover 0.8 并吃当前阶段主题色，宋体无边框 */}
      {phase > 0 && (
        <button
          type="button"
          className="ps-nav ps-nav--prev"
          onClick={() => go(-1)}
          aria-label={`上一阶段：${PHASE_DATA[phase - 1].phaseName}`}
          data-nav="prev"
        >
          上一阶段 · {PHASE_DATA[phase - 1].phaseName}
        </button>
      )}
      {isLast ? (
        /* 明清（长卷最后一页）右下：「落笔第十二卷」——22–24px 宋体字距拉开，下面一条细金线，
           左侧一枚毛边小朱印（略旋转、不要红方框图），下方小字「以十一朝为材」，无硬边框；
           悬停文字上抬 2px、金线生长、周围一点墨晕 */
        <button
          type="button"
          className="ps-nav ps-nav--next ps-nav--forge"
          onClick={onForge}
          aria-label="落笔第十二卷：以十一朝为材，进入造物页"
          data-nav="forge"
        >
          <span className="ps-forge-tag">
            <svg className="ps-forge-seal" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
              <defs>
                <filter id="ps-forge-rough" x="-25%" y="-25%" width="150%" height="150%">
                  <feTurbulence type="fractalNoise" baseFrequency="0.5" numOctaves={2} seed={11} result="noise" />
                  <feDisplacementMap in="SourceGraphic" in2="noise" scale={1.4} xChannelSelector="R" yChannelSelector="G" />
                </filter>
              </defs>
              <g filter="url(#ps-forge-rough)" transform="rotate(-2.5 16 16)">
                <text x="16" y="23.5" textAnchor="middle" fontSize="19" fill="#B33A2F"
                  style={{ fontFamily: 'var(--font-serif)' }}>造</text>
              </g>
            </svg>
            <span className="ps-forge-main">落笔第十二卷</span>
          </span>
          <span className="ps-forge-sub" aria-hidden="true">以十一朝为材</span>
        </button>
      ) : (
        <button
          type="button"
          className="ps-nav ps-nav--next"
          onClick={() => go(1)}
          aria-label={`下一页：${PHASE_DATA[phase + 1].phaseName}`}
          data-nav="next"
        >
          下一页 · {PHASE_DATA[phase + 1].phaseName}
        </button>
      )}

      {/* 左下角「阅卷」入口：进独立阅卷页看收集长卷 */}
      <OpenScrollButton onClick={onOpenScroll} />
    </motion.div>
  );
}