import { useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export function BellShake({ active, children }: { active: boolean; children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const start = useRef<number | null>(null);
  useFrame(({ clock }) => {
    if (!group.current) return;
    if (active && start.current === null) start.current = clock.elapsedTime;
    if (!active) { start.current = null; group.current.rotation.z = 0; return; }
    const t = clock.elapsedTime - (start.current ?? clock.elapsedTime);
    group.current.rotation.z = t > 2.5 ? 0 : Math.sin(t * 18) * 0.08 * Math.exp(-t * 1.6);
  });
  return <group ref={group}>{children}</group>;
}