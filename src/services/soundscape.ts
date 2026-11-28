// 声景层（W2/W3）：五组大时代各一套 drone / 室内 ambience，纯数据参数表 + setScene 幂等切换。
// drone（selector）：2 个正弦/三角 + 1 层带通噪声气声，基频 55–110Hz，慢 LFO 4–7s，−36dB，无节拍。
// ambience（viewer）：与 W2 同组音色但更「室内」——低通 600–900Hz、无气声层。
// 场景生命周期由 App 的 useEffect([stage, phase, currentEra]) 统一调 setScene 驱动：
// 进入 1.2s 淡入、离开 0.6s 淡出；同 group 换 mode（沙盘→展馆）也走 1.2s crossfade。
// 页面组件 unmount 里绝不 stop，避免切换瞬间断音。所有节点挂 ambience 总线（吃 20% 混响 send 与全局 ducking）。
import { dbToGain, getAmbienceBus, getAudio, setAudioDebugExtra, type ScaleGroupId } from './audio';

export type SceneMode = 'selector' | 'viewer';
export interface Scene { groupId: ScaleGroupId; mode: SceneMode }

export interface SoundscapeParams {
  /** drone 基频（55–110Hz） */
  baseHz: number;
  /** 第二振荡器相对基频的倍率（八度，轻） */
  secondRatio: number;
  /** 慢 LFO 周期（4–7s） */
  lfoSec: number;
  /** viewer 室内低通截止（600–900Hz） */
  roomLowpassHz: number;
  /** selector 气声带通中心 */
  airBandHz: number;
  /** 总线电平（−36dB） */
  gainDb: number;
}

export const SOUNDSCAPE_TABLE: Record<ScaleGroupId, SoundscapeParams> = {
  bronze:   { baseHz: 55,    secondRatio: 2,   lfoSec: 6.5, roomLowpassHz: 620, airBandHz: 320, gainDb: -36 },
  imperial: { baseHz: 65.41, secondRatio: 2,   lfoSec: 5.5, roomLowpassHz: 700, airBandHz: 360, gainDb: -36 },
  golden:   { baseHz: 73.42, secondRatio: 1.5, lfoSec: 4.5, roomLowpassHz: 820, airBandHz: 420, gainDb: -36 },
  elegant:  { baseHz: 87.31, secondRatio: 1.5, lfoSec: 6,   roomLowpassHz: 880, airBandHz: 480, gainDb: -36 },
  late:     { baseHz: 110,   secondRatio: 2,   lfoSec: 7,   roomLowpassHz: 900, airBandHz: 540, gainDb: -36 },
};

export const SCENE_FADE_IN_SEC = 1.2;
export const SCENE_FADE_OUT_SEC = 0.6;

interface ActiveVoice {
  scene: Scene;
  gain: GainNode;
  nodes: (OscillatorNode | AudioBufferSourceNode)[];
  lfo: OscillatorNode | null;
  stopped: boolean;
}

let current: ActiveVoice | null = null;
let noiseBuf: AudioBuffer | null = null;

function sharedNoise(c: AudioContext): AudioBuffer {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, Math.ceil(c.sampleRate), c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function startVoice(c: AudioContext, scene: Scene): ActiveVoice | null {
  const bus = getAmbienceBus();
  if (!bus) return null;
  const p = SOUNDSCAPE_TABLE[scene.groupId];
  const t = c.currentTime;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(dbToGain(p.gainDb), t + SCENE_FADE_IN_SEC);

  const nodes: (OscillatorNode | AudioBufferSourceNode)[] = [];
  const chainHead: AudioNode = scene.mode === 'viewer' ? (() => {
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = p.roomLowpassHz;
    lp.connect(gain);
    return lp as AudioNode;
  })() : gain;

  const o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = p.baseHz;
  const g1 = c.createGain(); g1.gain.value = 1;
  o1.connect(g1).connect(chainHead);
  const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = p.baseHz * p.secondRatio;
  const g2 = c.createGain(); g2.gain.value = 0.3;
  o2.connect(g2).connect(chainHead);
  nodes.push(o1, o2);

  // 慢 LFO 4–7s：调制两层振荡器音量，无节拍
  const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 1 / p.lfoSec;
  const lfoGain = c.createGain(); lfoGain.gain.value = 0.25;
  lfo.connect(lfoGain);
  lfoGain.connect(g1.gain);
  lfoGain.connect(g2.gain);
  nodes.push(lfo);

  if (scene.mode === 'selector') {
    // 气声层：带通噪声，极轻
    const src = c.createBufferSource();
    src.buffer = sharedNoise(c); src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = p.airBandHz; bp.Q.value = 0.7;
    const ag = c.createGain(); ag.gain.value = 0.18;
    src.connect(bp).connect(ag).connect(gain);
    src.start(t, Math.random() * 0.5);
    nodes.push(src);
  }

  gain.connect(bus);
  o1.start(t); o2.start(t); lfo.start(t);
  return { scene, gain, nodes, lfo, stopped: false };
}

function stopVoice(c: AudioContext, v: ActiveVoice): void {
  if (v.stopped) return;
  v.stopped = true;
  const t = c.currentTime;
  try {
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setValueAtTime(v.gain.gain.value, t);
    v.gain.gain.linearRampToValueAtTime(0.0001, t + SCENE_FADE_OUT_SEC);
    for (const n of v.nodes) { try { n.stop(t + SCENE_FADE_OUT_SEC + 0.05); } catch { /* 已停 */ } }
    window.setTimeout(() => { try { v.gain.disconnect(); } catch { /* 已断 */ } }, (SCENE_FADE_OUT_SEC + 0.2) * 1000);
  } catch { /* 静默 */ }
}

const sameScene = (a: Scene | null, b: Scene | null) =>
  !!a && !!b && a.groupId === b.groupId && a.mode === b.mode;

// 幂等：同 group 同 mode 不动；group 或 mode 变化都走 crossfade（沙盘 drone → 展馆室内）
export function setScene(scene: Scene | null): void {
  if (sameScene(current ? current.scene : null, scene)) return;
  const c = getAudio();
  if (!c) { current = null; return; }
  const old = current;
  current = null;
  if (old) stopVoice(c, old);
  if (scene) {
    try { current = startVoice(c, scene); } catch { current = null; }
  }
}

export function currentScene(): Scene | null {
  return current && !current.stopped ? current.scene : null;
}

setAudioDebugExtra(() => ({ scene: currentScene() }));
