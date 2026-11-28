# public/assets/ — 原样直出的画卷素材

Vite 对 `public/` 原样拷贝、按绝对路径引用（不哈希、不内联），与 `src/assets/`（import 打包）区分。
本目录素材供 [StoryTransition.jsx](../../src/components/StoryTransition.jsx) 以 `/assets/…` 直引，
dev 与 build 后路径一致;缺失素材不会让构建失败（区别于 `src/assets/` 的 import）。

| 文件 | 规格 | 用途 |
| --- | --- | --- |
| `bg.jpg` | 5010×848 | 全卷环境底图：左半古画庭院＋右半宣纸留白。装于 `.st-bg-layer`（aspect-ratio 5010/848 复刻自然比例，轨道内 z10），轨道 x=-仕女水平位移 严格 1:1 反向平移 |
| `lady.png` | 432×577，透明底，脚底贴 PNG 下缘 | 站立仕女（walking 态）。left 10vw / bottom 45vh / height 28vh 初始立左侧回廊高台;屏幕横坐标恒驻 10vw（跑步机），世界随轨道后退;←/→ 双向同速（左行 `.st-flip` scaleX -1、退回高台钳制停） |
| `walk/lady-walk-0..3.webp` | 432×577，透明底，脚底贴 PNG 下缘，各 ≈35KB | 行走 4 帧序列（触地／通过／触地／通过）。画布与 `lady.png` 完全一致，**底 12 行逐像素钉死**（脚线不滑不飘）；帧号由位移驱动 `floor(arc/每帧位移)%4`，触地帧 0/2 触发脚步声，左行自动倒放。仅供 `walking` 态，`picking`/`reading` 仍用 `lady-pick`/`lady-read`；改帧数须同步 `walkFrames.ts` 的 `WALK_FRAMES` 与 `WALK_SRC`，**帧顺序不可乱**（否则脚步与画面错位） |
| `lady-pick.png` | 408×612，透明底，脚底贴 PNG 下缘 | 弯腰拾卷（picking 态）。与站立图共用 bottom 45vh 基准＋折线 y 落量，换图零跳动;剧情阶段仕女升 z40 越过墙层 |
| `lady-read.png` | 432×578，透明底，脚底贴 PNG 下缘 | 捧读卷轴（reading/finished 态），同基准换图 |
| `scroll.png` | 218×141，透明底 | 地上卷轴，**死绑 `.st-wall-track` 内**（墙轨②子元素、z35 压墙 z30、低于仕女轨 z40）：行内 left **1653.75px**（世界终点锁 = 28%×1600 + X_END 1065.75 + REACH 140）/ bottom **157.5px** → 落地线 742.5＝仕女终点脚线 729 前下方;死区摄像机终点 −715.75 → 卷轴屏幕 938＝仕女屏幕 798+伸手 140。**初始 opacity 1**（开局在画右外、段③背景左退时滑入），picking 保持显示、reading 淡出（被拾起） |
| `wall.png` | 2512×848，透明底 | 前景红墙（轨道内 z30）：**bg 的左半画布**（只绘红墙＋树枝;米墙属 bg）。与 bg 同高同原点、width auto 恰为其一半＝天然对齐，随轨道刚性同移 |
| `landing-painting.webp` | **已入库**：1920×1080（16:9），q88，268KB；源图 2560×1471，居中裁 16:9 后缩放 | 首页三张纸中间的古画画面带（`.lp-base-img`，cover 铺满整屏）。**素材自带原色、不带任何羽化与调色**——上下 20vh 纸色渐隐由 `.lp-base-scrim` 负责，去饱和与纸色叠压由 `.lp-base-img` 的 `filter` 负责（改风格只动 CSS，不动素材）。接入：把 [LandingPage.tsx](../../src/components/LandingPage.tsx) 顶部 `PAINTING_SRC` 设为 `'/assets/landing-painting.webp'`；为 null 时渲染暖调墨晕占位、不发请求不留 404。**竖屏只露中间约 26% 宽**（cover 裁切），主体落在中央院落，勿把重点放在画幅两端 |
| `dynasty/bg-*.webp` | **已入库**：5 张 1920×1080（16:9）q82，合计 277KB；源 2560×1471 | 展馆页（`.wg-app`）按 `data-era` 取用的整屏底纹，一阶段一张（夏商周/秦汉/隋唐/宋元/明清）。纸白已对齐 `#F4F1EA`、纹样已做中缝留白并降到 55%，**不要再套 multiply 或白蒙版**；竖屏建议关闭。接法 10 行 CSS（未接），详见 [dynasty/README](dynasty/README.md) 与 [assets/dynasty-bg/README.md](https://github.com/Desperate-1/WanGuHengJuan/blob/54833370b7c8dc2905eb17584a213bfc6bcff52d/assets/dynasty-bg/README.md) |
| `landing-paper.*` | **待补**：宣纸纹理 1080×1440 竖图，建议 ≤200KB | 首页上下纸片的宣纸纹理（`.lp-paper`，cover 铺、multiply 混色）。入库后只改 `src/index.css` 中 `:root` 的 `--lp-paper-tex: none` 一行为 `url('/assets/landing-paper.webp')` |

## 口径约定

- **wall 是 bg 的左半画布，不是同尺寸**：2512 vs 5010。bg/仕女/墙**同装一条轨道**
  （三层都在轨道自己的 stacking context 内，z 夹心成立），同高同原点、width auto，
  wall 渲染宽恰为 bg 一半即天然对齐;**不要退回旧版「同盒 cover」**——cover 对两图裁切不同，
  红墙反而错位（第十七轮的同盒断言掩盖了这一点，第十八轮实测尺寸后纠正）。换素材保持「wall＝bg 左半」裁切关系。
- **折线三路点（第二十轮定值）**：① 高台平走 x+80/y0；② 下台阶 x+120/y+60；③ 平地 x+600。
  progress 为**弧长**（80 / √(120²+60²) / 600，总长≈814px），整程 8s linear → 恒速≈101.8px/s，双向同速;
  轨道 1:1 反向，仕女屏幕横坐标恒驻 10vw。卷轴坐标由路点3终点推出，改路点须同步 `.st-scroll` 的 calc。
- **三张仕女图脚底均贴 PNG 下缘**：容器 bottom/height 恒定、仅换 src 即零跳动;换素材务必保持脚底对齐，
  否则 picking/reading 切换会上下跳。
- **拾取音效为 WebAudio 合成纸声**（bandpass 噪声 0.4s），不依赖外部 mp3;旧 `scroll.mp3` 占位已退役。
- 色调服从风格铁律：绢黄／墨褐低饱和，与宣纸底 `#F4F1EA` 协调;素材自带高彩度色块须先调色。
- 校验：`node dev/story-check.mjs <url>`（74 项）断言高台初始位、单轨道 z 序与左半对齐、1:1 绑定与 10vw 停驻、
  弧长匀速线性回归（残差<4px）、折线三段、双向转身/钳制、卷轴死绑坐标/淡入淡出、多图状态机 1.5s 节拍、
  换图零跳动、锁定/遮罩 1.5s/移动端触控;截图 `dev/screenshots/story-{1..8}-*.png` 肉眼复核。