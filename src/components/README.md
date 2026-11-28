# src/components/ — 页面级组件

按「一屏一组件」拆分，`App.tsx` 只做六段状态机与淡入淡出，不承载具体版式。

流转：`landing`（开场帘幕）→ `prologue`（文字过场）→ `story`（画卷剧情过场）→ `selector`（朝代桌面沙盘）→ `viewer`（主展馆）；
长卷翻到尽头再向前拨入 `future`（「未来」占位舞台），归卷即回沙盘；
沙盘与未来页左下角「阅卷」入口拨入 `scroll`（独立阅卷页），「返」字印回沙盘（页码不动）。
各段由 `AnimatePresence mode="wait"` 串联，淡入淡出 0.7s easeInOut（prologue 自身进出场 0.35s）。
**第四十三轮起首访叠加新手引导**（`src/features/onboarding/`，11 步，跨 selector/viewer/scroll 三页）：
引导层由 `App.tsx` 顶部的 `GuideProvider` 挂载，`EraSelector` 回报 phase 变化、`ArtifactView` 回报文物点击；
dev 脚本用 `?guide=off` 或 `localStorage['wg-guide-done']='1'` 绕行，详见 `src/features/onboarding/README.md`。

| 文件 | 职责 |
| --- | --- |
| `LandingPage.tsx` | 首页开场：绢黄 `#E3D1B8` 底 + 径向渐变水墨晕染占位 + 两侧山峦/古人剪影缓慢浮动 + 中央宋体「万古恒卷」「点击任意处开始」呼吸提示。整屏可点（亦支持 Enter/空格），点击后调用 **`onStart`** |
| `StoryPrologue.tsx` | 文字过场（第二十七轮）：整屏宣纸 `#F4F1EA` 独白四屏，逐字「墨渗」（opacity+blur 微焦，字符全量在 DOM、未显示仅 opacity:0，版面零重排）。鼠标左键/空格/回车推进：打字中＝补全整屏、holding＝翻屏、末屏＝散字收尾调 **`onComplete`** 交棒 story。详见下节 |
| `StoryTransition.jsx` | 剧情过场：**固定 16:9 游戏舞台 · 摄像机死区跟随 · 行内钉死起点 · 冻结折线绝对匀速 · 卷轴死绑墙轨 · 多图状态机**（第二十四轮）。`.st-frame`（aspect-ratio 16/9 + max-width 177.78vh + max-height 100%）内套 1600×900 虚拟舞台 `.st-stage`，inline `scale(外框宽/1600)` 整体等比适配——任何窗口比例居中且内部零变形（任务书 aspect-video/w-full/max-h-full/max-w-[177.78vh] 的 plain CSS 等价，项目无 Tailwind）。**三轨同值死区摄像机**：`.st-track`（bg 世界画布 3790×1750，z10）／`.st-wall-track`（wall.png＋死绑卷轴 z35，z30）／`.st-figure-track`（仕女补偿轨，z40）共享 `trackX=-max(0,ladyX-350)`，**初始 x=0：加载即见 bg 最左回廊边缘**;仕女屏幕横坐标 = left+min(ladyX,350)——前 350px 真走、越过后**锁画面正中 798 踏步、背景 1:1 左退**，根治「后期飞出屏幕」（终点右缘 966<1600）。仕女起点行内 style 钉死 **left 28%/bottom 31%/h 28%**（left/bottom 不在 CSS，避免双源）;`<motion.div className="st-figure" animate={controls}>` 带 `onUpdate={(latest)=>ladyX.set(latest.x)}` 实时同步。**折线本轮冻结一字不改**：① x+宽1%(16)/y0 ② x+宽8%(128)/y+高12%(108) ③ 平地 X_END=1065.75（第二十三轮终点锁反推值）;`useAnimationControls` keyframes＋弧长加权 times：整程 9s tween linear（TOTAL/9≈191.63px/s 恒速）、残程等比续走、松手 stop 冻结无回弹;←/→ 双向（左行 scaleX -1 转身、s≥0 钳制），亦可长按画面或左下/右下 SVG 箭头键。**卷轴终点锁重算**：补偿后仕女世界 = left+ladyX → 终点 1513.75，卷轴世界 = +REACH 140 = **1653.75**（行内 left px）、bottom **157.5px** → 落地线 742.5;改挂墙轨内 z35 压墙可见（死区下落在红门前行带内），终点屏幕 938＝仕女 798+140 伸手可及;**初始 opacity 1**（段③背景左退时滑入画面）;走到终点锁定 → **picking**（lady-pick 弯腰＋卷轴保持显示＋WebAudio 纸声）→1.5s→ **reading**（lady-read 捧读＋卷轴立刻隐藏）→1.5s→ **finished**（舞台顶层宣纸遮罩 1.5s 淡入「发现神秘卷轴」＋「展开画卷」→ `onComplete`）。三图脚底贴 PNG 下缘、bottom 恒 31%＝换图零跳动。**层级冻结**：bg 轨 z1 ＜ isolation 包裹层 z2（isolate），包裹内人物轨 z10 → 墙轨 z50（墙压人物、卷轴随墙轨全程可见；墙轨内卷轴 z35 压墙 z30）。**第四十二轮材质与形状重做（任务签宣纸片＋角花／星芒指示件／块面方向键／全站喇叭）**：A 任务签 `.st-mission`＝left 4%/top 4% 零尺寸锚点＋`scale(1/--st-scale)` 反补偿、内层绝对定位不居中，**宣纸片**：暖黄纸 `#E8D8B8` α0.97＋SVG feTurbulence 纤维噪点（baseFrequency 0.9、整层 opacity .05）＋1px rgba(120,100,70,.35) 暗纸边，**无整圈灰框无圆角**；**四角角花**＝4 枚角 SVG（`MISSION_CORNERS`：横 34/28/24/31、竖 26/22/18/24，四角各异不对称），每角横竖两条 2px `#3A3227` α0.6 短线、末端 5px 回勾，tr/bl/br 镜像复用同一路径；朱印「卷」**20×20/13px**（朱砂 #B33A2F＋1px 细框）＋主行 **21px/字距 1.5px #33302B**＋副行 **14px/字距 1px #2F2A22**（主行下 4px），两拍主副行逐字「一 · 循廊而行／随她走进画里，看看有什么」→ ladyX 首达 `SCROLL_ENTER_X = SCROLL_WORLD−STAGE_W+CAM_DEAD`（1038＝卷轴刚滑进画面那一刻）换「二 · 前方有光／前方亮着什么，走近些」（grid 同格叠放、0.6s easeInOut 交叉淡切零重排），phase 变 picking 时 0.8s easeInOut 淡出卸载、pointer-events:none 不呼吸;B 提示＝left 58%/top 50% 零尺寸锚点不动、两行手动断行 **22px/字距 1.5px 常亮**（0.62↔1.0 呼吸动画已删）、无框、首次输入 0.8s 淡出卸载;C 方向键＝left/right 3%＋**bottom 10%** 零尺寸锚点＋内层 translate(-50%,-50%)，中心落 (48,810)/(1552,810) **与旁白同一水平线**，**块面箭头 SVG 64px**（两片 45° 粗斜块：外缘长 0.62×尺寸/厚 0.26×尺寸＋同厚横杆拼成单一并集轮廓 `STEP_ARROW_L/R`，端点平切、stroke-linejoin:round 转角小圆），实心朱砂 **#B33A2F**＋面描边金 **#C5A059 1.5px**＋外侧 1px 纸色 **#F4F1EA**（同一路径叠描两次：底 3.5px 纸边＋面 1.5px 金边），**68×68 不可见热区**、常态 .85/hover 1/active .9，行为仍 `hold('left'/'right')` 位移零改动;D 星芒指示件 `.st-gold`＝**right 9%**/top 50% 零尺寸锚点＋反补偿，**119×136 画布显示高 72px（宽约 63px）**：折角粗弧＝沿中心线 M60,4 C96,26 119,44 119,66 C119,88 96,106 60,132 扫掠宽 8px（两端尖）→22px（拐点）的**填充路径**（非统一 stroke，外缘拐点 x130 略超画布由 overflow:visible 兜住）＋**空心菱形环**（外 (1,68)(36,34)(72,68)(36,102)、内 (22,68)(36,54)(50,68)(36,82)，fill-rule evenodd 镂空透底），亮金 **#F0D49A** 填充＋**#8C7A46 1px** 描边＋drop-shadow(0 0 7px rgba(240,212,154,.5)) 柔光，仅 ladyX ≤ SCROLL_ENTER_X（卷轴还在画外）挂载、延迟 1.5s 后 0.8s 淡入、呼吸 0.82↔1.0/4s easeInOut，越过阈值 0.8s 淡出卸载、pointer-events:none;E 卷轴轮廓光＝`.st-scroll` 双层金 drop-shadow（0 0 5px rgba(197,160,89,.55)＋0 0 14px rgba(197,160,89,.22)），强度 0.7~1.0/4s easeInOut 微弱起伏、常亮不随人物距离;F 旁白引擎＝五句逐字冻结（下台阶/松风/落花/竹帘/近卷）、阈值 240／段③ 33%·67%·85%／X_END−120、R1 同时只一句（mode="wait"）·R2 最小显示 1.6s（复写句丢弃、一次性句可打断）·R3 复写句双向跨阈＋6s 冷却·R4 一次性句本局仅一次·R5 进 reading 即清空（picking 期间「近卷」可读完）·R6 提示未退场不出旁白，0.4 入＋2.2 停＋0.5 出、锚点 left 50%/**bottom 10%**（中心线 y=810）单行 **21px/字距 1px** 深褐＋**1px 纸色四向描边**（不加底）、aria-hidden＋`.sr-only` aria-live 镜像;G 终幕文案「开卷有声」＋「一窥究竟」不变。**速度：`SPEED = TOTAL/9`（整程 9 秒）**，NARR_MIN/NARR_REFRACT/NARR_P3/T_SCROLL/T_STAIR 原值不动。窄屏 ≤720px：任务签主行 18px/副行 12px/印 18×18/padding 8px 14px（允许换行）、提示/旁白 16px、方向键块面箭头 44px 热区 56×56、星芒指示件高 56px，百分比位置不变。**全站喇叭 `.wg-audio-toggle`（App.tsx 全局，非本组件）**：44×44 热区、无背景/无边框/无圆角，只留 34px 喇叭字形——体实心 #F0D49A＋#8C7A46 1px 描边（`.wg-audio-body`）、两道声波 #8C7A46 1.6px；静音态整体 0.55 透明＋图标内斜杠、hover 提到 1。mouseup/blur/mouseleave 全松防卡死。旧全视口跑步机版归档 `docs/archive/StoryTransition.全视口跑步机版.tsx`；**第三十八轮：行走改 4 帧序列 + 距离驱动**——`src/components/walkFrames.ts` 导出 `WALK_FRAMES=4`／`STEP_MS=600`／`walkFrameIndex(arc,speed)=floor(arc/((speed×0.6)×2/4))%4`，组件内独立 `ladyX.on('change')` 订阅逐帧 `setFrame`（不并入旁白引擎），`.st-figure` 挂 `data-frame`／`data-frames`；`.st-bob` 的正弦上下浮与 `setInterval(600)` 脚步声**已删除**，脚步声改由触地帧 0/2 触发；帧图 `public/assets/walk/lady-walk-0..3.webp`（432×577，底 12 行逐像素钉死＝零脚滑），换帧流程与调参见 `assets/lady-walk/README.md` |
| `EraSelector.tsx` | 朝代选择页：**纯 2D 桌面沙盘、散落卡纸立牌**（3D 于第十三轮退役）。五个阶段各一张卷面，卷上三类纸片——背景装饰卡（z5，纯装饰，左山右云、随阶段 groupId 换色）、建筑大纸片（整块即按钮，点击 **`onSelect(eraId)`** 入卷）、文物小纸片（z35，纯装饰）。三类共享同一组 opacity/y 浮现 variants，按 z 升序合流交 staggerChildren（远先近后）;切阶段旧层向下淡出卸载后新层错峰浮现。左上／右下文字按钮翻阶段（首阶段隐藏左上），末阶段右下调用 **`onFuture`**;←→／PageUp-Down 共用同一夹持。卡面读 `public/assets/cards/*.webp`（大卡 / `artifacts/` / `bg/` 三组，11＋10＋10 张），`EraMotif` 仅在图片加载失败时兜底。字号口径：卡面朝代大字 76px 保持不动，其余文字（年代/点击入卷/题签/上下页/文物竖排名/造物入口）统一 +30%~40%，窄屏用更小档同步放大 |
| `EraMotif.tsx` | 朝代纸片卡面 v3（样板：夏商周）：单枚内联 SVG（viewBox 300×300，`xMidYMax slice`），只用六种几何基元（Taper 锥形带／Fan 扇形块／Ring 环／Podium 台阙／Zigzag 锯齿带／Mirror 镜像）拼「抽象构成」，配 1–2 处轮廓剪影当时代线索（夏＝鼎三足、商＝编钟架两柱、周＝城阙群＋车轮）。全 `currentColor` 纯平涂硬边、无描边渐变，色阶仅 100%/45% 两档，商之双眼以 `var(--paper)` 挖负形；`.ps-art` inset 25% 使插画穿过大字背后（图文咬合）；`hasEraMotif` 只认 xia/shang/zhou，其余返回 null。样式与揭示/视差动效在 index.css 末尾 `.ps-art` 段 |
| `ArtifactView.tsx` | 主展馆页：左侧文物星轨圆盘 + 中间说明文字 + 右侧 3D 模型。自原 `App.tsx` **原样抽离**（仅相对路径上移一层、去掉未被使用的 `TimelineView` 死导入），手势触发、温酒/编钟动画、解锁提示与进度落盘逻辑均未改动。现只读 `eraDataById(era)` 一层数据：中列题签「朝代名 ＋ 年代串」、卷首语、圆盘上的四枚器物与展签文案全部来自该朝的 `ERA_DATA`；最外层注入 `--theme-color`，左下角一枚手写 SVG「返」字印，点击调用 **`onBack`** |
| `FuturePage.tsx` | 「未来」占位舞台：卷尽处的空白一页，只留「卷终／未来之卷 · 待展」题辞与一枚线框「归卷」按钮（**`onBack`** 回长卷）。「封卷 · 重开」两段式确认（3s 内再点才清空调 **`onReset`**）；左下角「阅卷」入口调 **`onOpenScroll`**。淡入淡出 0.7s，不留死胡同 |
| `ScrollPage.tsx` | 独立「阅卷」页：一整屏宣纸横贯 11 格长卷（5 组题头，夏→清）。已阅格铺该朝主题色 9% 底＋36px 朱印（logo 白描）＋hover 浮现首阅日期，点击调 **`onJumpEra`**；未阅格空白虚框 disabled。顶栏左「返」字印调 **`onBack`**（回沙盘、页码不动）、右「已阅 N / 十一」。挂载时若 `sealEraId` 已阅则落印一次（`playSeal()`＋0.5s scale 动画，ref 挡 StrictMode）后调 **`onSealDone`**。集齐 11 格出卷末题跋「十一朝阅尽，卷成。」与可点重放的「卷成」印。窄屏横向滑动（scroll-snap），整页无溢出 |
| `OpenScrollButton.tsx` | 「阅卷」入口按钮（沙盘与未来页共用）：左下角线描小卷 SVG＋「阅卷」二字，金线双框 + 四角云纹的宣纸签条，墨色字、金色图标（hover 图标吃主题色），不用朱红。点击调 **`onClick`**（App 拨到 `scroll`） |

