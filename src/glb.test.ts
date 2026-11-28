import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
describe('占位 GLB', () => {
  afterAll(() => { rmSync('public/models/test-tmp.glb', { force: true }); });
  it('脚本生成的 GLB 含合法 glTF JSON 头', () => {
    const out = 'public/models/test-tmp.glb';
    execFileSync(process.execPath, ['scripts/make-placeholder-glb.mjs', out, '0.5', '0.5', '0.4', '1', '1.4', '1'], { cwd: process.cwd() });
    expect(existsSync(out)).toBe(true);
    const buf = readFileSync(out);
    expect(buf.toString('ascii', 0, 4)).toBe('glTF');
    expect(buf.readUInt32LE(4)).toBe(2);
    const jsonLen = buf.readUInt32LE(12);
    const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
    expect(json.asset.version).toBe('2.0');
    expect(json.meshes.length).toBeGreaterThan(0);
    expect(json.accessors[0].count).toBe(36);
  });
});