// 五段式流程：开场帘幕（LandingPage）→ 画卷剧情过场（StoryTransition）→ 朝代立体书长卷（EraSelector）→ 主展馆（ArtifactView）；
// 长卷翻到尽头（明清）再向前，右下按钮「落笔第十二卷」拨入独立造物页（ForgePage，stage=forge）；
// 第十二卷落印后由「合卷」进入旧「卷终」页（FuturePage，内容不动），归卷即回长卷。
// stage 是唯一状态源；currentEra 由长卷选定后写入（具体朝代 id），展馆据此题签，形成可验证的数据闭环；
// 展馆的「返」字印把 stage 拨回 selector，来回同一条路，不留第二份状态。
// AnimatePresence mode="wait"：上一段退场动画跑完再挂载下一段，两屏不同时存在，指针事件不会互相抢。
import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import ArtifactView from './components/ArtifactView';
import EraSelector from './components/EraSelector';
import FuturePage from './components/FuturePage';
import LandingPage from './components/LandingPage';
import ScrollPage from './components/ScrollPage';
import StoryPrologue from './components/StoryPrologue';
import StoryTransition from './components/StoryTransition';
import ForgePage, { type ForgeEntry } from './features/forge/ForgePage';
import GuideProvider from './features/onboarding/GuideProvider';
import type { EraId } from './data/eras';
import { groupOf } from './data/eras';
import { phaseIndexOfEra, PHASE_COUNT, PHASE_DATA } from './data/phases';
import { readVisitedEras, saveVisitedEras } from './services/uiState';
import { readForgeSnapshot } from './services/forgeState';
import { isMuted, toggleMuted, playPaperRustle } from './services/audio';
import { setScene } from './services/soundscape';

type Stage = 'landing' | 'prologue' | 'story' | 'selector' | 'viewer' | 'future' | 'scroll' | 'forge';

// 铁律：0.5~0.8s、ease-in-out，段间切换不许有弹性感
const FADE = { duration: 0.7, ease: 'easeInOut' as const };