## StoryPrologue：四屏独白的状态机（第二十七轮）

文案 4 屏（1/2/3/2 行，28/39/63/24 字）逐字照抄任务书，含《万古恒卷》书名号与全部全角标点；
节奏常量集中在文件顶部：`CHAR_MS 83`（12 字/秒）＋标点停顿表（逗号 120/句号 300 等）＋`LINE_GAP 400`（行末）
＋`DOT_DELAY 400`（墨点）＋`LINE_OUT 220`（翻屏淡出）＋`OUT_FADE 500`（收尾散字）＋`BLANK 400`（空纸静置）
＋`ARM_MS 250`（挂载输入锁）＋`IDLE_MS 8000`（闲置墨点变慢）。四屏纯出字 ≈16.6s。

- **阶段**：`typing`（setTimeout 链式逐字，非 setInterval）→ 整屏完 → `holding`（墨点浮出呼吸）→ 输入 →
  `advancing`（旧屏 220ms 淡出后换屏回 typing）或末屏 `out`（500ms 散字 → 400ms 空纸 → `onComplete()`）。
  打字中输入＝**补全**（清链、整屏立现、转 holding、墨点 200ms 后出），绝不借这一下翻屏；advancing/out 期间输入全锁。
- **可观测**：根节点挂 `data-phase`（typing|holding|advancing|out）、`data-screen`（0..3）、
  `data-shown`（已显字数）、`data-total`（本屏总字数），`dev/narration-check.mjs` 据此逐项断言。
