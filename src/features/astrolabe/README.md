# src/features/astrolabe/ — 文物星轨圆盘

| 文件 | 职责 |
| --- | --- |
| `Astrolabe.tsx` | 展馆页左列的圆盘。**任务书里称 `OrbitDial.jsx`，落地即本文件**（`.tsx`：`tsc -b` 未开 `allowJs`）。 props 为 `{ items: EraArtifact[]; currentId: string \| null; onSelect(id) }` |

三层同心盘（轨道 100% / 纹样 80% / 中心图 35%）**固定不动**，只有标签在自己的公转臂上滑动：
臂 `inset:0` ＋ `rotate(90+θ)`，标签挂在臂的正上端（＝轨道半径 50% 处）再反向 `rotate(-臂角)` 抵消，
于是文字恒正立、背景纹样永不转。角度约定：**3 点钟＝0°，顺时针为正**（屏幕 y 轴向下）。

## 两件事非显然

1. **`offset` 的界就是「谁轮得到 0°」**。`θᵢ = i*spacing - offset`，要让每一枚都轮得到锚点，
   `offset` 必须能从 0 扫到 `(count-1)*spacing`；于是任一时刻整把标签张成的扇形宽也是这个数，
   它必须整个塞进 `±FAN`。由此 `spacing = min(BASE_SPACING, FAN/(count-1))`——注意分母是 `count-1`
   而分子是 `FAN`（不是 `2*FAN`），因为锚点在扇形的一端而不是中央。
   - 旧写法 `offsetMin = (count-1)*spacing - WINDOW` 在四件器物时把区间夹成 50°~70°，
     **没有任何一枚能正对锚点**，滚轮几乎不动、落定只能在两枚之间猜。
   - 中途曾按 `2*FAN` 放宽，四枚得到 40° 间距，末签甩到 120°：先转进左下角那枚「返」字印的盒子
     （印 `z-index:60` 高于圆盘列 `50`，实测落点 (161,808) 整块被盖，**点不动**），再转进屏幕外。
     `FAN=56` 是量出来的：屏幕界约 ±70，印界更紧，取小的那条。
2. **滚轮一格＝一枚标签**。步长若小于半个间距，落定吸附会把这枚送回原处——单次滚动看着像没反应。
   滚轮事件里只改 `offset`（外加 `preventDefault`，故用原生非 passive 监听），
   每来一个事件就**重挂同一个 200ms 定时器**（`clearTimeout` + `setTimeout`），
   连续 200ms 无新事件才算「停下来」。落定时不用 `round(offset/spacing)` 这类算式捷径，
   而是按 `x=r·cosθ, y=r·sinθ` 现算每枚标签的屏幕坐标，取与锚点 `(cx+r, cy)` 欧氏距离最小的一枚
   `onSelect` 并把它的角度对齐到 0°——**屏幕上量到的就是这两个坐标，公式与画面同源才不会错选**。
   几何取自 [`src/lib/geom.ts`](../../lib/geom.ts)（实测 `getBoundingClientRect`，不抄 CSS 里的 85vh，
   因为窄屏媒体查询把 `--orb-size` 换成了 `min(60vw, 26vh)`），渲染、落定、校验三方共用同一份。

顺带两条：点击（`pick`）会**撤掉在途的落定定时器**，否则手刚点完、200ms 后定时器又把选中权抢回去；
`items` 换整套（＝换朝代）时 `offset` 归 0，上一卷停在第 3 枚的角度对新盘子毫无意义。

## 主题色

本组件不写死任何朝代色。轨道细线 `border-color` 与选中标签的内细环都取 `var(--theme-color)`
（由展馆页最外层 `.wg-app` 注入），换朝代只是 CSS 变量在变。
`src/index.css` 的 `@media (max-width:720px)` 里 `.alb-dot.is-active` **另写了一遍** `box-shadow`，
改落点时两处必须同改——曾只改桌面，窄屏实测仍是暗金 `rgb(140,122,70)`。

校验：`node dev/visual-check.mjs <url>`（43 项）。
