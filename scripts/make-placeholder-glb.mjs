// 占位 GLB 生成脚本（占位，待 B 替换/终审）
// 用法：node scripts/make-placeholder-glb.mjs <out> <r> <g> <b> <sx> <sy> <sz>
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
const [out, r, g, b, sx, sy, sz] = process.argv.slice(2);
const X = Number(sx) / 2, Y = Number(sy) / 2, Z = Number(sz) / 2;
const faces = [
  { n: [0, 0, 1], v: [[-X, -Y, Z], [X, -Y, Z], [X, Y, Z], [-X, Y, Z]] },
  { n: [0, 0, -1], v: [[X, -Y, -Z], [-X, -Y, -Z], [-X, Y, -Z], [X, Y, -Z]] },
  { n: [1, 0, 0], v: [[X, -Y, Z], [X, -Y, -Z], [X, Y, -Z], [X, Y, Z]] },
  { n: [-1, 0, 0], v: [[-X, -Y, -Z], [-X, -Y, Z], [-X, Y, Z], [-X, Y, -Z]] },
  { n: [0, 1, 0], v: [[-X, Y, Z], [X, Y, Z], [X, Y, -Z], [-X, Y, -Z]] },
  { n: [0, -1, 0], v: [[-X, -Y, -Z], [X, -Y, -Z], [X, -Y, Z], [-X, -Y, Z]] },
];
const pos = [], nor = [];
for (const f of faces) {
  const [a, bb, c, d] = f.v;
  for (const tri of [[a, bb, c], [a, c, d]]) for (const p of tri) { pos.push(...p); nor.push(...f.n); }
}
const posB = Buffer.from(new Float32Array(pos).buffer);
const norB = Buffer.from(new Float32Array(nor).buffer);
const bin = Buffer.concat([posB, norB]);
const mins = [-X, -Y, -Z], maxs = [X, Y, Z];
const json = {
  asset: { version: '2.0', generator: 'wangu-placeholder' },
  scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'placeholder' }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, material: 0, mode: 4 }] }],
  materials: [{ pbrMetallicRoughness: { baseColorFactor: [Number(r), Number(g), Number(b), 1], metallicFactor: 0.3, roughnessFactor: 0.6 } }],
  accessors: [
    { bufferView: 0, componentType: 5126, count: 36, type: 'VEC3', min: mins, max: maxs },
    { bufferView: 1, componentType: 5126, count: 36, type: 'VEC3' },
  ],
  bufferViews: [
    { buffer: 0, byteOffset: 0, byteLength: posB.length },
    { buffer: 0, byteOffset: posB.length, byteLength: norB.length },
  ],
  buffers: [{ byteLength: bin.length }],
};
let jsonB = Buffer.from(JSON.stringify(json), 'utf8');
while (jsonB.length % 4) jsonB = Buffer.concat([jsonB, Buffer.from(' ')]);
let binPad = bin;
while (binPad.length % 4) binPad = Buffer.concat([binPad, Buffer.from([0])]);
const total = 12 + 8 + jsonB.length + 8 + binPad.length;
const header = Buffer.alloc(12);
header.write('glTF', 0, 'ascii'); header.writeUInt32LE(2, 4); header.writeUInt32LE(total, 8);
const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonB.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
const bh = Buffer.alloc(8); bh.writeUInt32LE(binPad.length, 0); bh.writeUInt32LE(0x004e4942, 4);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.concat([header, jh, jsonB, bh, binPad]));
console.log('written', out, total, 'bytes');