- **与 App 的接口**：`<StoryPrologue key="prologue" onComplete={() => setStage('story')} />`，
  位于 landing 与 story 分支之间；`LandingPage.onStart` 拨到 `'prologue'`。其余分支/FADE/MotionConfig 未动。
- **输入**：window 级 `pointerdown`（仅左键）＋ `keydown`（空格/回车）；忽略 repeat、input/textarea/contentEditable、
  挂载 250ms 内的一切；空格与 pointerdown `preventDefault` 防滚屏/选中；卸载清空 `timers: Set<number>`。
- **无障碍**：`role="button"` `tabIndex=0` `aria-label="文字过场：点击或按空格继续"`；视觉文字 `aria-hidden`，
  另置 `.sr-only` `aria-live="polite"` 播报整屏文字；`useReducedMotion()` 下进入即整屏、墨点静态 opacity 1、
  out 保留 200ms 淡出。
- **样式**：`src/index.css` 末尾 `.sl-*` 段（z210 高于 .lp 200/.st 180；文字 33vh 起、墨点恒 70vh；
  2% 极淡暗角不铺纸纹；≤720px 字号 clamp(17px,4.2vw,22px)、三行屏不压 72vh）。
  字体挂点 `'WanGu Ming'` 排回退栈首位，`src/styles/fonts.css` 留注释态 @font-face（见 public/fonts/README.md）。

