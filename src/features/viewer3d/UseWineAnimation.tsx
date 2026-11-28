import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export default function UseWineAnimation({ active }: { active: boolean }) {
  const points = useRef<THREE.Points>(null);
  const start = useRef<number | null>(null);
  const seeds = useMemo(() => Array.from({ length: 60 }, () => ({
    x: (Math.random() - 0.5) * 0.5, z: (Math.random() - 0.5) * 0.5, speed: 0.3 + Math.random() * 0.5,
  })), []);
  const positions = useMemo(() => new Float32Array(60 * 3), []);

  useFrame(({ clock }) => {
    if (!points.current) return;
    if (active && start.current === null) start.current = clock.elapsedTime;
    if (!active) start.current = null;
    const t = start.current === null ? -1 : clock.elapsedTime - start.current;
    const visible = t >= 0 && t < 3;
    points.current.visible = visible;
    if (!visible) return;
    seeds.forEach((s, i) => {
      const y = ((t * s.speed + i * 0.05) % 1.2);
      positions[i * 3] = s.x * (1 + y * 0.4);
      positions[i * 3 + 1] = 0.6 + y;
      positions[i * 3 + 2] = s.z * (1 + y * 0.4);
    });
    points.current.geometry.attributes.position.needsUpdate = true;
    (points.current.material as THREE.PointsMaterial).opacity = Math.max(0, 0.7 - t * 0.2);
  });

  return (
    <points ref={points} visible={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.05} color="#e8e0d0" transparent opacity={0.7} depthWrite={false} />
    </points>
  );
}