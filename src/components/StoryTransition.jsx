// 剧情过场 · 第二十四轮：横版摄像机死区跟随（人物路径冻结，只修摄像机）。
//
// 本轮唯一 Bug：人物走到后期飞出屏幕。根因——仕女曾是舞台直接子元素，屏幕横坐标 = left + ladyX
// 一路右移不封顶；trackX 虽已加死区，背景退了、人还在屏幕上继续跑，终点右缘 1681.8 > 1600 出屏。
// 修法（严禁改人物折线/速度/controls.start 逻辑，路径本轮冻结）：
//   ① 仕女外套一层 .st-figure-track，style.x = trackX（与 bg/墙同值）→ 摄像机补偿。
//      屏幕横坐标 = left + ladyX + trackX = left + min(ladyX, CAM_DEAD)：
//      前 350px 人在屏幕上真走（背景不动），越过死区后屏幕坐标封顶＝停在画面正中踏步，
//      背景按 1:1 向左后退，直到走到卷轴旁。左行原路退回，死区对称释放。
//   ② <motion.div className="st-figure"> 加 onUpdate={(latest) => ladyX.set(latest.x)}，
//      把 controls 每帧最新 x 实时同步给 ladyX（style.x=ladyX 本就受控写入，onUpdate 双保险）。
//   ③ trackX = useTransform(ladyX, x => -Math.max(0, x - CAM_DEAD))，CAM_DEAD=350：
//      left 28%(448) + 350 = 798 ≈ 舞台正中 800，死区即「走到中间」的屏幕锁位。
//   ④ 卷轴终点锁随摄像机模型重算：补偿后仕女世界坐标 = left + ladyX（不再 ×2），
//      终点世界 = 448 + 1065.75 = 1513.75，卷轴世界 = 终点 + REACH = 1653.75 → left 43.63%。
//      卷轴改挂墙轨②（同 trackX 同原点）：死区下卷轴落在红门前行带内，z35 压墙 z30 才可见，
//      低于仕女 z40；终点屏幕 938 = 仕女屏幕 798 + 140＝刚好停在伸手可及处，picking 正常触发。
//
// 舞台与适配（根治全屏拉伸错位）：
//   .st            全屏 fixed、flex 居中、宣纸底 #F4F1EA、overflow hidden（任务书最外层容器）
//   └ .st-frame    固定 16:9 外框：aspect-ratio 16/9 + width 100% + max-width 177.78vh + max-height 100%
//                  （即任务书 aspect-video / w-full / max-h-full / max-w-[177.78vh] 的 plain CSS 等价落地，
//                   项目未装 Tailwind，沿用前几轮「类名串 → .st-* plain CSS」声明）
//     └ .st-stage  1600×900 虚拟舞台，transform: scale(外框宽/1600) 整体等比缩放、原点左上。
//                  舞台内一切坐标都是这套虚拟像素：窗口任意缩放只改 scale，
//                  折线 1%/8%+12%/冻结终点段、left 28%、bottom 31%、h 28% 的相对位置永不变形。
//                  提示/方向标/旁白/遮罩题辞用 scale(1/--st-scale) 反向补偿（锚点 scale 在外、内容 translate 在内），
//                  窄屏下字号/触靶仍按屏幕像素可读。
//
// 图层与摄像机（三轨同值 · 死区跟随）：
//   .st-track        z10：背景移动容器①——bg.jpg 画布层 .st-bg-layer（世界画布 3790×1750）
//   .st-wall-track   z30：背景移动容器②——wall.png（同原点同高天然对齐）＋死绑其中的卷轴（z35 压墙）
//   .st-figure-track z40：仕女摄像机补偿轨——内含 .st-figure（left 28%/bottom 31% 行内钉死）
//   三条轨道共享同一个 trackX = -Math.max(0, ladyX - 350) 的 MotionValue，逐帧同值＝人景刚性绑定。
//   仕女恒 z40 站在墙前：死区跟随下屏幕锁位、红墙从身后左退，前景人物 never 被背景吞掉。
//   （transform 建立 stacking context，卷轴若留在 bg 轨 z10 会被墙 z30 盖住，故挂墙轨内 z35。）
//   CAM_START = 0：trackX 初始即 0、bg.jpg left 0 贴画布原点——加载即见背景图最左侧回廊边缘。
//
// 绝对匀速与精准折线（useAnimationControls 顺序执行·本轮冻结，一字不改）：
//   起点钉死 left 28% / bottom 31%（行内 style，脚底 621 实踩左侧回廊高台台面）。
//   三路点：① 高台平走 x+舞台宽1%（16px）；② 下台阶 x+宽8%/y+高12%（128+108，屏幕向下为正）；
//   ③ 平地走向卷轴：X_END 沿用第二十三轮终点锁反推值 1065.75（路径冻结，不再随渲染坐标重算）。
//   虚拟舞台 1600×900 → 16 / 128+108 / 921.75，终点 x=1065.75（世界 1513.75＝红门前行带）。
//   整程 transition = { type: "tween", ease: "linear" }，速度锁死 TOTAL/9 px/s（整程 9 秒）。
//   松手续走时残程按弧长等比缩短 duration（三段弧长加权 times），
//   斜线段不因勾股变长提速、水平段不因路径短减速——任意残程同一速度，全程无弹簧无回弹。
//   每次按键 controls.start 一条 keyframes tween（当前点 → 剩余路点 → 边界），松手 controls.stop()
//   冻在当前坐标；左行 scaleX -1 转身（0.4s easeInOut）并原路匀速退回，s 钳制 ≥0 回高台即停。
//
// 卷轴坐标与多图状态机（walking → picking → reading → finished）：
//   scroll.png 死绑墙轨②：left 43.63%（世界 1653.75）/ bottom 157.5px（落地线 742.5＝终点脚线 729 前下方），
//   初始 opacity 1——死区摄像机下开局卷轴在画右外，段③背景左退时滑入画面、终点停在手边。
//   走到路点3终点：锁定键盘 → picking（换 lady-pick 弯腰、拾取纸声，卷轴保持显示不消失）
//   → 1.5s → reading（卷轴立刻淡出＝被拾起、换 lady-read 捧读）→ 1.5s → finished
//   （GameStage 最顶层宣纸遮罩 1.5s easeInOut 淡入，「开卷有声」＋「一窥究竟」→ props.onComplete()）。
//   三张仕女图脚底均贴 PNG 下缘：容器 bottom 恒 31%/height 恒 28%、仅换 src，切换零跳动。
//   拾取音效：素材目录无 pick.mp3，沿用 WebAudio 合成纸声（首次按键手势解锁），被禁音频环境静默跳过。
//
// 任务签／提示／方向键／星芒指示件／旁白（第四十二轮重做，几何全走零尺寸锚点＋scale 反补偿）：
//   任务签 .st-mission：舞台 left 4%/top 4%，宣纸片＋四角角花——暖黄纸 #E8D8B8 α0.97、
//   feTurbulence 纤维噪点（baseFrequency 0.9/opacity .05）、1px rgba(120,100,70,.35) 纸边暗线；
//   无整圈灰框无圆角，四角各两条 2px #3A3227 α0.6 短线（横 24–34/竖 18–26、四角各异、末端 5px 回勾）。
//   朱印「卷」20×20（13px）＋主行 21px/字距 1.5px #33302B＋副行 14px/字距 1px #2F2A22（主行下 4px）。
//   两拍文案「一 · 循廊而行／随她走进画里，看看有什么」→「二 · 前方有光／前方亮着什么，走近些」：
//   ladyX 首达 SCROLL_ENTER_X（卷轴刚滑进画面）换拍，0.6s easeInOut 交叉淡切（grid 同格叠放、等宽零重排）；
//   phase 变 picking 时 0.8s 淡出卸载。不呼吸。
//   提示 .st-hint：舞台 left 58%/top 50%，两行手动断行、无框无底、纸背光 text-shadow，
//   22px/字距 1.5px 常亮（呼吸动画已删）；首次 keydown/pointerdown/长按即 0.8s easeInOut 淡出卸载，不再回来。
//   方向键 .st-step：舞台 left/right 3%＋bottom 10%，中心落 (48,810)/(1552,810) 与旁白同一水平线；
//   块面箭头 SVG（64px：两片 45° 粗斜块 0.62×/0.26× 尺寸＋同厚横杆，端点平切转角小圆），
//   实心朱砂 #B33A2F＋金 #C5A059 1.5px 描边＋外侧 1px 纸色 #F4F1EA（3.5px 底路径叠出双描边），
//   68×68 不可见热区，hover 1/active .9；行为完全沿用 hold('left'/'right')，位移逻辑零改动。
//   星芒指示件 .st-gold：舞台 right 9%/top 50%，119×136 画布显示高 72px（宽约 63px）——
//   折角粗弧（填充路径、扫掠宽 8→22px、臂带弧度）＋空心菱形环（evenodd 镂空），
//   亮金 #F0D49A 填充＋#8C7A46 1px 描边＋drop-shadow(0 0 7px rgba(240,212,154,.5))；
//   仅当 ladyX <= SCROLL_ENTER_X（卷轴还在画外）挂载，延迟 1.5s 后 0.8s 淡入、呼吸 0.82↔1.0/4s，
//   越过阈值 0.8s 淡出卸载。pointer-events:none。
//   卷轴轮廓光：.st-scroll 双层金色 drop-shadow，强度 0.7~1.0/4s easeInOut 微弱起伏，常亮。
//   旁白 .st-narr：舞台 left 50%/bottom 10%（中心线 y=810 与方向键同线）单行居中，
//   21px/字距 1px 深褐＋1px 纸色四向描边（不加底）；淡入 0.4s→停 2.2s→淡出 0.5s 全 easeInOut；
//   五句按 ladyX 相对折线进度判定——一次性（下台阶 x≥SEG1+SEG2_X、近卷 x≥X_END−120）
//   ＋复写（段③进度 33%/67%/85% 双向跨阈值、同句 6s 冷却）；
//   R1 同一时刻仅一句、R2 每句最小显示 1.6s（不足时复写句直接丢弃、一次性句可打断）、
//   R4 一次性句本局仅一次、R5 进入 reading 立刻清空（picking 期间「近卷」仍可读完，
//   绝不与终幕标题同屏）、R6 提示未退场不出旁白。
//   单程只见 4 句（下台阶→松风→落花→近卷）：「竹帘」在 85% 处距「落花」上场不足 1.6s 被 R2 丢弃
//   ——设计意图非 bug，只有往回走重新跨过 85% 阈值（且过冷却）才出现。
//   无障碍：旁白可见容器 aria-hidden，另挂 .sr-only + aria-live="polite" 镜像文字。
// 铁律：宣纸底 #F4F1EA / 深褐字 #33302B / 宋体衬线 / 圆角 ≤4px / 一律 linear 或 easeInOut，无弹簧。
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AnimatePresence, motion, useAnimationControls, useMotionValue, useTransform, useReducedMotion,animate,
} from 'framer-motion';
import { playPaperRustle, playFootstep } from '../services/audio';
import { WALK_FRAMES, WALK_SRC, walkFrameIndex } from './walkFrames';

