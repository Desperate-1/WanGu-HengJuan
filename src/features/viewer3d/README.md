# src/features/viewer3d/ — 3D 查看器与文物用途动画

| 文件 | 职责 |
| --- | --- |
| `ArtifactCanvas.tsx` | R3F Canvas + 模型加载（远端 Storage 路由失败时经 `fallbackUrl` 回落本地 GLB）+ 底座/灯光/OrbitControls + 热点 + 动画插槽（`animation`）与编钟摆动（`shake`） |
| `CanvasErrorBoundary.tsx` | 渲染异常兜底文案，防止整页白屏；App 以 `key={modelUrl}` 复位 |
| `Hotspots.tsx` | drei `Html` 编号热点，点击展开占位说明 |
| `UseWineAnimation.tsx` | 青铜爵温酒热气粒子（60 粒，约 3s 衰减） |
| `UseBellAnimation.tsx` | 编钟 `BellShake` 阻尼摆动（约 2.5s 归零，active 切换重新挂载即重启） |
| `triggerUse.ts` | 用途触发编排：动画回调 → 合成音效 → `recordUseSuccess` → 反馈文案 → `logEvent` 落库（失败只 warn） |
| `triggerUse.test.ts` | 编排单测（音频/接口 mock，断言计数与事件载荷） |

约束：单模型 ≤5MB；渲染目标 ≥30fps；动画 `useFrame` 必须在 Canvas 内（由 ArtifactCanvas 插槽保证）。
