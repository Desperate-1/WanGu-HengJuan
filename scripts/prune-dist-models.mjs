// 发布包配额装不下 60MB 文物模型 + 11MB .task：dist 构建后剔除，线上改由 Function 从 Site Storage 流式下发。
// 本地 dev 不受影响（Vite 直接服务 public/models 与 public/mediapipe）。4 个占位 GLB 保留在 dist（seed a1–a4 兜底）。
import { rmSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const modelsDir = fileURLToPath(new URL('../dist/models', import.meta.url));
let pruned = 0;
try {
  for (const f of readdirSync(modelsDir)) {
    if (!f.startsWith('placeholder-') || !f.endsWith('.glb')) {
      rmSync(join(modelsDir, f), { force: true });
      pruned++;
    }
  }
  console.log(`[prune-dist-models] pruned ${pruned} glb files, placeholders kept`);
} catch {
  console.log('[prune-dist-models] dist/models absent, nothing to prune');
}

const taskDir = fileURLToPath(new URL('../dist/mediapipe/models', import.meta.url));
let prunedTasks = 0;
try {
  for (const f of readdirSync(taskDir)) {
    if (f.endsWith('.task')) {
      rmSync(join(taskDir, f), { force: true });
      prunedTasks++;
    }
  }
  console.log(`[prune-dist-models] pruned ${prunedTasks} task files`);
} catch {
  console.log('[prune-dist-models] dist/mediapipe/models absent, nothing to prune');
}