// —— 虚拟舞台与折线常量（折线本轮冻结：SEG1/SEG2/X_END 一字不改，只动摄像机与卷轴锚点）——
const STAGE_W = 1600;                  // 虚拟舞台宽（16:9）
const STAGE_H = 900;                   // 虚拟舞台高
const CAM_START = 0;                   // 摄像机初始 x 钉死 0：加载即见 bg.jpg 最左侧回廊边缘
const CAM_DEAD = 350;                  // 摄像机死区：前 350px 背景不动、人在屏幕上真走；越过后 1:1 左退
const WORLD_W = 3790;                  // 世界画布宽（坐标锚点空间；bg.jpg 自然 5010×848、按高 900 绘出宽≈5317）
const WORLD_H = 1750;                  // bg 世界画布高（卷轴落地线的坐标基准）
const FIG_LEFT = 0.28;                 // 仕女 left 28%（行内 style 钉死；448 + 死区 350 = 798 ≈ 画面正中）
const FIG_BOTTOM = 0.31;               // 仕女 bottom 31%（行内 style 钉死，脚底 621 踩高台）
const REACH = 140;                     // 终点脚线到卷轴的水平伸手距离（世界 px）
const SEG1 = STAGE_W * 0.01;           // 路点1：高台平走 x+舞台宽1%（16px·冻结）
const SEG2_X = STAGE_W * 0.14;         // 路点2：下台阶水平分量 x+宽8%（128px·冻结）
const SEG2_Y = STAGE_H * 0.12;         // 路点2：下台阶垂直分量 y+高12%（108px，屏幕向下为正·冻结）
const SEG2 = Math.hypot(SEG2_X, SEG2_Y);
// 路径冻结：X_END 沿用第二十三轮终点锁反推值 (3790×0.65 − 140 − 192)/2 = 1065.75，本轮严禁改人物路径
const X_END = 1700;
const SEG3 = X_END - SEG1 - SEG2_X;    // 路点3：平地走向卷轴 921.75px（冻结）
// 死区摄像机终点锁：补偿后仕女世界 = left + ladyX（不再 ×2）→ 终点世界 1513.75，
// 卷轴世界 = 终点 + REACH = 1653.75 → left 43.63%；落地线 742.5 = 终点脚线 729 前下方
const SCROLL_WORLD = STAGE_W * FIG_LEFT + X_END + REACH;   // 1653.75px（世界坐标＝墙轨内 left px）
const SCROLL_BOTTOM_PX = WORLD_H * 0.09;   // 157.5px（画布底＝舞台底）→ 落地线 900−157.5 = 742.5
// 卷轴刚滑进画面那一刻的 ladyX（屏幕右缘 1600：SCROLL_WORLD + trackX = 1600 → ladyX = 本值）
const SCROLL_ENTER_X = SCROLL_WORLD - STAGE_W + CAM_DEAD;
const PTS = [[0, 0], [SEG1, 0], [SEG1 + SEG2_X, SEG2_Y], [X_END, SEG2_Y]];
const KNEES = [0, SEG1, SEG1 + SEG2, SEG1 + SEG2 + SEG3]; // 各路口累计弧长
const TOTAL = KNEES[3];                // 总弧长 ≈ 1105px
const SPEED = TOTAL / 9;               // 整程 9s linear → 恒定速度 px/s（速度锁死）

