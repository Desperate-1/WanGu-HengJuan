# features/forge/ · 第十二卷 · 图样

以十一朝为材的造物页（stage=`forge`）：选形→材→用生成一张 2D 平面构成图样，配「卷尾题跋」三行，落印钤朱红款印，最后由「合卷」进入旧卷终页（FuturePage，内容不动）。纯 SVG/HTML/CSS，无 3D、无新增依赖、不接后端。

## 文件

| 文件 | 职责 |
| --- | --- |
| `ForgePage.tsx` | 整页状态机：造物（三栏选料）⇄ 题跋（三行可改字、落印锁稿）。导出 `ForgeEntry = 'craft' \| 'colophon'`（阅卷第 12 格点回时用）。持久化经 `services/forgeState`，每次 `rec` 变化即存。 |
| `PatternArt.tsx` | 图样本体：`viewBox 0 0 240 300` 单张 SVG，纯平面构成——每器 3–4 块平涂几何色块（可重叠、留 1px 白缝）＋1–2 段 1px 断墨线勾关键结构；无渐变/高光/阴影/墨晕/纸纹。质感全几何化（雷纹=方回纹、冰裂=直折线、回纹=直角折线、砂粒=小方点、轮纹=平直线、累珠=线+小菱），六用为「细线＋小字」小功能图（温/夜/樂/卷/香/衡，量衡画刻度线不画天平）。`thumb` 供阅卷第 12 格缩略图；`seal` 出图样右下两字竖排毛边朱文款印（rotate 1.5°、88%、multiply）。另导出 `ShapeSilhouette`（造物「形」栏 48px 小剪影，与图样同一份色块数据）与 `MaterialBlot`（「材」栏 28px 不规则色斑＋一笔质感样）。 |

## 数据与状态（本目录之外，但只此两处）

- `src/data/forge.ts` —— 形/材/用各 6 项选项、每项的出处（朝代·文物·12–18 字短注）、器名与题跋草稿的拼装（`artifactName`/`provenanceLabel`/`draftTiga`）。出处文物全部取自 `data/eras.ts` 已有器物，不新造数据。
- `src/services/forgeState.ts` —— localStorage `wg-forge-v1`（choices/draft/sealed/createdAt），读写全包 try/catch，读取时逐项校验非法值回落。

## 关键语义

- **locked**（只读题跋）= `stage==='colophon' && draft===null && sealed!==null`。
- **重新生成**：回造物、三样保留、草稿清空；旧 sealed 一直保留到新落印覆盖。
- 从阅卷第 12 格（已落印）点回 = `entry:'colophon'`：初始化即丢弃未落印残稿，按规格呈只读锁稿。
- 已阅判定（标注灰 `#8C8A82` / 淡金 `#C5A059`）用 App 传下来的 `visited`，与十一朝同一份。
- 第十二格不计入「已阅 N/十一」；「卷成」逻辑与 FuturePage 均不动。
- 纸内左下：未落印「上一页」（题跋回造物、造物回长卷明清页）、已落印「归卷」；右下：造物「下一步」（三样齐灰变低饱和金）、题跋「落印」、已落印「重新生成」；屏右下纸外「合卷」仅落印后出现。

## 接入点（改动最小的三处）

- `App.tsx`：只加 `forge` stage 与路由（`onBack` 归卷回长卷明清页、`onCombine` 去 `future`）。
- `EraSelector.tsx`：只把明清页右下换成「落笔第十二卷」纸签（`data-nav="forge"`，无框、细金线、SVG 毛边「造」印、小字「以十一朝为材」）。
- `ScrollPage.tsx`：`.sp-band` 横带同包 11 格与 `.sp-forge` 第 12 格（未定/草稿/已落印三态）——金线与横带同宽、第 12 格居横带正中，与 `onOpenForge` 回调。

## 样式

全部在 `src/index.css` 末段「第十二卷·图样」：`.ps-nav--forge`/`.ps-forge-*`、`.fg-*`、`.sp-band`/`.sp-forge*`。纸面桌面 88vw×82vh、手机竖版（图样在上、选项/题跋在下）。图样 `.fg-art-wrap` 为 `pointer-events:none`（纯装饰不抢选项点击），`.fg-art` 绝对钉死在 wrap 内（防 SVG 按固有比例撑高溢出手机竖版图样区）。选中态为选项右上角小红点（无红框）。标注点触控热区经 `::after inset:-17px` 扩到 ≥44px。改文案后需重跑 `dev/subset-fonts.py` 刷新思印宋子集。

## 验证

- `src/data/forge.test.ts` —— 数据形状、器名/出处/草稿拼装、node 环境存档回落，11 条。
- `node dev/forge-check.mjs` —— puppeteer 全流程 35 项断言（桌面 1440×900 + 手机 390×844，含 F1b 金线同宽/居中/间距几何断言），自起 Vite(5199) 与 local-server(8000)。
- `node dev/phase-restore-check.mjs` —— 第 6 步为「明清页进第十二卷返回」口径。