## EraSelector：一张卡纸怎么立在案上（纯 2D）

```
.ps                  满屏 fixed、z-index 150、宣纸底；--theme-color 注在这一层;data-phase/data-phase-name/data-theme 自报
├─ .ps-ambient       墨雾两团 + 纸纹，纯装饰叶子
├─ .ps-desk          2D 梯形宣纸底盘：clip-path polygon(5% 10%, 95% 30%, 100% 95%, 0% 80%)，几何恒定只淡入 0.9s
├─ .ps-stage         纯 2D 舞台（左右各留 5%）
│  └─ AnimatePresence(mode="wait")
│     └─ .ps-layer[key=phase]   staggerChildren 0.18 / delayChildren 0.2;退场 stagger 0.05
│        └─ .ps-slot ×N   left/bottom/z-index/--slot-scale 全由 PHASE_DATA 写;data-type/data-z/data-era-id
│           └─ .ps-piece--background / --building / --artifact   motion 只写 opacity/y
├─ .ps-veil          宣纸色退场遮罩淡入 0.7s，根节点 opacity 恒 1
├─ .ps-phase         当前阶段题签（aria-live，非交互）
├─ .ps-nav--prev     左上「上一阶段 · 阶段名」（phase 0 不渲染）
└─ .ps-nav--next     右下「下一页 · 阶段名」;末阶段改「卷终 · 走向未来」→ onFuture
```

