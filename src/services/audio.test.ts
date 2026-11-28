import { describe, it, expect } from 'vitest';
import {
  bellPartials, warmWineParams, dbToGain, scaleNote, bellDoublePartials,
  unlockTriadFreqs, duckTargetGain, paperRustleParams, chipTapParams, GROUP_TONIC_HZ, PENTATONIC_SEMITONES,
} from './audio';
import { SOUNDSCAPE_TABLE, SCENE_FADE_IN_SEC, SCENE_FADE_OUT_SEC } from './soundscape';

describe('音效参数', () => {
  it('钟声非谐泛音比例固定', () => {
    const p = bellPartials(220);
    expect(p[0]).toBeCloseTo(220, 1);
    expect(p[1]).toBeCloseTo(607.2, 1);
    expect(p[2]).toBeCloseTo(1188, 1);
    expect(p[3]).toBeCloseTo(1958, 1);
  });
  it('温酒参数在合理范围', () => {
    const p = warmWineParams();
    expect(p.fromHz).toBeLessThan(p.toHz);
    expect(p.durationSec).toBeGreaterThan(0.5);
  });
});

describe('dbToGain / duck', () => {
  it('0dB=1，−6dB≈0.5，−26dB≈0.05', () => {
    expect(dbToGain(0)).toBeCloseTo(1, 6);
    expect(dbToGain(-6)).toBeCloseTo(0.5012, 3);
    expect(dbToGain(-26)).toBeCloseTo(0.0501, 3);
  });
  it('duck 目标增益 = −amountDb', () => {
    expect(duckTargetGain(6)).toBeCloseTo(dbToGain(-6), 6);
    expect(duckTargetGain(0)).toBeCloseTo(1, 6);
  });
});

describe('scaleNote 五声调式（5 组 × 5 级）', () => {
  const groups = ['bronze', 'imperial', 'golden', 'elegant', 'late'] as const;
  it('度 0 = 组主音', () => {
    for (const g of groups) expect(scaleNote(g, 0, 0)).toBeCloseTo(GROUP_TONIC_HZ[g], 6);
  });
  it('每级按宫商角徵羽 0/2/4/7/9 半音偏移', () => {
    for (const g of groups) {
      for (let d = 0; d < 5; d++) {
        const expected = GROUP_TONIC_HZ[g] * Math.pow(2, PENTATONIC_SEMITONES[d] / 12);
        expect(scaleNote(g, d, 0)).toBeCloseTo(expected, 6);
      }
    }
  });
  it('八度翻倍、度数按 mod 5 回绕（同八度内）', () => {
    expect(scaleNote('bronze', 0, 1)).toBeCloseTo(GROUP_TONIC_HZ.bronze * 2, 6);
    expect(scaleNote('bronze', 5, 0)).toBeCloseTo(GROUP_TONIC_HZ.bronze, 6);
    expect(scaleNote('bronze', -1, 0)).toBeCloseTo(scaleNote('bronze', 4, 0), 6);
  });
  it('主音表：bronze=羽A3、imperial=宫C4、golden=徵G3、elegant=商D4、late=角E4', () => {
    expect(GROUP_TONIC_HZ.bronze).toBeCloseTo(220, 1);
    expect(GROUP_TONIC_HZ.imperial).toBeCloseTo(261.6, 0);
    expect(GROUP_TONIC_HZ.golden).toBeCloseTo(196, 1);
    expect(GROUP_TONIC_HZ.elegant).toBeCloseTo(293.7, 0);
    expect(GROUP_TONIC_HZ.late).toBeCloseTo(329.6, 0);
  });
});

describe('bellDoublePartials 编钟双音', () => {
  it('第一组 = 原 4 非谐泛音；第二组基频 +300 音分、同泛音列', () => {
    const d = bellDoublePartials(220);
    expect(d.first).toEqual(bellPartials(220));
    const second = 220 * Math.pow(2, 300 / 1200);
    expect(d.second[0]).toBeCloseTo(second, 3);
    expect(d.second[1]).toBeCloseTo(second * 2.76, 2);
    expect(d.second.length).toBe(4);
  });
  it('第二组延迟 90ms、音量 0.7', () => {
    const d = bellDoublePartials(220);
    expect(d.secondDelaySec).toBeCloseTo(0.09, 6);
    expect(d.secondAmpScale).toBeCloseTo(0.7, 6);
  });
});

