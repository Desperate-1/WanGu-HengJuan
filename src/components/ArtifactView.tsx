// 主展馆页（自 App.tsx 原样抽离）：
// 左侧文物星轨圆盘 + 中间说明文字 + 右侧 3D 模型，含手势触发、解锁提示与进度落盘。
// 本轮改动：整页改由「长卷带进来的那个朝代」驱动——圆盘铺的是 ERA_DATA[era].artifacts，
// 题签、圆盘高亮边框、选中细环与左下角「返」字印统一落在该朝代的 themeColor 上；
// 手势、温酒/编钟动画、进度落盘与解锁规则一行未动，只是它们的服务对象从 seed 列表换成朝代器物表。
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import ArtifactCanvas from '../features/viewer3d/ArtifactCanvas';
import CanvasErrorBoundary from '../features/viewer3d/CanvasErrorBoundary';
import KnowledgeCard from '../features/narrative/KnowledgeCard';
import NarrativeIntro from '../features/narrative/NarrativeIntro';
import Astrolabe from '../features/astrolabe/Astrolabe';
import UseWineAnimation from '../features/viewer3d/UseWineAnimation';
import { activate } from '../features/viewer3d/activate';
import type { MotionKind } from '../data/interactions';
import { INTERACTIONS } from '../data/interactions';
import { HOTSPOT } from '../data/hotspots';
import { useProgressStore } from '../stores/progressStore';
import { useGuide } from '../features/onboarding/GuideProvider';
import { seedArtifacts, localModelUrls } from '../data/seed';
import { primeAudio, playUnlockChime, duck } from '../services/audio';
import { ERA_ORDER, eraDataById, groupOf, seedModelByEraArtifact, eraArtifactModelUrls, type EraId } from '../data/eras';
import type { Dynasty, InfoCard } from '../types';

// 手势模式默认关：开启才加载 MediaPipe 与摄像头（lazy 分包，关时零请求）
const GestureOverlay = lazy(() => import('../features/gesture/GestureOverlay'));