五件事非显然：

1. **定位姿态与动效分属两层元素**。slot div 只写 CSS 的 `left/bottom/z-index` 与
   `transform: scale(calc(var(--slot-scale) * var(--ps-piece-scale)))`（origin `0 100%`，纯 scale 景深、无 skew 无翻转）;
   内层 motion 纸片只写 framer 的 `opacity/y`（入场 y20→0、退场 y→20）与 `whileHover {y:-8, scale:1.02}`。
   framer 的内联 transform 抢不到 slot 的姿态，CSS 也抢不到内层的位移——景深倍率恒定在 slot 层，
   故 hover 的 1.02 就是净增幅。`left/bottom` 的口径是纸片**底边左锚点**在舞台上的百分比。
2. **纸张厚度全交三层 drop-shadow**。`.ps-piece` 绝不写 border/border-radius：① -1.5px 白硬边＝左上受光高光;
   ② 2px 黑硬边＝右下纸张切面;③ 15px 20px 大模糊＝投在底盘上的长投影。filter 落在纸片本体，
   换透明底 PNG 后阴影随不规则轮廓自动贴合;hover 追加第四层仿古金 `drop-shadow(0 0 15px rgba(212,175,55,.4))`，
   题签字色吃 `--piece-theme`（该朝色）。选择器写作 `.ps .ps-piece--building:hover`（0,3,0），
   压过全局 button:hover 的朱砂（0,2,1）。
