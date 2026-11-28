# 阶段背景卡素材（bg）

朝代选择页两张远景卡（z5，左山右云）的装饰底图，共 **10 张＝五阶段 × 山/云**。
由 `bg_gen` 从两张原图（山峦 / 云纹）按各阶段主题色做 **duotone 重上色**生成：
只换色相、保留原图明暗层次，并把整幅 alpha 封顶——**隋唐（golden）封顶 38%、其余四阶段封顶 55%**，
保证背景永远淡于建筑大卡与文物小卡，不与题签抢视觉。

阶段色与 `src/data/phases.ts` 的 `phaseThemeColor` 同源（该阶段最后一朝的 `themeColor`）。

| 文件 | 阶段 | 阶段色 | 封顶透明度 | 画面 |
|---|---|---|---|---|
| `bg-hill-bronze.webp` | 夏商周（bronze） | `#8A3324` 漆器暗红 | 55% | 左侧层叠山峦剪影 |
| `bg-cloud-bronze.webp` | 夏商周（bronze） | `#8A3324` 漆器暗红 | 55% | 右侧卷云纹带 |
| `bg-hill-imperial.webp` | 秦汉（imperial） | `#6B3F3A` 绛褐 | 55% | 左侧层叠山峦剪影 |
| `bg-cloud-imperial.webp` | 秦汉（imperial） | `#6B3F3A` 绛褐 | 55% | 右侧卷云纹带 |
| `bg-hill-golden.webp` | 隋唐（golden） | `#C83C23` 朱砂 | **38%** | 左侧层叠山峦剪影 |
| `bg-cloud-golden.webp` | 隋唐（golden） | `#C83C23` 朱砂 | **38%** | 右侧卷云纹带 |
| `bg-hill-elegant.webp` | 宋元（elegant） | `#3B546E` 青花钴蓝 | 55% | 左侧层叠山峦剪影 |
| `bg-cloud-elegant.webp` | 宋元（elegant） | `#3B546E` 青花钴蓝 | 55% | 右侧卷云纹带 |
| `bg-hill-late.webp` | 明清（late） | `#627254` 灰绿 | 55% | 左侧层叠山峦剪影 |
| `bg-cloud-late.webp` | 明清（late） | `#627254` 灰绿 | 55% | 右侧卷云纹带 |

## 规格与接入

- 格式 **WebP 带透明**，600×800；纸色由 `.ps-piece--background` 的 CSS 渐变提供，不出现白边。
- 封顶是生成参数上限；canvas 实测整幅 maxAlpha：山图 41.2%、云图 23.9%（四阶段同值），
  隋唐额外压淡——山 29.0%、云 16.1%，同侧相比恒最淡。
- 组件按 `/assets/cards/bg/bg-${side}-${groupId}.webp` 绝对路径读取（不 import）：
  `BACKGROUND_SLOTS[0]`（左后）挂 `hill`、`[1]`（右后）挂 `cloud`，`groupId` 取当前阶段。
- `.ps-bg-img` 铺满整卡（inset 0、100%×100%），纯装饰、pointer-events:none、不接事件。
- 隋唐朱砂是全站唯一高彩度点，故这一组额外压淡到 38%，避免背景抢过前景。
- 存在性断言：`src/components/cardAssets.test.ts`（五阶段 × 山/云共 10 条路径）。