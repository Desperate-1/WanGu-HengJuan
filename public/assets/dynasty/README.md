# public/assets/dynasty/ — 展馆页朝代底纹（定稿 · 整幅不裁）

五张按阶段分的整屏底纹，供 `ArtifactView`（`.wg-app`）按 `data-era` 取用。
生成脚本 [`assets/dynasty-bg/tools/make_full.py`](https://github.com/Desperate-1/WanGuHengJuan/blob/54833370b7c8dc2905eb17584a213bfc6bcff52d/assets/dynasty-bg/tools/make_full.py)，过程与对比图见
[`assets/dynasty-bg/README.md`](https://github.com/Desperate-1/WanGuHengJuan/blob/54833370b7c8dc2905eb17584a213bfc6bcff52d/assets/dynasty-bg/README.md)。

| 文件 | 规格 | 用于朝代 | 大小 |
| --- | --- | --- | --- |
| `bg-xia-shang-zhou.webp` | 2560×1471（原比例整幅，未裁）q82 | 夏 `xia` · 商 `shang` · 周 `zhou` | 248KB |
| `bg-qin-han.webp` | 同上 | 秦 `qin` · 汉 `han` | 267KB |
| `bg-sui-tang.webp` | 同上 | 隋 `sui` · 唐 `tang` | 225KB |
| `bg-song-yuan.webp` | 同上 | 宋 `song` · 元 `yuan` | 228KB |
| `bg-ming-qing.webp` | 同上 | 明 `ming` · 清 `qing` | 232KB |

合计 **1.2MB**。

## 口径（定稿 2026-11-23）

1. **只调纸**：逐通道等比缩放，纸白从原图 `#FBFAF3`（249.7）落到 **`#F4F1EA`（241.1）**，
   与 `--site-bg` 完全一致；纹样对比按同比例保留（约 -3%），**不加暖、不做旧、不加暗角、无颗粒**。
2. **不裁**：保留原 2560×1471 整幅。页面用 `background-size: contain` 完整显示；比例不符时四周留白，
   因为纸色已与 `--paper` 相同，留白与页面同色、**接缝不可见**（不能改用 `cover`——那就是裁剪）。
3. **不做中缝留白**、不做蒙版：纹样原样铺开。
4. 不需要 `filter`、`mix-blend-mode`、`multiply`；也不要再压缩或转格式。
5. 竖屏同一套规则，不做单独处理。

## 接入

`ArtifactView` 根节点已带 `data-era`，**纯 CSS 即可**，不碰任何 `.tsx`。
可直接交给 Qoder 的提示词：[`docs/交给Qoder-朝代底纹.md`](https://github.com/Desperate-1/WanGuHengJuan/blob/54833370b7c8dc2905eb17584a213bfc6bcff52d/docs/%E4%BA%A4%E7%BB%99Qoder-%E6%9C%9D%E4%BB%A3%E5%BA%95%E7%BA%B9.md)。
