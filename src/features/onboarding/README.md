# src/features/onboarding — 首次新手引导（第四十三轮）

11 步首访引导：沙盘 4 步 → 展馆 5 步 → 沙盘阅卷入口 1 步 → 阅卷页 1 步。
状态持久化在 localStorage（`wg-guide-step` / `wg-guide-done`），done 永久生效；
刷新按存档步续在对应页面；步骤与页面不匹配时落到该页首步，不自动跳页。

## 文件

| 文件 | 职责 |
| --- | --- |
| `onboardingState.ts` | 步骤表 / 阶段映射 / NEXT_STEP 跨页交棒表 / localStorage 读写（全部 try-catch，隐私模式回落未开始）/ `?guide=off` 绕行 |
| `GuideProvider.tsx` | Context 状态机：`enabled`、按 `stage`（selector/viewer/scroll）落步、`notifyPhaseChange`（章节切换步进）、`notifyModelActivated`（点文物后暂停 4.2s 再进手势步）、`notifyTargetMissing`（selector-prev 目标缺失兜底进 selector-pick） |
| `GuideLayer.tsx` | 视觉层：rAF 实时量目标框；压暗 SVG（羽化洞，pointer-events:none）；锁定层（clip-path evenodd，洞内放行、洞外拦截，`notch` 可在洞内重新盖回手势开关）；提示框自动摆位（left 步固定目标左侧）带纸色小尾巴；`open` 步不锁、窗口级 pointerdown 推进 |
| `onboardingState.test.ts` | 10 条单测：步骤表、阶段映射、交棒合法性、脏数据、done 持久化、抛错存储回落 |

## 层级契约

`.ps-nav` 9999 < 压暗/锁定 10000 < 金框/提示框/跳过引导 10001 < 已解锁 Toast/反馈纸签 10002。

## 绕行（dev 脚本必用）

- URL 加 `?guide=off`，或预写 `localStorage['wg-guide-done']='1'`；
- `clearGuideState()` 可清档重放（仅 dev 用）。

## 验收

`node dev/onboarding-check.mjs http://localhost:5173/`（Edge 无头 CDP，端口 9336，全新 profile 保证首访）：
覆盖 11 步文案与目标框、锁定洞内外命中、纸签 4.2s、已解锁 Toast z 序、跳过引导、
阅卷页 X/4 与 N/44 计数、字体栈回退、窄屏 390×844 不溢出、`?guide=off` 绕行；
截图落 `dev/screenshots/onboarding-*.png`。
