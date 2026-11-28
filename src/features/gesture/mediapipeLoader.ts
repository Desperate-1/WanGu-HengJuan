import { FaceLandmarker, HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

// brief 原稿写作 Promise<FilesetResolver>，但 forVisionTasks 实际返回 Promise<WasmFileset>
// （WasmFileset 未从包导出），故用 ReturnType 推导，行为与 brief 完全一致
let vision: ReturnType<typeof FilesetResolver.forVisionTasks> | null = null;
const fileset = () => vision ??= FilesetResolver.forVisionTasks('/mediapipe/wasm');

// 发布包配额装不下两个 .task（11MB）：线上经 Function 从 Site Storage 读取，本地 dev 仍读 public。
const TASK_BASE = import.meta.env.MODE === 'sites' ? '/functions/v1/app/api/assets/mediapipe/' : '/mediapipe/models/';

let face: Promise<FaceLandmarker> | null = null;
export function loadFaceLandmarker(): Promise<FaceLandmarker> {
  return face ??= fileset().then(v => FaceLandmarker.createFromOptions(v, {
    baseOptions: { modelAssetPath: `${TASK_BASE}face_landmarker.task` },
    runningMode: 'VIDEO', numFaces: 1,
  }));
}

let hand: Promise<HandLandmarker> | null = null;
export function loadHandLandmarker(): Promise<HandLandmarker> {
  return hand ??= fileset().then(v => HandLandmarker.createFromOptions(v, {
    baseOptions: { modelAssetPath: `${TASK_BASE}hand_landmarker.task` },
    runningMode: 'VIDEO', numHands: 1,
  }));
}