// era：长卷选中的朝代 id；firstVisit：本次入卷是该朝首阅（App 以 sealEraId===currentEra 判定）；
// onBack：左下角「返」字印的落点，回到朝代画卷
export default function ArtifactView({ era, firstVisit, onBack }: { era: EraId; firstVisit?: boolean; onBack: () => void }) {
  // 本页唯一的数据入口：朝代细化表。id 落在表外（脏参数、旧链接）即回落夏，展馆不空转。
  const data = eraDataById(era);
  const group = groupOf(era);
  // 引言按「大时代」落笔（夏商周／秦汉…），题签与圆盘按「具体朝代」落笔：两层各说一层，中间列不重复自己
  const intro: Dynasty = {
    id: group.id, name: group.name, order: ERA_ORDER.indexOf(era) + 1,
    period: group.span, narrative: data.desc, unlockCondition: '',
  };
  // 圆盘选中的器物：id 只存在于本朝代的 artifacts 里，故这份状态归本页，不再走 store 的朝代维度
  const [itemId, setItemId] = useState(data.artifacts[0].id);
  // 换朝代＝整套器物换掉，选中必须跟着落到新朝代的头一枚；否则它还停在上一个朝代的 id 上，圆盘一枚都不高亮
  useEffect(() => { setItemId(data.artifacts[0].id); }, [data]);
  const item = data.artifacts.find(a => a.id === itemId) ?? data.artifacts[0];
  const card: InfoCard = { dynasty: item.dynasty, usage: item.usage, craft: item.craft, story: item.story };
  // 手势/进度/解锁仍只认 seed 四件（桥表 seedModelByEraArtifact）；渲染则优先本地真实模型表，
  // 两表都没有的器物出知识卡与占位框，等素材补进
  const model = seedArtifacts.find(a => a.id === seedModelByEraArtifact[item.id]);
  const canvasUrl = eraArtifactModelUrls[item.id] ?? model?.modelUrl;
  const { sessionId, markViewed, hydrate } = useProgressStore();
  // 反馈纸签：{ text 正文, name 文物名 }——引导第 6 步退场后先出纸签再回引导
  const [feedback, setFeedback] = useState<{ text: string; name: string } | null>(null);
  const guide = useGuide();
  const [wineActive, setWineActive] = useState(false);
  const [bellActive, setBellActive] = useState(false);
  const [unlockToast, setUnlockToast] = useState<string | null>(null);
  const [motions, setMotions] = useState<MotionKind[]>([]);
  const [motionActive, setMotionActive] = useState(false);
  const [blankActive, setBlankActive] = useState(false);
  const [ringKey, setRingKey] = useState(0);
  const [gestureMode, setGestureMode] = useState(() => sessionStorage.getItem('wg-gesture-mode') === '1');
  // T8 裁决：定时器句柄入 ref，重触发先 clearTimeout，切换文物/卸载统一清理
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wineTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bellTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unlockSoundTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const motionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blankTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastBlankFire = useRef(-Infinity);

  // Task 9：重进续玩——挂载时从 Sites Database 拉取本 session 进度（失败兜底本地，不阻塞）。
  useEffect(() => { void hydrate(sessionId); }, [sessionId, hydrate]);
  // 音频预热：首次指针/按键（选文物即触发）时 resume AudioContext，手势优先路径也能出声。
  useEffect(() => {
    const prime = () => {
      primeAudio();
      window.removeEventListener('pointerdown', prime);
      window.removeEventListener('keydown', prime);
    };
    window.addEventListener('pointerdown', prime);
    window.addEventListener('keydown', prime);
    return () => {
      window.removeEventListener('pointerdown', prime);
      window.removeEventListener('keydown', prime);
    };
  }, []);
  // 看过的器物才计入进度：有 3D 模型的记 seed id（解锁规则按 seed 判完成），其余记朝代器物 id
  useEffect(() => { markViewed(model ? model.id : item.id); }, [model, item, markViewed]);

  // 「已解锁：xx」：每个朝代首次进入都出 Toast（3s），不再按 seed 三组解锁规则。
  // 解锁音按该朝所属大时代取主音（bronze/imperial/golden/elegant/late 五组五声），延迟 200ms 不抢入场音。
  // Toast z-index 10002 在引导遮罩之上，可与提示框同屏。
  useEffect(() => {
    if (!firstVisit) return;
    setUnlockToast(`已解锁：${data.eraName}`);
    if (toastTimer.current !== null) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setUnlockToast(null), 3000);
    if (unlockSoundTimer.current !== null) clearTimeout(unlockSoundTimer.current);
    unlockSoundTimer.current = setTimeout(() => { unlockSoundTimer.current = null; playUnlockChime(group.id); }, 200);
    // 只在挂载时判一次首阅；era 变化即整页重挂载
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // T8 裁决：切换文物复位动画状态；cleanup 在切换与卸载时清理对应定时器。
  // 解锁 Toast 不在此列：它是朝代级（挂载时 3s 自清），切换文物不打断——否则挂载首帧就被本 effect 抹掉。
  useEffect(() => {
    setWineActive(false);
    setBellActive(false);
    setFeedback(null);
    setMotionActive(false);
    setMotions([]);
    setBlankActive(false);
    return () => {
      [feedbackTimer, wineTimer, bellTimer, motionTimer, blankTimer].forEach((r) => {
        if (r.current !== null) { clearTimeout(r.current); r.current = null; }
      });
    };
  }, [item.id]);

  // 解锁 Toast／解锁音的定时器只在卸载时清理
  useEffect(() => () => {
    [toastTimer, unlockSoundTimer].forEach((r) => {
      if (r.current !== null) { clearTimeout(r.current); r.current = null; }
    });
  }, []);

  const interaction = INTERACTIONS[item.id];

  const runActivation = (method: 'gesture' | 'click') => {
    if (!interaction) return;
    // 引导第 6 步（文物模型）：点击即让遮罩退场，反馈纸签停留 4.2s 后 Provider 推进到手势步
    const inGuideModelStep = guide.step === 'viewer-model';
    if (inGuideModelStep) guide.notifyModelActivated();
    duck(6, 2400); // W3：激活文物时 ambience duck −6dB（200ms 进 / 800ms 出）
    if (INTERACTIONS[item.id]?.motions.includes('sweep')) setRingKey((k) => k + 1);
    activate({
      eraArtifactId: item.id,
      name: item.label,
      method,
      onFeedback: (text) => {
        setFeedback({ text, name: item.label });
        if (feedbackTimer.current !== null) clearTimeout(feedbackTimer.current);
        feedbackTimer.current = setTimeout(() => setFeedback(null), inGuideModelStep ? 4200 : 3000);
      },
      onMotion: (ms) => {
        // 爵/编钟保持既有温酒/编钟动画路径，行为逐字不变
        if (interaction.seedId) {
          if (model?.gestureAction?.animation === 'warm-wine') {
            setWineActive(true);
            if (wineTimer.current !== null) clearTimeout(wineTimer.current);
            wineTimer.current = setTimeout(() => setWineActive(false), 3000);
          }
          if (model?.gestureAction?.animation === 'bell-ring') {
            setBellActive(true);
            if (bellTimer.current !== null) clearTimeout(bellTimer.current);
            bellTimer.current = setTimeout(() => setBellActive(false), 2600);
          }
          return;
        }
        if (!canvasUrl) {
          setBlankActive(true);
          if (blankTimer.current !== null) clearTimeout(blankTimer.current);
          blankTimer.current = setTimeout(() => setBlankActive(false), 1600);
          return;
        }
        setMotions(ms);
        setMotionActive(true);
        if (motionTimer.current !== null) clearTimeout(motionTimer.current);
        motionTimer.current = setTimeout(() => setMotionActive(false), 3000);
      },
    });
  };

  // 手势模式关闭时空格等价保留（开启时由 GestureOverlay 自己监听，避免双触发）
  useEffect(() => {
    if (gestureMode) return;
    const onKey = (e: KeyboardEvent) => { if (e.repeat) return; if (e.code === 'Space') { e.preventDefault(); runActivation('click'); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const toggleGestureMode = () => {
    const next = !gestureMode;
    setGestureMode(next);
    sessionStorage.setItem('wg-gesture-mode', next ? '1' : '0');
  };

  const onBlankActivate = () => {
    const now = performance.now();
    if (now - lastBlankFire.current < 600) return;
    lastBlankFire.current = now;
    runActivation('click');
  };

  // 手势统一 wave：GestureOverlay 始终按挥手提示（okDetector/nodDetector 保留但不再进正式流程）
  const gestureType = 'wave' as const;

  return (
    // 主题色只在这一处注入：圆盘细线、题签高亮、「返」字印都读 var(--theme-color)，
    // 换朝代时 React 树不动结构，CSS 变量沿 DOM 向下生效（见 index.css 的主题色段）
    <div className="wg-app" style={{ '--theme-color': data.themeColor } as CSSProperties} data-era={data.id} data-theme={data.themeColor}>
      <div className="wg-layout">
        <div className="wg-left">
          <Astrolabe
            items={data.artifacts}
            currentId={item.id}
            onSelect={setItemId}
            groupId={group.id}
          />
        </div>
        <div className="wg-mid">
          <NarrativeIntro dynasty={intro} />
          <p className="wg-era" data-era-id={era}>
            <span className="wg-era-name">{data.eraName}</span>
            <span className="wg-era-time">{data.timeline}</span>
          </p>
          <KnowledgeCard card={card} name={item.label} />
        </div>
        <div className="wg-right">
          <button
            type="button"
            role="switch"
            aria-checked={gestureMode}
            className={`wg-gesture-toggle${gestureMode ? ' is-on' : ''}`}
            onClick={toggleGestureMode}
          >
            <span className="wg-gesture-toggle__track" aria-hidden="true"><span className="wg-gesture-toggle__thumb" /></span>
            <span>手势模式</span>
          </button>
          {canvasUrl ? (
            <CanvasErrorBoundary key={canvasUrl}>
              <ArtifactCanvas
                modelUrl={canvasUrl}
                fallbackUrl={model ? localModelUrls[model.id] : undefined}
                spots={HOTSPOT[item.id] ?? []}
                animation={model?.gestureAction?.animation === 'warm-wine' ? <UseWineAnimation active={wineActive} /> : undefined}
                shake={bellActive}
                onActivate={() => runActivation('click')}
                motions={motions}
                motionActive={motionActive}
              />
            </CanvasErrorBoundary>
          ) : (
            // 模型未入库的器物：细线框可点激活（CSS 泛光），排版与文案不变
            <div
              className="wg-model-blank"
              data-artifact={item.id}
              data-clickable="true"
              role="button"
              tabIndex={0}
              aria-label={`${item.label} · 模型待入库，点击激活`}
              onClick={onBlankActivate}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onBlankActivate(); } }}
            >
              <span>{item.label} · 模型待入库</span>
              {blankActive && <span className={`wg-blank-fx${interaction?.motions[0] === 'unfold' ? ' wg-blank-fx--unfold' : ''}`} aria-hidden="true" />}
            </div>
          )}
          {gestureMode && (
            <Suspense fallback={null}>
              <GestureOverlay type={gestureType} onSuccess={runActivation} />
            </Suspense>
          )}
          {ringKey > 0 && <span key={ringKey} className="wg-ring" aria-hidden="true" />}
        </div>
      </div>
      {/* 反馈纸签：宣纸底＋1px 金边＋顶部 2px 朱砂短线；小标文物名（朱砂）＋1px 金线＋正文（墨色 24px/1.8） */}
      {feedback && (
        <div className="wg-feedback" role="status" aria-live="polite">
          <span className="wg-feedback-rule" aria-hidden="true" />
          <p className="wg-feedback-name">{feedback.name}</p>
          <span className="wg-feedback-line" aria-hidden="true" />
          <p className="wg-feedback-text">{feedback.text}</p>
        </div>
      )}
      {unlockToast && <div className="wg-toast wg-toast--unlock wg-toast--above-guide">{unlockToast}</div>}

      {/* 返回：左下角一枚「返」字印。八角双框 + 四角回纹 + 宋体「返」，
          不是箭头也不是按钮——归路在此读作「落印退回」，与卷上题签同一套语汇。
          字色取 var(--theme-color)：默认 α0.55，hover 提到满不透明并起一圈外发光，于是这一枚印
          跟着朝代换朱砂、换天青。光晕用 drop-shadow 走字形 alpha，故亮起来的是笔画，
          不是套在图标上的方框。过渡一律 0.7s ease-in-out。 */}
      <button type="button" className="wg-back" onClick={onBack} aria-label="返回朝代画卷">
        <svg className="wg-back-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
          <defs>
            <path id="wg-back-fret" d="M12 24V12h14v10h-8v-6h2" />
          </defs>
          <path className="wg-back-frame" d="M22 4h20l18 18v20L42 60H22L4 42V22z" />
          <path className="wg-back-frame wg-back-frame--inner" d="M25 9h14l16 16v14L39 55H25L9 39V25z" />
          <g className="wg-back-frets">
            <use href="#wg-back-fret" />
            <use href="#wg-back-fret" transform="rotate(90 32 32)" />
            <use href="#wg-back-fret" transform="rotate(180 32 32)" />
            <use href="#wg-back-fret" transform="rotate(270 32 32)" />
          </g>
          <text className="wg-back-glyph" x="32" y="42">返</text>
        </svg>
        <span className="wg-back-word">归卷</span>
      </button>
    </div>
  );
}