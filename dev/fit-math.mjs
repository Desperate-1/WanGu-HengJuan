// 离线复核取景数学：解析 GLB 的 POSITION accessor min/max + 节点世界变换得 AABB，
// 按 ArtifactCanvas 同款算法迭代，输出收敛后投影包围盒高/宽占比与中心偏差。
// 用法：node dev/fit-math.mjs [canvasW] [canvasH]
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

const CW = Number(process.argv[2] ?? 384);
const CH = Number(process.argv[3] ?? 640);

const FIT_H = 0.62, FIT_W = 0.86, FIT_H_FLAT = 0.70;
const VIEW_DIR = new THREE.Vector3(0, 1.5, 6).normalize();
const F = VIEW_DIR.clone().negate();
const R = new THREE.Vector3().crossVectors(F, new THREE.Vector3(0, 1, 0)).normalize();
const U = new THREE.Vector3().crossVectors(R, F).normalize();
const fov = 45;

function glbAABB(file) {
  const buf = readFileSync(file);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const box = new THREE.Box3();
  const m = new THREE.Matrix4();
  const walk = (nodeIdx, parent) => {
    const n = json.nodes[nodeIdx];
    const local = new THREE.Matrix4();
    if (n.matrix) local.fromArray(n.matrix);
    else local.compose(
      new THREE.Vector3(...(n.translation ?? [0, 0, 0])),
      new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
      new THREE.Vector3(...(n.scale ?? [1, 1, 1])),
    );
    const world = parent.clone().multiply(local);
    if (n.mesh !== undefined) {
      for (const prim of json.meshes[n.mesh].primitives) {
        const acc = json.accessors[prim.attributes.POSITION];
        if (!acc?.min || !acc?.max) continue;
        const b = new THREE.Box3(
          new THREE.Vector3(...acc.min), new THREE.Vector3(...acc.max),
        ).applyMatrix4(world);
        box.union(b);
      }
    }
    for (const c of n.children ?? []) walk(c, world);
  };
  const scene = json.scenes[json.scene ?? 0];
  for (const r of scene.nodes) walk(r, new THREE.Matrix4());
  return box;
}

function fit(box) {
  const c = box.getCenter(new THREE.Vector3());
  const s = box.getSize(new THREE.Vector3());
  const aspect = Math.max(0.2, CW / CH);
  const tanH = Math.tan(((fov * Math.PI) / 180) / 2);
  const flat = s.y < Math.max(s.x, s.z) * 0.35;
  const limitH = flat ? FIT_H_FLAT : FIT_H;
  const corners = Array.from({ length: 8 }, (_, k) => new THREE.Vector3(
    (k & 1) ? box.max.x : box.min.x,
    (k & 2) ? box.max.y : box.min.y,
    (k & 4) ? box.max.z : box.min.z,
  ));
  const project = (camPos) => {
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
  let D = new THREE.Vector3(0, 1.5, 6).distanceTo(c) || 6;
  for (let i = 0; i < 12; i++) {
    const e = project(c.clone().addScaledVector(VIEW_DIR, D));
    const k = Math.max((e.x1 - e.x0) / (2 * FIT_W), (e.y1 - e.y0) / (2 * limitH));
    D *= k;
    if (Math.abs(k - 1) < 0.002) break;
  }
  const e = project(c.clone().addScaledVector(VIEW_DIR, D));
  return {
    flat, D,
    projH: (e.y1 - e.y0) / 2,   // 已按半高归一（除以 tanH 后即画布占比）
    projW: (e.x1 - e.x0) / 2,
    centerY: (e.y0 + e.y1) / 2, // shift 归正前残差，shift 后为 0
    centerX: (e.x0 + e.x1) / 2,
    size: s, boxCenterY: c.y,
  };
}

const FILES = {
  爵: 'jue', 编钟: 'zhong', 兵马俑: 'bingmayong', 富春山居图: 'fuchun', 珐琅彩瓶: 'falangcai',
  清明上河图: 'qingming', 昭陵六骏: 'liujun',
};
console.log(`canvas ${CW}x${CH} aspect=${(CW / CH).toFixed(3)}`);
for (const [name, id] of Object.entries(FILES)) {
  const box = glbAABB(`public/models/${id}.glb`);
  const r = fit(box);
  const pct = v => (v * 100).toFixed(1) + '%';
  console.log(
    `${name}(${id})  AABB=${r.size.x.toFixed(2)}x${r.size.y.toFixed(2)}x${r.size.z.toFixed(2)} cy=${r.boxCenterY.toFixed(2)} flat=${r.flat} D=${r.D.toFixed(2)} ` +
    `投影高=${pct(r.projH)} 投影宽=${pct(r.projW)} 归正前中心=(${pct(r.centerX)},${pct(r.centerY)})`,
  );
}