export default function App() {
  const [stage, setStage] = useState<Stage>('landing');
  const [currentEra, setCurrentEra] = useState<EraId>('xia');
  // 页码唯一状态源在 App：只在本次会话内存里记，不持久化——开场/刷新一律回第 1 页（夏商周）；
  // EraSelector 随 stage 卸载也不丢页，展馆返/造物归卷/阅卷返靠此 state 回原页。
  const [phase, setPhase] = useState<number>(0);
  // 归卷轻提示：记下刚从哪朝回来，长卷上该朝纸片淡亮一次（未来页返回不提示）。
  const [flashEraId, setFlashEraId] = useState<EraId | null>(null);
  // 收集进度：进过详情页即点亮；sealEraId 只记「本次入卷是首阅」，重访不落印。
  const [visitedEras, setVisitedEras] = useState(() => readVisitedEras());
  const [sealEraId, setSealEraId] = useState<EraId | null>(null);
  const markEraVisited = (era: EraId) => setVisitedEras(v => (v[era] ? v : { ...v, [era]: new Date().toISOString() }));
  // 第十二卷入口：selector「落笔」进来时 null（ForgePage 按存档自定 craft/colophon），阅卷第 12 格指定入口。
  const [forgeEntry, setForgeEntry] = useState<ForgeEntry | null>(null);
  // 全局静音：按钮渲染在 AnimatePresence 之外，不随 stage 卸载；状态持久化在 localStorage。
  const [audioMuted, setAudioMuted] = useState(isMuted);

  useEffect(() => {
    saveVisitedEras(visitedEras);
  }, [visitedEras]);

  // 声景统一在此驱动（幂等 setScene）：沙盘=PHASE_DATA[phase] 的 drone、展馆=朝代所属组的室内 ambience、
  // 其它 stage 静默。页面组件 unmount 里绝不 stop，避免切换瞬间断音。
  useEffect(() => {
    if (stage === 'selector') setScene({ groupId: PHASE_DATA[phase].groupId, mode: 'selector' });
    else if (stage === 'viewer') setScene({ groupId: groupOf(currentEra).id, mode: 'viewer' });
    else setScene(null);
  }, [stage, phase, currentEra]);

  const jumpEra = (era: EraId) => {
    setSealEraId(null);
    setCurrentEra(era);
    setPhase(phaseIndexOfEra(era));
    setStage('viewer');
  };

  const resetScroll = () => {
    setVisitedEras({});
    saveVisitedEras({});
    setPhase(0);
    setFlashEraId(null);
    setSealEraId(null);
  };

  return (
    <MotionConfig reducedMotion="user">
      {/* 首次新手引导：stage 交给 GuideProvider 判断当前页该落哪一步；?guide=off 或 wg-guide-done=1 全绕过 */}
      <GuideProvider stage={stage}>
      {/* 全局静音开关：右上角固定 44×44 热区、34px 喇叭字形（实心亮金体＋暗金描边/声波，无底无框；
          静音态 0.55 透明＋图标内斜杠）；事件全部 stopPropagation，
          免得点静音同时触发 Landing 开始 / Prologue 翻页等页面级监听 */}
      <button
        type="button"
        className={`wg-audio-toggle${audioMuted ? ' is-muted' : ''}`}
        aria-pressed={audioMuted}
        aria-label={audioMuted ? '取消静音' : '静音'}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); setAudioMuted(toggleMuted()); }}
      >
        <svg className="wg-audio-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path className="wg-audio-body" d="M3.6 9.4h3.1L11.6 5.6v12.8L6.7 14.6H3.6z" />
          <path className="wg-audio-wave" d="M14.8 8.7a4.7 4.7 0 0 1 0 6.6" />
          <path className="wg-audio-wave" d="M17.4 6.2a8.2 8.2 0 0 1 0 11.6" />
          <path className="wg-audio-slash" d="M5.2 18.8 18.8 5.2" />
        </svg>
      </button>
      <AnimatePresence mode="wait">
        {stage === 'landing' && <LandingPage key="landing" onStart={() => setStage('prologue')} />}

        {stage === 'prologue' && <StoryPrologue key="prologue" onComplete={() => setStage('story')} />}

        {stage === 'story' && <StoryTransition key="story" onComplete={() => setStage('selector')} />}

        {stage === 'selector' && (
          <EraSelector
            key="selector"
            phase={phase}
            onPhaseChange={setPhase}
            onSelect={(era) => {
              playPaperRustle('enter');
              setSealEraId(visitedEras[era] ? null : era);
              markEraVisited(era);
              setCurrentEra(era);
              setStage('viewer');
              setPhase(phaseIndexOfEra(era));
            }}
            onForge={() => { playPaperRustle('brush'); setForgeEntry(null); setStage('forge'); }}
            flashEraId={flashEraId ?? undefined}
            onOpenScroll={() => { playPaperRustle('open'); setStage('scroll'); }}
          />
        )}

        {stage === 'viewer' && (
          <motion.div key="viewer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={FADE}>
            <ArtifactView
              era={currentEra}
              firstVisit={sealEraId === currentEra}
              onBack={() => { playPaperRustle('return'); setFlashEraId(currentEra); setStage('selector'); }}
            />
          </motion.div>
        )}

        {stage === 'future' && (
          <FuturePage
            key="future"
            onBack={() => { setFlashEraId(null); setStage('selector'); }}
            onReset={resetScroll}
            onOpenScroll={() => setStage('scroll')}
          />
        )}

        {stage === 'scroll' && (
          <ScrollPage
            key="scroll"
            visited={visitedEras}
            phase={phase}
            sealEraId={sealEraId ?? undefined}
            forge={readForgeSnapshot()}
            onBack={() => { playPaperRustle('close'); setStage('selector'); }}
            onJumpEra={jumpEra}
            onSealDone={() => setSealEraId(null)}
            onOpenForge={(target) => { setForgeEntry(target); setStage('forge'); }}
          />
        )}

        {stage === 'forge' && (
          <ForgePage
            key="forge"
            entry={forgeEntry}
            visited={visitedEras}
            // 归卷：回长卷明清页（第十二卷只在长卷尽头落笔，来回同一条路）
            onBack={() => { playPaperRustle('back'); setFlashEraId(null); setPhase(PHASE_COUNT - 1); setStage('selector'); }}
            onCombine={() => setStage('future')}
          />
        )}
      </AnimatePresence>
      </GuideProvider>
    </MotionConfig>
  );
}