3. **三类纸片共享一组 variants，无一静态渲染**。背景装饰卡、建筑、文物同挂一份 `pieceVariants`
   （flat `{opacity:0,y:20}` → rise `{opacity:1,y:0}` 1.2s easeOut;fold `{opacity:0,y:20}` 0.6s easeInOut），
   按 z 升序合流交 staggerChildren（背景 z5 打头、远先近后）;reduced-motion 下三类同呈无位移。
   层序 bg5 < 建筑 10–30 < 文物 35：小件只压大件空白底边/侧边，绝不碰题签文字。
4. **退场不压平根节点**。`.ps-veil` 宣纸遮罩淡入 0.7s 盖整屏，根节点 opacity 恒 1;
   底盘是独立叶子，其 clip-path 与阴影不压扁任何兄弟。
5. **方向与夹持只有一处定义**。`nextPhaseIndex(index, dir)` 是唯一夹持点，左上／右下按钮与
   ←→／PageUp-Down（根节点 onKeyDown）共用;主题色单源：`phaseThemeColor(phase)` 取该阶段**最后一枚建筑**
   所属朝代的 `themeColor`（仍只存 `FLAT_ERAS` 一份），注为根节点 `--theme-color`。

动效常量全在组件顶部：浮现 1.2s easeOut／盖下 0.6s／遮罩 0.7s／底盘 0.9s／hover 0.3s，一律 easeOut/easeInOut（铁律：无弹簧）。
`prefers-reduced-motion` 下墨雾停漂移、过渡即时、纸片由 `useReducedMotion` 直接呈现无位移。
构图与配色在 `src/index.css` 的 `.ps-*`／`.fp-*` 段，两者不混写。
几何与层序断言见 [dev/spatial-mirror.html](../../dev/spatial-mirror.html)（无终端校验台，三朝/两朝 × 8 视口 16 帧 1084 项）;
旧 3D 立体书版组件与它的校验器 `phase-check.mjs` 已留档 [docs/archive/](https://github.com/Desperate-1/WanGuHengJuan/tree/54833370b7c8dc2905eb17584a213bfc6bcff52d/docs/archive)。

## 卡面素材接入（v5 · 即梦出图全量入库）

三类纸片的卡面全部读 `public/assets/cards/` 绝对路径（不 import、不打包）：
建筑大卡 `<eraId>.webp`（11 张，3:4 透明 duotone）按「宽度 100%、底边对齐」贴进 `.ps-art`
（inset 25%，顶部留空圈被画框裁掉——预期行为），加载失败（`onError`）回落 `EraMotif` 几何剪影；
文物小卡 `artifacts/<id>.webp`（10 张）物件居右、底边略沉，竖排名签与朱印固定左侧避让；
背景装饰卡 `bg/bg-{hill|cloud}-<groupId>.webp`（10 张＝五阶段 × 山/云）铺满整卡，
自带封顶透明度（隋唐 38%、其余 55%），换页即换图、不参与交互。
素材存在性由 `cardAssets.test.ts` 4 条断言把关；背景图规格见
[`public/assets/cards/bg/README.md`](../../public/assets/cards/bg/README.md)。
主角立牌已于第十三轮彻底移除，data.ts 不再有 character 槽。
窄屏以 `--ps-piece-scale` 整体收小纸片（乘进 slot 的 scale，不改坐标），并收起 time/cta/名签等读不清的小字。

## ArtifactView：一朝一色，色只从一个变量来

展馆页现在只认一层数据——`eraDataById(era)` 返回的那一条 `ERA_DATA`（认不出的 id 回落成夏，
故中列与圆盘**永远有内容可渲染**）。它被拆成四处用途，彼此不再各查各的：

| 用途 | 取自 |
| --- | --- |
| 中列题签「朝代名 ＋ 年代串」 | `data.eraName` / `data.timeline` |
| 卷首语（`NarrativeIntro` 的 `narrative`） | `data.desc`；大标题的组名与跨度取 `groupOf(era)` |
| 圆盘四枚标签与展签四行 | `data.artifacts`（`items` 直传 `Astrolabe`，选中哪枚就渲染那件器物的 `label/dynasty/usage/craft/story`） |
| 轨道细线／题签／那枚印的颜色 | `data.themeColor` |

- **`--theme-color` 只注入一次**，注在最外层 `.wg-app` 的 `style` 上，往下全靠 CSS 变量继承：
  `.alb-orbit` 的 1px 边框、`.alb-dot.is-active` 的内细环、`.wg-era-name` 的字色、`.wg-back` 的字色
  都写 `var(--theme-color)`。项目里没有 Tailwind，任务书那句 `text-[var(--theme-color)]` 落地即此。
  `:root` 另留一条兜底值（`--spot`），保证圆盘在变量尚未注入的首帧不是无色。
  组件侧**不写任何朝代色**，换朝只是一次变量变更，React 树不为此重挂样式。
- **一处落点曾漏在窄屏**：`@media (max-width:720px)` 里 `.alb-dot.is-active` 另写了一遍 `box-shadow`
  且仍指着 `--spot`，桌面已跟手、窄屏照旧暗金。computed style 实测 `rgb(140,122,70)` 才抓住它。
  两套尺寸各写一遍 `box-shadow` 是这处 bug 的成因，改主题色落点时必须两处同改。
- **`seedModelByEraArtifact` 是数据层与 3D 之间唯一的桥**。`ERA_DATA` 的 44 件器物只有 4 件接得上
  现有占位模型（`juer→a1`／`zhong→a2`／`bingmayong→a3`／`sancai→a4`），其余器物在右列退化为
  `.wg-model-blank`（1px 虚线细框 + 「模型待入库」），手势层随之不挂载——**没有模型就没有可挥手的对象**，
  而不是让 `ArtifactCanvas` 拿一个空 URL 去崩。进度 store 仍以 `seed` 的文物 id 记账：有桥就用 `model.id`，
  没桥就用器物 id，解锁链路一行未动。
- **圆盘换朝代即回到首签**（`useEffect(() => setOffset(0), [items])`）：上一卷停在第 3 枚的角度对新一卷的
  四件器物毫无意义，留在原角会把新朝的第一枚甩到看不见的位置。

## ArtifactView 的「返」字印

不是按钮，是一枚印：八角双框（外 1.1px／内 0.6px）＋四角回纹（同一条 `path` 用
`rotate(90/180/270 32 32)` 复用四次）＋宋体「返」，右侧「归卷」二字，`absolute` 落在左下。
默认取**当前朝代主题色** α0.55，hover／focus-visible 提到 α1 并起
`drop-shadow(0 0 9px color-mix(in srgb, var(--theme-color) 42%, transparent))`，三档过渡各 700ms。
（`color-mix` 之前仍留一条 `--gold-faint` 的同属性声明作旧浏览器兜底——写两遍 `filter`，后者覆盖前者。）

- **光晕走 `filter: drop-shadow` 而非 `box-shadow`**：前者取的是图形的 alpha，亮起来的是笔画；
  后者会在图标外面套一只方框——那正是「卡片」，风格铁律不容。
- **hover 曾被全局规则抢走**：`button:hover:not(:disabled){color:var(--cinnabar)}` 特异性 (0,2,1) 压过
  `.wg-back:hover` (0,2,0)，实测 hover 变朱砂红。故这条规则写作 `.wg-app .wg-back:hover`（0,3,0）。
  同理，全局 `button{border-radius:2px}` 会给印和朝代格套一只看不见的圆角盒，两处各显式归零。
- 窄屏只留图形、撤掉「归卷」二字，光晕因此不压展签。

- 校验：`node dev/narration-check.mjs`（15 项：文字过场逐字节奏/补全/翻屏/连点锁/墨点呼吸与闲置/收尾三段无纯白/
  4 次点击走完/390×844 版面/reduced-motion/文案逐字/零错误零 404/test+build；自起 Vite 与 local-server）、
  `node dev/story-check.mjs <url>`（139 项：高台初始位 left 28%/bottom 31%/h 28%、三轨＋isolation 包裹层层级冻结、
  弧长匀速线性回归残差<4px（SPEED=TOTAL/9 整程 9s）、折线三段、微动循环与松手落零、双向转身/高台钳制、卷轴死锁 2288/157.5 与 CAM_END −1350、
  picking→reading→finished 1.5s 节拍、换图零跳动、锁定后按键失效;第四十二轮材质与形状：任务签宣纸片（#E8D8B8 α0.97/暗纸边/feTurbulence 0.9 α0.05）＋四角角花（4 枚、横 24–34/竖 18–26 各异、2px #3A3227 α0.6、5px 回勾）＋朱印 20×20/13px＋主行 21px/副行 14px 两拍主副行逐字＋越过 SCROLL_ENTER_X(1038) 换拍＋picking 后卸载、
  提示两行逐字/去框/58%·50% 锚点/22px·1.5px 常亮/首键 0.8s 卸载、方向键块面箭头 64px/热区 68×68/(48,810)/(1552,810) 与旁白中心 y 差 ≤2px/朱砂填充＋金 #C5A059 1.5px 面描边＋纸 #F4F1EA 3.5px 底描边、
  星芒指示件＝SVG path（119×136/显示高 72px/right 9%/evenodd 菱形环/#F0D49A＋#8C7A46）首帧挂载/延迟淡入/越阈卸载、`.st-scroll` filter 含 drop-shadow、
  全站喇叭 44×44 无背景无边框无圆角/图标 34px/体 #F0D49A＋#8C7A46 1px/声波 1.6px/点击静音 0.55＋斜杠再点恢复、旁白五句 R1–R6（单程序列＝下台阶→松风→落花→近卷、竹帘不出现、冷却内双向跨阈不重发、
  冷却过后重出、一次性句不再现）/bottom 10% 单行 21px、终幕「开卷有声／一窥究竟」、移动端 390×844 ⑨ 无溢出/提示旁白 16px/热区 ≥48 中心在画幅内、
  ⑩ 零异常/零控制台错误/零 404;截图 story-9-hint／story-10-narration／story-11-veil／story-12-mission-star／story-13-steps／story-14-audio／story-15-mission-second）、
  `node dev/landing-check.mjs <url>`（20 项）、`node dev/visual-check.mjs <url>`（43 项：圆盘三层比例与层级、
  标签公转、滚轮落定自动选中并停靠 0°、点击互斥、主题色三处同源、越界不出扇形、中/右列排版）。
  后两者的引导点击均显式指**夏的建筑大纸片**（`.ps-piece--building[data-era-id="xia"]`;纸片按 z 升序排 DOM，
  第一枚是商），进入的仍是夏。沙盘几何与层序另由 [dev/spatial-mirror.html](../../dev/spatial-mirror.html) 校验;
  旧 `phase-check.mjs` 断言已退役的 3D 与展卷门控，第十七轮归档 [docs/archive/](https://github.com/Desperate-1/WanGuHengJuan/tree/54833370b7c8dc2905eb17584a213bfc6bcff52d/docs/archive)。