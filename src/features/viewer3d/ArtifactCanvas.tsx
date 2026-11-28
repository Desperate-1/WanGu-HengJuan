import { Component, Suspense, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF, Html } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { ThreeEvent } from '@react-three/fiber';
import Hotspots from './Hotspots';
import { BellShake } from './UseBellAnimation';
import { MotionLayer } from './motions';
import type { MotionKind } from '../../data/interactions';

const FIT_H = 0.62;      // 普通器物：投影包围盒高度 / 画布高度
const FIT_W = 0.86;      // 所有器物：投影宽度上限
const FIT_H_FLAT = 0.70; // 扁长件（两卷、盘）高度只做防爆上限，实际由宽度决定
const VIEW_DIR = new THREE.Vector3(0, 1.5, 6).normalize(); // 从 target 指向相机的方向
const F = VIEW_DIR.clone().negate();                        // 相机前向
const R = new THREE.Vector3().crossVectors(F, new THREE.Vector3(0, 1, 0)).normalize();
const U = new THREE.Vector3().crossVectors(R, F).normalize();

function Model({ url, onScene }: { url: string; onScene: (s: THREE.Object3D) => void }) {
  const { scene } = useGLTF(url);
  useEffect(() => { onScene(scene); }, [scene, onScene]);
  return <primitive object={scene} />;
}

// Task 9 additive：云端 Storage 模型加载失败（离线 / 冻结预览不跑 Function）时，
// 内层边界回退到随 dist 打包的本地 /models/ 副本；外层 CanvasErrorBoundary 仍兜底彻底损坏。
class ModelBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function ModelWithFallback({ modelUrl, fallbackUrl, shake, onScene }: { modelUrl: string; fallbackUrl?: string; shake?: boolean; onScene: (s: THREE.Object3D) => void }) {
  const primary = shake ? <BellShake active><Model url={modelUrl} onScene={onScene} /></BellShake> : <Model url={modelUrl} onScene={onScene} />;
  if (!fallbackUrl) return primary;
  const backup = shake ? <BellShake active><Model url={fallbackUrl} onScene={onScene} /></BellShake> : <Model url={fallbackUrl} onScene={onScene} />;
  return <ModelBoundary key={modelUrl} fallback={backup}>{primary}</ModelBoundary>;
}

// FitCamera 必须作为 <OrbitControls> 的后继兄弟渲染：layout effect 按兄弟顺序执行，
// 取景时 controlsRef.current 已挂好，target/min/maxDistance 才能一次落位。
function FitCamera({ scene, onBox, controlsRef }: {
  scene: THREE.Object3D | null;
  onBox: (b: THREE.Box3) => void;
  controlsRef: RefObject<OrbitControlsImpl | null>;
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  useLayoutEffect(() => {
    if (!scene || !size.width || !size.height) return;
    const box = new THREE.Box3().setFromObject(scene);
    if (box.isEmpty()) return;
    onBox(box);
    const c = box.getCenter(new THREE.Vector3());
    const s = box.getSize(new THREE.Vector3());
    const aspect = Math.max(0.2, size.width / size.height);
    const tanH = Math.tan(((camera.fov * Math.PI) / 180) / 2);
    const flat = s.y < Math.max(s.x, s.z) * 0.35;      // 富春/清明/盘类
    const limitH = flat ? FIT_H_FLAT : FIT_H;
    const corners = Array.from({ length: 8 }, (_, k) => new THREE.Vector3(
      (k & 1) ? box.max.x : box.min.x,
      (k & 2) ? box.max.y : box.min.y,
      (k & 4) ? box.max.z : box.min.z,
    ));
    const project = (camPos: THREE.Vector3) => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of corners) {
        const d = p.clone().sub(camPos);
        const depth = d.dot(F);
        const x = d.dot(R) / (depth * tanH * aspect);
        const y = d.dot(U) / (depth * tanH);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      return { x0, x1, y0, y1 };
    };
    let D = camera.position.distanceTo(c) || 6;
    for (let i = 0; i < 12; i++) {
      const e = project(c.clone().addScaledVector(VIEW_DIR, D));
      const k = Math.max((e.x1 - e.x0) / (2 * FIT_W), (e.y1 - e.y0) / (2 * limitH));
      D *= k;
      if (Math.abs(k - 1) < 0.002) break;
    }
    // 把投影包围盒中心推回画布正中：相机与 target 同步平移，方向不变
    const e = project(c.clone().addScaledVector(VIEW_DIR, D));
    const shift = U.clone().multiplyScalar(((e.y0 + e.y1) / 2) * D * tanH)
      .add(R.clone().multiplyScalar(((e.x0 + e.x1) / 2) * D * tanH * aspect));
    const target = c.clone().add(shift);
    camera.position.copy(target).addScaledVector(VIEW_DIR, D);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    const controls = controlsRef.current;
    if (controls) {
      controls.target.copy(target);
      controls.minDistance = D * 0.3;
      controls.maxDistance = D * 2;
      controls.update();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, camera, size.width, size.height]);
  return null;
}

export interface Spot { at: [number, number, number]; note: string }

export default function ArtifactCanvas({ modelUrl, fallbackUrl, spots, animation, shake, onActivate, motions, motionActive }: {
  modelUrl: string; fallbackUrl?: string; spots?: Spot[]; animation?: ReactNode; shake?: boolean;
  onActivate?: () => void; motions?: MotionKind[]; motionActive?: boolean;
}) {
  const down = useRef<{ x: number; y: number; t: number } | null>(null);
  const wasDrag = useRef(false);
  const lastFire = useRef(-Infinity);
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const [scene, setScene] = useState<THREE.Object3D | null>(null);
  const [box, setBox] = useState<THREE.Box3 | null>(null);
  const onPointerDown = (e: ReactPointerEvent) => { down.current = { x: e.clientX, y: e.clientY, t: performance.now() }; };
  // 位移 >6px 或按压 >400ms 视为 OrbitControls 拖拽，不触发激活
  const onPointerUp = (e: ReactPointerEvent) => {
    const d = down.current;
    wasDrag.current = !d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.t > 400;
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!onActivate || wasDrag.current) return;
    const now = performance.now();
    if (now - lastFire.current < 600) return;
    lastFire.current = now;
    e.stopPropagation();
    onActivate();
  };
  return (
    <div style={{ width: '100%', height: '100%' }} onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
      <Canvas camera={{ position: [0, 1.5, 6], fov: 45 }} style={{ width: '100%', height: '100%' }}>
        <ambientLight intensity={0.5} />
        <directionalLight position={[3, 5, 2]} intensity={1.2} />
        <Suspense fallback={<Html center>加载中…</Html>}>
          <group onClick={onClick}>
            <MotionLayer kinds={motions ?? []} active={motionActive ?? false}>
              <ModelWithFallback modelUrl={modelUrl} fallbackUrl={fallbackUrl} shake={shake} onScene={setScene} />
            </MotionLayer>
          </group>
          {spots && <Hotspots spots={spots} box={box} />}
          {animation}
          {/* 降级记录（2026-11-08，Task 2 沿用）：brief 的 Environment preset="city" 需外网 HDR，
              本机网络被墙（raw.githack.com ERR_CONNECTION_TIMED_OUT 导致 Canvas 崩溃），改纯灯光。
              展台圆柱底座按 2026-11-10 视觉重构要求隐藏（曾置于 [0,-0.85,0]，如需恢复从 git 历史取回）。 */}
        </Suspense>
        <OrbitControls ref={controlsRef} enablePan />
        <FitCamera scene={scene} onBox={setBox} controlsRef={controlsRef} />
      </Canvas>
    </div>
  );
}