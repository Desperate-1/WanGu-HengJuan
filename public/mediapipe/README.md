# public/mediapipe — MediaPipe 本地化资产

Task 4（A4）产物。手势/面部 landmarks 全部走本地资产，运行时**零外网请求**（模型本地化是手势检测 ≤30fps 的前提）。

- 消费方：`src/features/gesture/mediapipeLoader.ts`（`loadFaceLandmarker` / `loadHandLandmarker` 单例）
- 路径约定：WASM `/mediapipe/wasm`，模型 `/mediapipe/models/*.task`
- 版本：WASM 来自 `@mediapipe/tasks-vision@0.10.14`（与 package.json 锁定版本一致）；模型为 MediaPipe 官方 float16/1

## 资产清单与来源（2026-11-08 落盘，读回校验通过）

| 文件 | 字节数 | 来源 |
| --- | ---: | --- |
| wasm/vision_wasm_internal.js | 209,826 | node_modules 复制（jsdelivr 被墙预案） |
| wasm/vision_wasm_internal.wasm | 9,423,986 | node_modules 复制（同上） |
| wasm/vision_wasm_nosimd_internal.js | 209,735 | node_modules 复制（同上） |
| wasm/vision_wasm_nosimd_internal.wasm | 9,294,247 | node_modules 复制（同上） |
| models/face_landmarker.task | 3,758,596 | storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task |
| models/hand_landmarker.task | 7,819,105 | storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task |

SHA-256：

```
9440cf0cc0cea21800e31581ec32aeedcc5fbf9df4509796bbc7d3f99e52ab9c  wasm/vision_wasm_internal.js
f82a8e6c05e08a44cc9f9e7ec5f845935bcbb1b1500ebe8c2f4812fb4e2917dc  wasm/vision_wasm_internal.wasm
abe9b6fbeaf86fcb53a5edce3926c82ccb0619e18fed4d9d9ce561ee7f55e054  wasm/vision_wasm_nosimd_internal.js
38b61feab2fd7934e05cbe9f68baa308978a5e3b7f85c1913bb8ae89b8ef8b97  wasm/vision_wasm_nosimd_internal.wasm
64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff  models/face_landmarker.task
fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1  models/hand_landmarker.task
```

魔数校验：`.wasm` 以 `\0asm`（0061736d）开头；`.task` 为 zip 包，头部 `0000504b0304`（2 字节 0x0000 前缀 + PK\x03\x04，官方文件原样如此）。

维护约定：二进制勿手改；升级 `@mediapipe/tasks-vision` 版本时须同步替换 wasm 并重新做浏览器加载验证。
> **2026-11-26 发布瘦身**：为满足站点发布配额，删除 `vision_wasm_nosimd_internal.js/.wasm`（~9.1MB），仅保留 SIMD 版（Chrome 91+/Safari 16.4+/Firefox 89+）。如需回滚，从 `node_modules/@mediapipe/tasks-vision/wasm/` 复制回来。
