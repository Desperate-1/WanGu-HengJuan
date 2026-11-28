import { Html } from '@react-three/drei';
import { useState } from 'react';
import * as THREE from 'three';

export default function Hotspots({ spots, box }: {
  spots: { at: [number, number, number]; note: string }[];
  box: THREE.Box3 | null;
}) {
  const [open, setOpen] = useState<number | null>(null);
  if (!box || !spots.length) return null;
  const size = box.getSize(new THREE.Vector3());
  return (
    <>
      {spots.map((s, i) => {
        const p: [number, number, number] = [
          box.min.x + s.at[0] * size.x,
          box.min.y + s.at[1] * size.y,
          box.min.z + s.at[2] * size.z,
        ];
        return (
          <Html key={i} position={p} center>
            <button className="wg-hotspot" onClick={() => setOpen(open === i ? null : i)}>{i + 1}</button>
            {open === i && <div className="wg-hotspot__tip">{s.note}</div>}
          </Html>
        );
      })}
    </>
  );
}