const FADE = { duration: 0.7, ease: 'easeInOut' };
const VEIL = { duration: 1.5, ease: 'easeInOut' };   // 终幕遮罩淡入 1.5s
const TURN = { duration: 0.4, ease: 'easeInOut' };   // 转身无弹簧
const BOB = { duration: 0.6, repeat: Infinity, ease: 'easeInOut' };
const SETTLE = { duration: 0.3, ease: 'easeInOut' };
const PROP = { duration: 0.45, ease: 'easeInOut' };  // 卷轴淡入淡出
const STORY_BEAT = 1500;               // picking / reading 各停留 1.5s
const HINT_EXIT = { duration: 0.8, ease: 'easeInOut' };  // 提示：首次输入即淡出卸载
const MISSION_BEATS = [
  { main: '一 · 循廊而行', sub: '随她走进画里，看看有什么' },
  { main: '二 · 前方有光', sub: '前方亮着什么，走近些' },
];  // 任务签两拍（逐字冻结）
// 四角角花：横段 24–34 / 竖段 18–26，四角长度各异（不对称），末端 5px 回勾
const MISSION_CORNERS = [
  { pos: 'tl', h: 34, v: 26 },
  { pos: 'tr', h: 28, v: 22 },
  { pos: 'bl', h: 24, v: 18 },
  { pos: 'br', h: 31, v: 24 },
];
const MISSION_SWITCH = { duration: 0.6, ease: 'easeInOut' };  // 任务签换字交叉淡切
const MISSION_EXIT = { duration: 0.8, ease: 'easeInOut' };    // 任务签 picking 退场
// 块面箭头（64×64 单一并集轮廓）：两片 45° 斜块（外缘长 39.7≈0.62×64、厚 16.6≈0.26×64）
// ＋同厚横杆（y 23.7–40.3），端点平切；同一路径叠描两次＝金 1.5px 边＋纸 1px 外圈（底 3.5px）
const STEP_ARROW_L = 'M7 32 L35.1 3.9 L46.8 15.6 L38.8 23.7 L57 23.7 L57 40.3 L38.8 40.3 L46.8 48.4 L35.1 60.1 Z';
const STEP_ARROW_R = 'M57 32 L28.9 3.9 L17.2 15.6 L25.2 23.7 L7 23.7 L7 40.3 L25.2 40.3 L17.2 48.4 L28.9 60.1 Z';
// 星芒指示件（119×136）：折角粗弧＝沿中心线 M60,4 C96,26 119,44 119,66 C119,88 96,106 60,132
// 扫掠宽 8px（两端尖）→22px（拐点）的填充轮廓（外缘拐点 x130 超出画布由 overflow:visible 兜住）；
// 空心菱形环＝外 (1,68)(36,34)(72,68)(36,102) 内 (22,68)(36,54)(50,68)(36,82)，evenodd 镂空透底
const GOLD_ARC = 'M62 1 C99 17 130 42 130 68 C130 94 99 119 62 135 L58 129 C93 113 108 92 108 68 C108 44 93 23 58 7 Z';
const GOLD_RING = 'M1 68 L36 34 L72 68 L36 102 Z M22 68 L36 54 L50 68 L36 82 Z';
const GUIDE_IN = { duration: 0.8, ease: 'easeInOut', delay: 1.5 };  // 星芒指示件挂载后延迟淡入
const GUIDE_EXIT = { duration: 0.8, ease: 'easeInOut', delay: 0 };  // 越过阈值淡出卸载
const GUIDE_BREATH = { duration: 4, repeat: Infinity, ease: 'easeInOut' };  // 星芒呼吸 0.82↔1.0
const NARR_IN = 0.4;                   // 旁白淡入
const NARR_HOLD = 2.2;                 // 旁白停留
const NARR_OUT = 0.5;                  // 旁白淡出
const NARR_MIN = 1600;                 // R2：每句最小显示（ms）
const NARR_REFRACT = 6000;             // R3：复写句同句冷却（ms）
const T_STAIR = SEG1 + SEG2_X;         // 「下台阶」阈值：踏板落地那一刻（ladyX 首达）
const T_SCROLL = X_END - 120;          // 「近卷」阈值：约抵达前 0.6s
const NARR_P3 = { pine: 0.33, petal: 0.67, blind: 0.85 };  // 段③进度阈值（复写句）
const NARR_LINES = {
  stair:  { id: 'stair',  once: true,  text: '好奇心驱使着你迈步，门扉后究竟有什么？' },
  pine:   { id: 'pine',   once: false, text: '风过松枝，满树针叶齐响，侧耳细听或许还有鸟啼。' },
  petal:  { id: 'petal',  once: false, text: '季花开得正盛，花瓣徐落。' },
  blind:  { id: 'blind',  once: false, text: '檐下的竹帘半卷着，听不见半点人声。' },
  scroll: { id: 'scroll', once: true,  text: '一轴长卷，正安静地等待着谁的到来。' },
};

