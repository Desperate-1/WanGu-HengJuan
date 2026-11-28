import { useEffect, useMemo, useRef, type ComponentType, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { MotionKind } from '../../data/interactions';
import { BellShake } from './UseBellAnimation';

export { BellShake as Shake } from './UseBellAnimation';

export interface MotionProps { active: boolean; children: ReactNode }

const prefersReduced = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// active 由外部定时器控制；t 在窗口内为已播秒数，窗口外为 -1
function useMotionTime(active: boolean, duration: number) {
  const start = useRef<number | null>(null);
  const t = useRef(-1);
  useFrame(({ clock }) => {
    if (active && start.current === null) start.current = clock.elapsedTime;
    if (!active) start.current = null;
    const e = start.current === null ? -1 : clock.elapsedTime - start.current;
    t.current = e >= 0 && e < duration ? e : -1;
  });
  return t;
}

const easeInOut = (p: number) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);

export function Spin({ active, children }: MotionProps) {
  const group = useRef<THREE.Group>(null);
  const reduced = useMemo(prefersReduced, []);
  const t = useMotionTime(active, 2.4);
  useFrame(() => {
    if (!group.current) return;
    group.current.rotation.y = reduced || t.current < 0 ? 0 : Math.PI * 2 * easeInOut(t.current / 2.4);
  });
  return <group ref={group}>{children}</group>;
}

export function Lift({ active, children }: MotionProps) {
  const group = useRef<THREE.Group>(null);
  const reduced = useMemo(prefersReduced, []);
  const t = useMotionTime(active, 2);
  useFrame(() => {
    if (!group.current) return;
    group.current.position.y = reduced || t.current < 0 ? 0 : 0.15 * Math.sin(Math.PI * (t.current / 2));
  });
  return <group ref={group}>{children}</group>;
}

export function Tilt({ active, children }: MotionProps) {
  const group = useRef<THREE.Group>(null);
  const reduced = useMemo(prefersReduced, []);
  const t = useMotionTime(active, 1.4);
  useFrame(() => {
    if (!group.current) return;
    group.current.rotation.z = reduced || t.current < 0 ? 0 : (Math.PI / 15) * Math.sin(Math.PI * (t.current / 1.4));
  });
  return <group ref={group}>{children}</group>;
}

export function Unfold({ active, children }: MotionProps) {
  const group = useRef<THREE.Group>(null);
  const reduced = useMemo(prefersReduced, []);
  const t = useMotionTime(active, 1.2);
  useFrame(() => {
    if (!group.current) return;
    group.current.scale.x = reduced || t.current < 0 ? 1 : 0.4 + 0.6 * easeOut(t.current / 1.2);
  });
  return <group ref={group}>{children}</group>;
}

export function Rock({ active, children }: MotionProps) {
  const group = useRef<THREE.Group>(null);
  const reduced = useMemo(prefersReduced, []);
  const t = useMotionTime(active, 0.8);
  useFrame(() => {
    if (!group.current) return;
    group.current.rotation.z = reduced || t.current < 0 ? 0 : Math.sin(t.current * 23.6) * 0.06 * (1 - t.current / 0.8);
  });
  return <group ref={group}>{children}</group>;
}

function Particles({ active, kind }: { active: boolean; kind: 'steam' | 'dust' }) {
  const points = useRef<THREE.Points>(null);
  const reduced = useMemo(prefersReduced, []);
  const t = useMotionTime(active, 2.4);
  const count = kind === 'steam' ? 40 : 50;
  const seeds = useMemo(() => Array.from({ length: count }, () => ({
    x: (Math.random() - 0.5), z: (Math.random() - 0.5), y: Math.random(), speed: 0.4 + Math.random() * 0.6,
  })), [count]);
  const positions = useMemo(() => new Float32Array(count * 3), [count]);
  useFrame(() => {
    if (!points.current) return;
    const el = t.current;
    const visible = !reduced && el >= 0;
    points.current.visible = visible;
    if (!visible) return;
    seeds.forEach((s, i) => {
      if (kind === 'steam') {
        const y = (el * s.speed + s.y) % 1.2;
        positions[i * 3] = s.x * 0.4 * (1 + y * 0.5);
        positions[i * 3 + 1] = 0.5 + y;
        positions[i * 3 + 2] = s.z * 0.4 * (1 + y * 0.5);
      } else {
        const r = 0.25 + el * 0.7 * s.speed;
        positions[i * 3] = s.x * r * 2;
        positions[i * 3 + 1] = 0.2 + s.y * 0.7 + el * 0.12;
        positions[i * 3 + 2] = s.z * r * 2;
      }
    });
    points.current.geometry.attributes.position.needsUpdate = true;
    (points.current.material as THREE.PointsMaterial).opacity = Math.max(0, 0.65 * (1 - el / 2.4));
  });
  return (
    <points ref={points} visible={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={kind === 'steam' ? 0.05 : 0.035} color={kind === 'steam' ? '#e8e0d0' : '#b8a888'} transparent opacity={0.65} depthWrite={false} />
    </points>
  );
}

export function Steam({ active, children }: MotionProps) {
  return (
    <group>
      {children}
      <Particles active={active} kind="steam" />
    </group>
  );
}

export function Dust({ active, children }: MotionProps) {
  return (
    <group>
      {children}
      <Particles active={active} kind="dust" />
    </group>
  );
}

export function Sweep({ children }: MotionProps) { return <group>{children}</group>; }

interface SavedEmissive { m: THREE.MeshStandardMaterial; e: number; i: number }

export function Glow({ active, children }: MotionProps) {
  const group = useRef<THREE.Group>(null);
  const saved = useRef<SavedEmissive[] | null>(null);
  const start = useRef<number | null>(null);
  const reduced = useMemo(prefersReduced, []);
  // useGLTF 缓存共享材质：卸载时必须还原，否则切回该器物时高亮残留
  useEffect(() => () => {
    saved.current?.forEach(({ m, e, i }) => { m.emissive.setHex(e); m.emissiveIntensity = i; });
    saved.current = null;
  }, []);
  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    const restore = () => {
      saved.current?.forEach(({ m, e, i }) => { m.emissive.setHex(e); m.emissiveIntensity = i; });
      saved.current = null;
    };
    if (!active) { start.current = null; restore(); return; }
    if (start.current === null) {
      start.current = clock.elapsedTime;
      const list: SavedEmissive[] = [];
      g.traverse(o => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach(mm => {
          const m = mm as THREE.MeshStandardMaterial;
          if (m?.emissive) { list.push({ m, e: m.emissive.getHex(), i: m.emissiveIntensity }); m.emissive.setHex(0xffc46b); }
        });
      });
      saved.current = list;
    }
    const el = clock.elapsedTime - start.current;
    if (el >= 1.5) { restore(); return; }
    const k = reduced ? 1 : Math.sin(Math.PI * (el / 1.5));
    saved.current?.forEach(({ m }) => { m.emissiveIntensity = k; });
  });
  return <group ref={group}>{children}</group>;
}

const MOTION_COMPONENTS: Record<MotionKind, ComponentType<MotionProps>> = {
  steam: Steam, dust: Dust, sweep: Sweep, spin: Spin, lift: Lift,
  tilt: Tilt, unfold: Unfold, rock: Rock, glow: Glow, shake: BellShake,
};

export function MotionLayer({ kinds, active, children }: { kinds: MotionKind[]; active: boolean; children: ReactNode }) {
  return kinds.slice(0, 2).reduceRight<ReactNode>((acc, k) => {
    const C = MOTION_COMPONENTS[k];
    return <C active={active}>{acc}</C>;
  }, children);
}