describe('unlockTriadFreqs 解锁三音', () => {
  it('1→4→5 = 五声度 0/3/4，按朝代主音移调', () => {
    expect(unlockTriadFreqs('d1')).toEqual([0, 3, 4].map(d => scaleNote('bronze', d, 0)));
    expect(unlockTriadFreqs('d2')).toEqual([0, 3, 4].map(d => scaleNote('imperial', d, 0)));
    expect(unlockTriadFreqs('d3')).toEqual([0, 3, 4].map(d => scaleNote('golden', d, 0)));
    expect(unlockTriadFreqs('unknown')).toEqual(unlockTriadFreqs('d2'));
  });
  it('三音升序且都在五声内', () => {
    for (const id of ['d1', 'd2', 'd3']) {
      const f = unlockTriadFreqs(id);
      expect(f.length).toBe(3);
      expect(f[0]).toBeLessThan(f[1]);
      expect(f[1]).toBeLessThan(f[2]);
    }
  });
});

describe('paperRustleParams 纸声', () => {
  it('时长 0.28–0.4s、峰值 −26dB', () => {
    for (const k of ['pick', 'enter', 'return', 'open', 'close', 'brush', 'back'] as const) {
      const p = paperRustleParams(k);
      expect(p.durationSec).toBeGreaterThanOrEqual(0.28);
      expect(p.durationSec).toBeLessThanOrEqual(0.4);
      expect(p.peak).toBeCloseTo(dbToGain(-26), 6);
    }
  });
  it('enter/open/brush/pick 上扬、return/close/back 下沉', () => {
    for (const k of ['pick', 'enter', 'open', 'brush'] as const) {
      const p = paperRustleParams(k);
      expect(p.forward).toBe(true);
      expect(p.bandFromHz).toBeLessThan(p.bandToHz);
    }
    for (const k of ['return', 'close', 'back'] as const) {
      const p = paperRustleParams(k);
      expect(p.forward).toBe(false);
      expect(p.bandFromHz).toBeGreaterThan(p.bandToHz);
    }
  });
});

describe('chipTapParams 造物点选「嗒」', () => {
  it('时长在 0.04–0.1s（极短促）', () => {
    const p = chipTapParams();
    expect(p.durationSec).toBeGreaterThanOrEqual(0.04);
    expect(p.durationSec).toBeLessThanOrEqual(0.1);
  });
  it('极轻：peak > 0 且 ≤ −28dB', () => {
    const p = chipTapParams();
    expect(p.peak).toBeGreaterThan(0);
    expect(p.peak).toBeLessThanOrEqual(dbToGain(-28));
  });
});

describe('soundscape 参数表（W2/W3）', () => {
  const groups = ['bronze', 'imperial', 'golden', 'elegant', 'late'] as const;
  it('五组齐备：基频 55–110Hz、LFO 4–7s、室内低通 600–900Hz、−36dB', () => {
    for (const g of groups) {
      const p = SOUNDSCAPE_TABLE[g];
      expect(p.baseHz).toBeGreaterThanOrEqual(55);
      expect(p.baseHz).toBeLessThanOrEqual(110);
      expect(p.lfoSec).toBeGreaterThanOrEqual(4);
      expect(p.lfoSec).toBeLessThanOrEqual(7);
      expect(p.roomLowpassHz).toBeGreaterThanOrEqual(600);
      expect(p.roomLowpassHz).toBeLessThanOrEqual(900);
      expect(p.gainDb).toBe(-36);
    }
  });
  it('进入 1.2s 淡入、离开 0.6s 淡出', () => {
    expect(SCENE_FADE_IN_SEC).toBeCloseTo(1.2, 6);
    expect(SCENE_FADE_OUT_SEC).toBeCloseTo(0.6, 6);
  });
});