const LADY_SRC = {
  walking: '/assets/lady.png',
  picking: '/assets/lady-pick.png',
  reading: '/assets/lady-read.png',
  finished: '/assets/lady-read.png',
};

// 水平坐标 → 折线弧长（x 沿折线单调，分段线性反推；松手续走时据此定位残程）
const arcFromX = (x) => {
  if (x <= SEG1) return x;
  if (x <= SEG1 + SEG2_X) return SEG1 + ((x - SEG1) / SEG2_X) * SEG2;
  return SEG1 + SEG2 + (x - SEG1 - SEG2_X);
};

export default function StoryTransition({ onComplete }) {
  const [phase, setPhase] = useState('walking');
  const [walking, setWalking] = useState(false);
  const [facing, setFacing] = useState('right');
  const [scale, setScale] = useState(1);
  const [hintGone, setHintGone] = useState(false);  // 首次输入已发生 → 提示退场（不再回来）
  const [narr, setNarr] = useState(null);           // 当前在场旁白 {id, text} | null
  const [frame, setFrame] = useState(0);            // 行走序列帧号（距离驱动）
  const [missionB, setMissionB] = useState(false);  // 任务签已换第二拍（单向）
  const [guideGone, setGuideGone] = useState(false); // 星芒指示件已退场（越过 SCROLL_ENTER_X，单向）
  const frameRef = useRef(null);
  const reduce = useReducedMotion();

  // 仕女折线坐标（MotionValue）：controls 受控写入 + onUpdate 双保险同步；
  // 摄像机死区跟随——前 CAM_DEAD 像素背景不动，越过后 trackX 按 1:1 反向退让
  const ladyX = useMotionValue(0);
  const ladyY = useMotionValue(0);
  const trackX = useTransform(ladyX, (x) => -Math.max(0, x - CAM_DEAD));
  const controls = useAnimationControls();

  const phaseRef = useRef('walking');
  const pressed = useRef(new Set());
  const lastDir = useRef('right');
  const timers = useRef([]);
  const hintGoneRef = useRef(false);     // dismissHint 镜像（订阅回调内读取，避免闭包陈旧）
  const narrRef = useRef(null);          // narr 状态镜像（同上）
  const narrStart = useRef(0);           // R2：当前旁白上场时刻
  const narrTimer = useRef(0);           // 旁白自然淡出定时器
  const firedOnce = useRef(new Set());   // R4：一次性句本局已触发（卸载即清）
  const lastShown = useRef(new Map());   // R3：各句上次显示时刻（6s 冷却）
  const prevP3 = useRef(null);           // 上一采样点段③进度（跨阈值检测，双向都算）
  const prevFrame = useRef(0);           // 上一行走帧号（相同不 setState）
  const missionBRef = useRef(false);     // 任务签第二拍镜像（订阅回调内读取，单向不回退）
  const guideGoneRef = useRef(false);    // 星芒指示件退场镜像（同上）

  // 外框实测宽 → 舞台等比 scale：任何窗口比例下 16:9 舞台居中且内部零变形
  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return undefined;
    const fit = () => setScale(el.getBoundingClientRect().width / STAGE_W);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const stopWalk = () => {
    controls.stop();
    setWalking(false);
  };

  // 提示退场：首次 keydown / 首次 pointerdown / 首次长按即 0.8s easeInOut 淡出并卸载，不再回来
  const dismissHint = () => {
    if (hintGoneRef.current) return;
    hintGoneRef.current = true;
    setHintGone(true);
  };

  // 旁白上场（R1/R2）：同一时刻只一句；当前句不足 1.6s 时新触发——
  // 复写句直接丢弃（不排队、不补播），一次性句允许打断。淡入 0.4s＋停 2.2s 后自动淡出。
  const showNarr = (id) => {
    const line = NARR_LINES[id];
    const now = performance.now();
    if (narrRef.current && now - narrStart.current < NARR_MIN && !line.once) return;
    if (line.once) firedOnce.current.add(id);
    lastShown.current.set(id, now);
    narrStart.current = now;
    narrRef.current = line;
    setNarr(line);
    clearTimeout(narrTimer.current);
    narrTimer.current = window.setTimeout(() => {
      narrRef.current = null;
      setNarr(null);
    }, (NARR_IN + NARR_HOLD) * 1000);
  };

  // 走到路点3终点：锁定控制，启动 picking → reading → finished 状态机
  const beginStory = () => {
    if (phaseRef.current !== 'walking') return;
    pressed.current.clear();
    stopWalk();
    setFacing('right');
    phaseRef.current = 'picking';
    setPhase('picking');
    playPaperRustle('pick');
    timers.current.push(window.setTimeout(() => {
      phaseRef.current = 'reading';
      setPhase('reading');
      // R5：进入 reading 立刻清空旁白（picking 期间「近卷」仍可读完），绝不允许与终幕标题同屏
      narrRef.current = null;
      setNarr(null);
      clearTimeout(narrTimer.current);
      timers.current.push(window.setTimeout(() => {
        phaseRef.current = 'finished';
        setPhase('finished');
      }, STORY_BEAT));
    }, STORY_BEAT));
  };

  // 残程 keyframes：当前点 → 剩余路点 → 边界；times 按弧长加权 → 分段同速、合起来仍是 TOTAL/9
  const buildRun = (dir) => {
    const x = ladyX.get();
    const y = ladyY.get();
    const s = arcFromX(x);
    const dist = Math.abs((dir === 'right' ? TOTAL : 0) - s);
    if (dist < 0.5) return null;
    const idx = dir === 'right'
      ? [1, 2, 3].filter((i) => KNEES[i] > s + 1e-6)
      : [2, 1, 0].filter((i) => KNEES[i] < s - 1e-6);
    const xs = [x];
    const ys = [y];
    const cum = [0];
    let prev = s;
    for (const i of idx) {
      cum.push(cum[cum.length - 1] + Math.abs(KNEES[i] - prev));
      xs.push(PTS[i][0]);
      ys.push(PTS[i][1]);
      prev = KNEES[i];
    }
    return { xs, ys, times: cum.map((c) => c / dist), duration: dist / SPEED };
  };

  // 单活动 tween：先 stop 再 retarget，duration = 残程弧长/速度 → 松手再按同速续走
  const walk = (dir) => {
    if (phaseRef.current !== 'walking') return;
    lastDir.current = dir;
    setFacing(dir);
    const run = buildRun(dir);
    if (!run) {
      if (dir === 'right' && arcFromX(ladyX.get()) >= TOTAL - 0.5) beginStory();
      else if (pressed.current.size === 0) stopWalk();
      else setWalking(false);
      return;
    }
    setWalking(true);
    controls.stop();
    controls.start(
      { x: run.xs, y: run.ys },
      { type: 'tween', ease: 'linear', duration: run.duration, times: run.times },
    ).then(() => {
      if (phaseRef.current !== 'walking') return;
      if (ladyX.get() >= X_END - 0.5) beginStory();
      else if (pressed.current.size > 0) walk(lastDir.current);
      else setWalking(false);
    });
  };

  const releaseAll = () => {
    pressed.current.clear();
    if (phaseRef.current === 'walking') stopWalk();
  };

  useEffect(() => {
    // 预加载四张行走帧与拾取/捧读/卷轴图：状态切换瞬间换 src 不闪空
    for (const src of [...WALK_SRC, '/assets/lady-pick.png', '/assets/lady-read.png', '/assets/scroll.png']) {
      const img = new Image();
      img.src = src;
      img.decode?.().catch(() => {});
    }
    const press = (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      dismissHint();
      if (e.repeat || phaseRef.current !== 'walking') return;
      const dir = e.key === 'ArrowRight' ? 'right' : 'left';
      pressed.current.add(dir);
      walk(dir);
    };
    const release = (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      pressed.current.delete(e.key === 'ArrowRight' ? 'right' : 'left');
      if (phaseRef.current !== 'walking') return;
      if (pressed.current.size > 0) walk(lastDir.current);
      else stopWalk();
    };
    const pointerRelease = () => {
      pressed.current.clear();
      if (phaseRef.current === 'walking') stopWalk();
    };
    window.addEventListener('keydown', press);
    window.addEventListener('keyup', release);
    window.addEventListener('blur', releaseAll);
    window.addEventListener('pointerup', pointerRelease);
    window.addEventListener('pointercancel', pointerRelease);
    return () => {
      window.removeEventListener('keydown', press);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', releaseAll);
      window.removeEventListener('pointerup', pointerRelease);
      window.removeEventListener('pointercancel', pointerRelease);
      controls.stop();
      timers.current.forEach(clearTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 旁白引擎：订阅 ladyX，一律按折线相对进度判定（不写死绝对像素）——
  // 一次性：下台阶 x≥T_STAIR、近卷 x≥T_SCROLL（R4 本局仅一次，firedOnce 记录）；
  // 复写：段③进度 33%/67%/85% 跨过阈值触发，左右两向都算，同句 6s 冷却（R3）。
  // 单程只见 4 句（下台阶→松风→落花→近卷）：「竹帘」在 85% 处距「落花」上场不足 1.6s，
  // 被 R2 丢弃——设计意图非 bug，只有往回走重新跨过 85% 阈值（且过冷却）才出现。
  useEffect(() => {
    const unsub = ladyX.on('change', (x) => {
      if (phaseRef.current !== 'walking' || !hintGoneRef.current) return;  // R5/R6
      const p3 = (x - T_STAIR) / SEG3;
      const prev = prevP3.current;
      prevP3.current = p3;
      const now = performance.now();
      let hit = null;
      if (x >= T_SCROLL && !firedOnce.current.has('scroll')) hit = 'scroll';
      else if (x >= T_STAIR && !firedOnce.current.has('stair')) hit = 'stair';
      else if (prev !== null) {
        for (const id of ['pine', 'petal', 'blind']) {
          const th = NARR_P3[id];
          const crossed = (prev < th && p3 >= th) || (prev > th && p3 <= th);
          if (crossed && now - (lastShown.current.get(id) ?? -1e9) >= NARR_REFRACT) { hit = id; break; }
        }
      }
      if (hit) showNarr(hit);
    });
    return () => { unsub(); clearTimeout(narrTimer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 卷轴入画阈值订阅（单向）：ladyX 首达 SCROLL_ENTER_X → 任务签换第二拍＋星芒指示件退场
  useEffect(() => {
    const unsub = ladyX.on('change', (x) => {
      if (x < SCROLL_ENTER_X) return;
      if (!missionBRef.current) { missionBRef.current = true; setMissionB(true); }
      if (!guideGoneRef.current) { guideGoneRef.current = true; setGuideGone(true); }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 行走序列帧：订阅 ladyX，帧号 = 已走弧长/每帧位移；触地帧（0/2）顺带触发脚步声；
  // reduce（prefers-reduced-motion）时帧恒 0 不推进
  useEffect(() => {
    if (reduce) return undefined;
    const unsub = ladyX.on('change', (x) => {
      if (phaseRef.current !== 'walking') return;
      const f = walkFrameIndex(arcFromX(x), SPEED);
      if (f === prevFrame.current) return;
      if (f === 0 || f === 2) playFootstep(f === 0);
      prevFrame.current = f;
      setFrame(f);
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);

  // 触控/鼠标长按入口：窄屏无键盘时左右边缘 ←/→ 方向标与长按画面同效
  const hold = (src) => {
    dismissHint();
    if (phaseRef.current !== 'walking') return;
    pressed.current.add(src);
    walk(src === 'pointer' ? 'right' : src);
  };

  // open 幂等：整块遮罩可点后，按钮与遮罩可能同帧各触发一次，ref 挡住重复交棒
  const openedRef = useRef(false);
  const open = () => {
    if (openedRef.current) return;
    openedRef.current = true;
    playPaperRustle('pick');
    onComplete();
  };

  return (
    <motion.div
      className="st"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={FADE}
      aria-label="画卷剧情过场：左右方向键双向匀速行走，仕女步下高台、拾取卷轴、捧读入画"
      data-phase={phase}
    >
      {/* 16:9 外框：任何屏幕比例下居中收放，舞台内部只等比 scale、绝不拉伸 */}
      <div className="st-frame" ref={frameRef}>
        <div
          className="st-stage"
          style={{ transform: `scale(${scale})`, '--st-scale': scale }}
          onPointerDown={() => hold('pointer')}
          onMouseLeave={releaseAll}
        >
          {/* 背景移动容器①：bg 画布层，x = -max(0, ladyX-350) 初始 0、死区后 1:1 */}
          <motion.div className="st-track" style={{ x: trackX, zIndex: 1 }}>
            <div className="st-bg-layer">
              <img className="st-bg" src="/assets/bg.jpg" alt="" aria-hidden="true" />
            </div>
          </motion.div>

          {/* 层级隔离包裹层：isolation 强制建立独立层叠上下文，内部只按「先人物后围墙」的
              DOM 顺序 + 行内 zIndex 排层，不受各轨 transform 层叠上下文与 CSS 旧 z 值干扰 */}
          <div style={{ position: 'absolute', inset: 0, isolation: 'isolate', pointerEvents: 'none', zIndex: 2 }}>
          {/* 仕女摄像机补偿轨：style.x = trackX 与 bg/墙同值 → 屏幕横坐标 = left + min(ladyX, 350)，
              越过死区即停在画面正中踏步、背景左退。内层仕女折线/速度/controls 本轮冻结一字不改：
              外层折线位移 x/y（useAnimationControls 驱动）＋ onUpdate 实时同步 ladyX，
              中层转身 scaleX，内层走路微动 y。起点行内钉死 left 28%/bottom 31%（脚底实踩高台），
              bottom 基准恒 31%，三图脚底贴 PNG 下缘 → 换图零跳动 */}
          <motion.div className="st-figure-track" style={{ x: trackX, zIndex: 10 }}>
            <motion.div
              className="st-figure"
              style={{ x: ladyX, y: ladyY, position: 'absolute', left: '28%', bottom: '31%', zIndex: 10 }}
              animate={controls}
              onUpdate={(latest) => ladyX.set(latest.x)}
              data-frame={frame}
              data-frames={WALK_FRAMES}
            >
              <motion.div
                className="st-flip"
                animate={{ scaleX: facing === 'left' ? -1 : 1 }}
                transition={TURN}
              >
                <motion.div className="st-bob">
                  <img className="st-lady" src={phase === 'walking' ? WALK_SRC[frame] : LADY_SRC[phase]} alt="执扇仕女" />
                </motion.div>
              </motion.div>
            </motion.div>
          </motion.div>

          {/* 背景移动容器②：wall.png 与 bg 同原点同高＝天然对齐；共享 trackX 与 bg 刚性同移。
              卷轴死绑此轨（z35 压墙 z30、低于仕女 z40）：死区摄像机下卷轴落在红门前行带内，
              留在 bg 轨 z10 会被墙盖住，故挂墙轨内才可见。left 由终点锁反推 43.63%（世界 1653.75），
              bottom 157.5px → 落地线 742.5＝终点脚线 729 前下方；终点屏幕 938＝仕女 798 + 伸手 140 */}
          <motion.div className="st-wall-track" style={{ x: trackX, zIndex: 50, position: 'absolute' }}>
            <img className="st-wall" src="/assets/wall.png" alt="" aria-hidden="true" />
            <motion.img
              className="st-scroll"
              src="/assets/scroll.png"
              alt="地上的卷轴"
              style={{
                left: `${SCROLL_WORLD}px`,       /* 终点锁反推：世界 1653.75 = 28%×1600 + X_END + REACH */
                bottom: `${SCROLL_BOTTOM_PX}px`, /* 落地线 742.5；飘了改小、陷地改大（画布底＝舞台底） */
                position: 'absolute',
              }}
              initial={{ opacity: 1 }}
              animate={{ opacity: phase === 'reading' || phase === 'finished' ? 0 : 1 }}
              transition={PROP}
            />
          </motion.div>
          </div>

          {/* A·任务签：left 4%/top 4% 零尺寸锚点＋scale 反补偿，内层绝对定位不居中；
              宣纸片（#E8D8B8 α0.97＋feTurbulence 纤维噪点＋1px 暗纸边）＋四角角花（不画整圈边框），
              朱印「卷」20×20＋主行 21px/副行 14px，两拍在 SCROLL_ENTER_X 处 0.6s 交叉淡切
              （grid 同格叠放零重排），phase 变 picking 时 0.8s easeInOut 淡出卸载。不呼吸、pointer-events:none */}
          <AnimatePresence>
            {phase === 'walking' && (
              <motion.div
                className="st-mission"
                initial={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={reduce ? { duration: 0 } : MISSION_EXIT}
              >
                <div className="st-mission-inner">
                  <svg className="st-mission-grain" aria-hidden="true" focusable="false">
                    <filter id="st-mission-fiber">
                      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
                    </filter>
                    <rect width="100%" height="100%" filter="url(#st-mission-fiber)" />
                  </svg>
                  {MISSION_CORNERS.map((c) => (
                    <svg
                      key={c.pos}
                      className={`st-mission-corner st-mission-corner-${c.pos}`}
                      viewBox={`0 0 ${c.h + 2} ${c.v + 2}`}
                      width={c.h + 2}
                      height={c.v + 2}
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path d={`M1 1 H${c.h} v5`} />
                      <path d={`M1 1 V${c.v} h5`} />
                    </svg>
                  ))}
                  <span className="st-mission-seal" aria-hidden="true">卷</span>
                  <div className="st-mission-text">
                    <AnimatePresence initial={false}>
                      <motion.div
                        key={missionB ? 1 : 0}
                        className="st-mission-beat"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={reduce ? { duration: 0 } : MISSION_SWITCH}
                      >
                        <p className="st-mission-line">{MISSION_BEATS[missionB ? 1 : 0].main}</p>
                        <p className="st-mission-sub">{MISSION_BEATS[missionB ? 1 : 0].sub}</p>
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* B·提示：left 58%/top 50% 零尺寸锚点＋scale 反补偿（scale 在外、translate 在内），
              两行手动断行、无框无底靠纸背光；22px/字距 1.5px 常亮（呼吸已删）；
              首次输入 0.8s 淡出卸载不再回来 */}
          <AnimatePresence>
            {phase === 'walking' && !hintGone && (
              <motion.div
                className="st-hint"
                initial={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={reduce ? { duration: 0 } : HINT_EXIT}
              >
                <div className="st-hint-inner">
                  <p className="st-hint-text">
                    <span>按 ← 或 → 行动，</span>
                    <span>长按画面可使人物前行。</span>
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* C·左右方向键：舞台 left/right 3%＋bottom 10%，中心落 (48,810)/(1552,810) 与旁白同线；
              块面箭头 SVG 64px（实心朱砂＋金 1.5px 描边＋纸 1px 外圈，双路径叠描）、68×68 不可见热区；
              行为完全沿用 hold('left'/'right')，位移逻辑零改动 */}
          {phase === 'walking' && (
            <>
              <div className="st-step-anchor st-step-anchor-l">
                <div className="st-step-inner">
                  <button
                    className="st-step"
                    type="button"
                    aria-label="向左退步"
                    onPointerDown={(e) => { e.stopPropagation(); hold('left'); }}
                  >
                    <svg className="st-step-icon" viewBox="0 0 64 64" aria-hidden="true">
                      <path className="st-step-edge" d={STEP_ARROW_L} />
                      <path className="st-step-face" d={STEP_ARROW_L} />
                    </svg>
                  </button>
                </div>
              </div>
              <div className="st-step-anchor st-step-anchor-r">
                <div className="st-step-inner">
                  <button
                    className="st-step"
                    type="button"
                    aria-label="向右前行"
                    onPointerDown={(e) => { e.stopPropagation(); hold('right'); }}
                  >
                    <svg className="st-step-icon" viewBox="0 0 64 64" aria-hidden="true">
                      <path className="st-step-edge" d={STEP_ARROW_R} />
                      <path className="st-step-face" d={STEP_ARROW_R} />
                    </svg>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* D·星芒指示件：right 9%/top 50% 零尺寸锚点＋反补偿，119×136 画布显示高 72px；
              折角粗弧（填充路径 8→22px 扫掠）＋空心菱形环（evenodd），亮金 #F0D49A＋#8C7A46 描边＋柔光；
              仅卷轴还在画外（ladyX <= SCROLL_ENTER_X）时挂载，延迟 1.5s→0.8s 淡入、呼吸 0.82↔1.0/4s，
              越过阈值 0.8s 淡出卸载。pointer-events:none */}
          <AnimatePresence>
            {phase === 'walking' && !guideGone && (
              <motion.div
                className="st-gold"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: reduce ? { duration: 0 } : GUIDE_EXIT }}
                transition={reduce ? { duration: 0 } : GUIDE_IN}
              >
                <div className="st-gold-inner">
                  <motion.div
                    className="st-gold-breath"
                    animate={reduce ? { opacity: 1 } : { opacity: [0.82, 1, 0.82] }}
                    transition={reduce ? { duration: 0 } : GUIDE_BREATH}
                  >
                    <svg className="st-gold-icon" viewBox="0 0 119 136" aria-hidden="true">
                      <path className="st-gold-arc" d={GOLD_ARC} />
                      <path className="st-gold-ring" d={GOLD_RING} fillRule="evenodd" />
                    </svg>
                  </motion.div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* E·旁白：left 50%/bottom 10%（中心线 y=810 与方向键同线）单行居中；
              21px/字距 1px＋1px 纸色四向描边；淡入0.4→停2.2→淡出0.5 全 easeInOut；
              可见容器 aria-hidden，.sr-only＋aria-live="polite" 镜像供读屏；
              picking 期间「近卷」可读完，reading 切入即被 R5 清空 */}
          <div className="st-narr" aria-hidden="true">
            <AnimatePresence mode="wait">
              {narr && (
                <motion.div
                  key={narr.id}
                  className="st-narr-inner"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: reduce ? { duration: 0 } : { duration: NARR_OUT, ease: 'easeInOut' } }}
                  transition={reduce ? { duration: 0 } : { duration: NARR_IN, ease: 'easeInOut' }}
                >
                  <p className="st-narr-text">{narr.text}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="sr-only" aria-live="polite">{narr ? narr.text : ''}</div>

          {/* 终极转场：捧读完毕，GameStage 最顶层宣纸遮罩 1.5s 淡入盖满舞台。
              整块遮罩可点（role=button，Enter/空格同效）；文字按钮保留 .st-veil-btn 兼容旧脚本 */}
          <AnimatePresence>
            {phase === 'finished' && (
              <motion.div
                className="st-veil"
                role="button"
                tabIndex={0}
                aria-label="展开卷轴，进入朝代长卷"
                onClick={open}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={reduce ? { duration: 0 } : VEIL}
              >
                <div className="st-veil-inner">
                  <motion.p
                    className="st-veil-title"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={reduce ? { duration: 0 } : { duration: 0.9, delay: 0.6, ease: 'easeInOut' }}
                  >
                    <span>你展开了卷轴，</span>
                    <span>眼神不自觉地被里面的内容所吸引</span>
                  </motion.p>
                  <motion.button
                    className="st-veil-btn"
                    type="button"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={reduce ? { duration: 0 } : { duration: 0.9, delay: 1.0, ease: 'easeInOut' }}
                    onClick={(e) => { e.stopPropagation(); open(); }}
                    tabIndex={-1}
                    aria-hidden="true"
                  >
                    ————点任意区域继续————
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}