// Web Audio 合成音效（无外部版权资产）。纯参数函数（dbToGain/warmWineParams/bellPartials/paperRustleParams）
// 与播放分离：内部 renderX(c: BaseAudioContext, dest, t0) 可在 OfflineAudioContext 校验（renderBellOffline），
// playX() 只是 getAudio()+renderX 的包装。AudioContext 惰性单例创建，失败置 failed=true 后所有播放静默返回。
//
// 总线：master(0.9) → destination；sfx、ambience 两组各接 master；
// 程序化混响（0.9s 指数衰减噪声 IR）作 send：sfx 干湿 12%、ambience 20%，移动端减半，FPS<30 关闭。
// 静音：localStorage['wg-audio-muted'] 持久化，mute 时 master.gain 20ms ramp 到 0（不动各总线自身增益）。
// 同时振荡器上限 24：超限丢弃最低优先级（low=悬停/刻度），critical（激活/解锁/落印）永不丢。

export type VoicePriority = 'critical' | 'normal' | 'low';

const VOICE_CAP = 24;
const MASTER_TARGET = 0.9;
const MUTE_KEY = 'wg-audio-muted';
const REVERB_IR_SEC = 0.9;
const SFX_WET = 0.12;
const AMB_WET = 0.2;

let ctx: AudioContext | null = null;
let failed = false;
let master: GainNode | null = null;
let sfxBus: GainNode | null = null;
let ambienceBus: GainNode | null = null;
let sfxSend: GainNode | null = null;
let ambSend: GainNode | null = null;
let reverbOn = true;
let muted = readMuted();
const voices = new Set<{ priority: VoicePriority; stop: () => void }>();

export function dbToGain(db: number): number { return Math.pow(10, db / 20); }

export const warmWineParams = () => ({ fromHz: 180, toHz: 320, durationSec: 1.2 });
export const bellPartials = (base: number) => [base, base * 2.76, base * 5.4, base * 8.9];

function readMuted(): boolean {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}

function isMobile(): boolean {
  try { return matchMedia('(pointer: coarse)').matches || innerWidth < 768; } catch { return false; }
}

// 噪声缓冲按 context 缓存 1s 复用，不在每次发声时新建 AudioBuffer
const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuffer(c: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(c);
  if (!b) {
    b = c.createBuffer(1, Math.max(1, Math.ceil(c.sampleRate)), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(c, b);
  }
  return b;
}

function makeReverbIR(c: AudioContext): AudioBuffer {
  const len = Math.max(1, Math.ceil(c.sampleRate * REVERB_IR_SEC));
  const b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-6.9 * i) / len);
  }
  return b;
}

// FPS 哨兵：2s 窗口均帧率 <30 即永久关混响（send 归零），随后停表
let fpsWatchStarted = false;
function startFpsWatch(): void {
  if (fpsWatchStarted) return;
  fpsWatchStarted = true;
  let frames = 0;
  let last = performance.now();
  const tick = (now: number) => {
    frames += 1;
    if (now - last >= 2000) {
      const fps = (frames * 1000) / (now - last);
      frames = 0; last = now;
      if (fps < 30) { setReverb(false); return; }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function setReverb(on: boolean): void {
  reverbOn = on;
  const wet = on ? (isMobile() ? 0.5 : 1) : 0;
  if (sfxSend) sfxSend.gain.value = SFX_WET * wet;
  if (ambSend) ambSend.gain.value = AMB_WET * wet;
}

function onVisibility(): void {
  if (!ctx) return;
  try {
    if (document.hidden) ctx.suspend().catch(() => {});
    else if (!muted) ctx.resume().catch(() => {});
  } catch { /* 静默 */ }
}

// 惰性单例：首次调用建 context 与总线；任何异常置 failed=true，此后一切播放静默
export function getAudio(): AudioContext | null {
  if (failed) return null;
  if (ctx) return ctx;
  try {
    const AC: typeof AudioContext = globalThis.AudioContext ?? (globalThis as any).webkitAudioContext;
    const c = new AC({ latencyHint: 'interactive' });
    master = c.createGain();
    master.gain.value = muted ? 0 : MASTER_TARGET;
    master.connect(c.destination);
    sfxBus = c.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);
    ambienceBus = c.createGain(); ambienceBus.gain.value = 1; ambienceBus.connect(master);
    const conv = c.createConvolver();
    conv.buffer = makeReverbIR(c);
    conv.connect(master);
    sfxSend = c.createGain(); sfxBus.connect(sfxSend); sfxSend.connect(conv);
    ambSend = c.createGain(); ambienceBus.connect(ambSend); ambSend.connect(conv);
    setReverb(reverbOn);
    ctx = c;
    document.addEventListener('visibilitychange', onVisibility);
    if (c.state === 'suspended') c.resume().catch(() => { /* 播放时再试 */ });
    startFpsWatch();
    return c;
  } catch {
    failed = true;
    return null;
  }
}

// 首次点击/按键时预热并 resume（由 Landing 一次性监听调用）；resume 失败静默
export function primeAudio(): void {
  const c = getAudio();
  if (c && c.state !== 'running') c.resume().catch(() => {});
}

export function isMuted(): boolean { return muted; }

export function setMuted(m: boolean): void {
  muted = m;
  try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* 隐私模式静默 */ }
  if (ctx && master) {
    try {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(m ? 0 : MASTER_TARGET, t + 0.02);
    } catch { /* 静默 */ }
  }
}

export function toggleMuted(): boolean { setMuted(!muted); return muted; }

// 供 W2/W3 声景层取 ambience 总线（sfx 走本文件的 playSfx）
export function getAmbienceBus(): GainNode | null { getAudio(); return ambienceBus; }
export function getSfxBus(): GainNode | null { getAudio(); return sfxBus; }

type VoiceNode = OscillatorNode | AudioBufferSourceNode;
type RenderFn = (c: BaseAudioContext, dest: AudioNode, t0: number) => VoiceNode[];

// 声部登记：onended 自动释放；超限规则——low 满即丢，critical 先驱逐 low/normal、永不丢
function claim(priority: VoicePriority): boolean {
  if (voices.size < VOICE_CAP) return true;
  if (priority === 'low') return false;
  for (const v of voices) {
    if (voices.size < VOICE_CAP) break;
    if (v.priority === 'low' || (priority === 'critical' && v.priority === 'normal')) { v.stop(); voices.delete(v); }
  }
  return priority === 'critical' || voices.size < VOICE_CAP;
}

function register(nodes: VoiceNode[], priority: VoicePriority): void {
  for (const n of nodes) {
    const rec = { priority, stop: () => { try { n.stop(); } catch { /* 已停 */ } } };
    n.onended = () => { voices.delete(rec); };
    voices.add(rec);
  }
}

function playSfx(priority: VoicePriority, render: RenderFn): void {
  if (failed) return; // 静音由 master 归零，不跳过调度（保持声部状态简单）
  const c = getAudio();
  if (!c || !sfxBus) return;
  const schedule = () => {
    try {
      if (!claim(priority)) return;
      register(render(c, sfxBus as GainNode, c.currentTime + 0.005), priority);
    } catch { failed = true; }
  };
  // 首次发声兜底：context 未 running 先 resume 再调度
  if (c.state !== 'running') c.resume().then(schedule).catch(() => {});
  else schedule();
}

// —— 渲染基元（全部接 dest，可离线）——

function tone(c: BaseAudioContext, dest: AudioNode, t0: number, freq: number, amp: number, dur: number, delay = 0, type: OscillatorType = 'sine'): OscillatorNode {
  const t = t0 + delay;
  const o = c.createOscillator(); const g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(amp, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
  return o;
}

function noise(c: BaseAudioContext, dest: AudioNode, t0: number, filterType: BiquadFilterType, freq: number, amp: number, dur: number, attack = 0.01, q?: number): AudioBufferSourceNode {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  src.loop = true;
  // 随机起点：同一份 1s 缓存每次听感不同
  const f = c.createBiquadFilter(); f.type = filterType; f.frequency.value = freq;
  if (q !== undefined) f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(amp, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + dur + 0.05);
  return src;
}

// —— 现有激活音（相对电平/音高/节奏/时长与旧版一致，只把 destination 换成 sfx 总线）——

function renderWarmWine(c: BaseAudioContext, dest: AudioNode, t0: number): VoiceNode[] {
  const { fromHz, toHz, durationSec } = warmWineParams();
  const o = c.createOscillator(); const g = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(fromHz, t0);
  o.frequency.exponentialRampToValueAtTime(toHz, t0 + durationSec);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.15);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
  o.connect(g).connect(dest);
  o.start(t0); o.stop(t0 + durationSec + 0.05);
  return [o];
}

function renderBell(c: BaseAudioContext, dest: AudioNode, t0: number, base: number): VoiceNode[] {
  // C3 编钟双音：两组同泛音列，第二组基频 +300 音分（小三度）、延迟 90ms、音量 0.7；15ms 低通噪声击铜瞬态
  const { first, second, secondDelaySec, secondAmpScale } = bellDoublePartials(base);
  const out: VoiceNode[] = first.map((f, i) => tone(c, dest, t0, f, 0.2 / (i + 1), 2.5 - i * 0.4));
  second.forEach((f, i) => out.push(tone(c, dest, t0, f, (0.2 / (i + 1)) * secondAmpScale, 2.5 - i * 0.4, secondDelaySec)));
  out.push(noise(c, dest, t0, 'lowpass', 1500, dbToGain(-26), 0.015, 0.004));
  return out;
}

// 验收用离线渲染：峰值 ≤1 且 RMS > -60dB（非静音）
export async function renderBellOffline(): Promise<{ peak: number; rmsDb: number }> {
  const sr = 44100;
  const off = new OfflineAudioContext(1, sr * 3, sr);
  renderBell(off, off.destination, 0.01, 220);
  const buf = await off.startRendering();
  const d = buf.getChannelData(0);
  let peak = 0; let sum = 0;
  for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; sum += d[i] * d[i]; }
  const rms = Math.sqrt(sum / d.length);
  return { peak, rmsDb: rms > 0 ? 20 * Math.log10(rms) : -Infinity };
}

export function playWarmWine(): void { playSfx('critical', renderWarmWine); }
export function playBell(base = 220): void { playSfx('critical', (c, d, t) => renderBell(c, d, t, base)); }

function renderBronze(c: BaseAudioContext, dest: AudioNode, t0: number, base: number): VoiceNode[] {
  return [base, base * 2.4, base * 4.1].map((f, i) => tone(c, dest, t0, f, 0.16 / (i + 1), 1.4));
}
export function playBronze(base = 180): void { playSfx('critical', (c, d, t) => renderBronze(c, d, t, base)); }
export const playBronzeHigh = (): void => playBronze(340);

export function playCoin(): void {
  playSfx('critical', (c, d, t) => [tone(c, d, t, 620, 0.12, 0.06), tone(c, d, t, 880, 0.1, 0.06, 0.09)]);
}
export function playClay(): void {
  playSfx('critical', (c, d, t) => [tone(c, d, t, 80, 0.2, 0.12), noise(c, d, t, 'lowpass', 300, 0.12, 0.12)]);
}
export function playJade(): void {
  playSfx('critical', (c, d, t) => [1400, 2100, 2900].map((f, i) => tone(c, d, t, f, 0.09 / (i * 0.5 + 1), 0.16, i * 0.055)));
}
export function playPorcelain(): void {
  playSfx('critical', (c, d, t) => [tone(c, d, t, 900, 0.12, 0.1), noise(c, d, t, 'highpass', 3000, 0.05, 0.03)]);
}
export function playWater(): void {
  playSfx('critical', (c, d, t) => {
    const n = noise(c, d, t, 'bandpass', 900, 0.08, 0.9, 0.12);
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(260, t);
    o.frequency.exponentialRampToValueAtTime(420, t + 0.9);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(d);
    o.start(t); o.stop(t + 0.95);
    return [n, o];
  });
}
export function playFire(): void { playSfx('critical', (c, d, t) => [noise(c, d, t, 'lowpass', 420, 0.09, 1.6, 0.6)]); }
export function playFabric(): void { playSfx('critical', (c, d, t) => [noise(c, d, t, 'highpass', 2600, 0.06, 0.5, 0.12)]); }

// 落印：前置 0.15s 纸吃墨噪声（lowpass 800Hz，−30dB），再三低频正弦短促一按（总长 0.3s、峰值合计 ≤0.11）；
// 噪声与低频不重叠，峰值合计不超过旧版 +1dB
function renderSeal(c: BaseAudioContext, dest: AudioNode, t0: number): VoiceNode[] {
  const out: VoiceNode[] = [noise(c, dest, t0, 'lowpass', 800, dbToGain(-30), 0.15, 0.03)];
  [60, 90, 140].forEach((f, i) => out.push(tone(c, dest, t0 + 0.15, f, 0.06 / (i + 1), 0.3)));
  return out;
}
export function playSeal(): void { playSfx('critical', renderSeal); }

// —— F1 纸声：6 个「卷」相关切换 + 剧情拾卷（pick）——
// 0.28–0.4s 带通噪声 + 120→70Hz 低频扫；enter/open/brush/pick 略上扬，return/close/back 略下沉；−26dB
export type PaperKind = 'pick' | 'enter' | 'return' | 'open' | 'close' | 'brush' | 'back';
export const paperRustleParams = (kind: PaperKind) => {
  const forward = kind === 'pick' || kind === 'enter' || kind === 'open' || kind === 'brush';
  return {
    forward,
    durationSec: 0.34,
    bandFromHz: forward ? 1300 : 1800,
    bandToHz: forward ? 1800 : 1300,
    lowFromHz: forward ? 120 : 100,
    lowToHz: forward ? 70 : 60,
    peak: dbToGain(-26),
  };
};

function renderPaperRustle(c: BaseAudioContext, dest: AudioNode, t0: number, kind: PaperKind): VoiceNode[] {
  const p = paperRustleParams(kind);
  const dur = p.durationSec;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c); src.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.Q.value = 0.9;
  f.frequency.setValueAtTime(p.bandFromHz, t0);
  f.frequency.exponentialRampToValueAtTime(p.bandToHz, t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(p.peak, t0 + 0.04);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.05);
  const o = c.createOscillator(); const og = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(p.lowFromHz, t0);
  o.frequency.exponentialRampToValueAtTime(p.lowToHz, t0 + dur);
  og.gain.setValueAtTime(0.0001, t0);
  og.gain.exponentialRampToValueAtTime(p.peak * 0.4, t0 + 0.05);
  og.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(og).connect(dest);
  o.start(t0); o.stop(t0 + dur + 0.05);
  return [src, o];
}

export function playPaperRustle(kind: PaperKind): void {
  playSfx('normal', (c, d, t) => renderPaperRustle(c, d, t, kind));
}

// W2 沙盘翻页：0.35s 纸页声（前翻略上扬、后翻略下沉，复用 F1 纸声曲线）
export function playPageTurn(dir: 1 | -1): void {
  playPaperRustle(dir > 0 ? 'enter' : 'return');
}

// —— F2 纸片悬停（仅桌面鼠标；400ms 限流）——
let lastHoverAt = 0;
export function playCardHover(): void {
  const now = performance.now();
  if (now - lastHoverAt < 400) return;
  lastHoverAt = now;
  playSfx('low', (c, d, t) => [noise(c, d, t, 'highpass', 3000, dbToGain(-38), 0.12, 0.02)]);
}

// —— 造物点选：一声极轻「嗒」（形/材/纹共用；70ms 限流，normal 不抢占落印等 critical）——
let lastChipAt = 0;
export const chipTapParams = () => ({ durationSec: 0.06, bandHz: 1600, toneHz: 320, peak: dbToGain(-30) });
export function playChipTap(): void {
  const now = performance.now();
  if (now - lastChipAt < 70) return;
  lastChipAt = now;
  const p = chipTapParams();
  playSfx('normal', (c, d, t) => [
    noise(c, d, t, 'bandpass', p.bandHz, p.peak, 0.055, 0.004, 1.1),
    tone(c, d, t, p.toneHz, dbToGain(-34), 0.04),
  ]);
}

// —— F3 圆盘刻度：竹节「咔」（五声上行，最大 14 次/秒）＋ 落定低频「笃」——
let lastTickAt = 0;
const TICK_GAP_MS = 1000 / 14;
export function playTick(index: number, groupId: ScaleGroupId = 'bronze'): void {
  const now = performance.now();
  if (now - lastTickAt < TICK_GAP_MS) return;
  lastTickAt = now;
  const freq = scaleNote(groupId, ((index % 5) + 5) % 5, 1);
  playSfx('low', (c, d, t) => [
    noise(c, d, t, 'bandpass', 2500, dbToGain(-32), 0.045, 0.006, 2),
    tone(c, d, t, freq, dbToGain(-38), 0.07, 0, 'triangle'),
  ]);
}

let lastThudAt = 0;
export function playThud(minGapMs = 0): void {
  const now = performance.now();
  if (minGapMs > 0 && now - lastThudAt < minGapMs) return;
  lastThudAt = now;
  playSfx('normal', (c, d, t) => [
    tone(c, d, t, 82, dbToGain(-28), 0.14, 0, 'sine'),
    noise(c, d, t, 'lowpass', 260, dbToGain(-34), 0.06, 0.008),
  ]);
}

// —— W1 行走脚步：60–90Hz thump + 极轻衣料噪声；左右脚 ±2 音分/±1dB 微差 ——
export function playFootstep(isLeft: boolean): void {
  const freq = 75 * Math.pow(2, (isLeft ? -2 : 2) / 1200);
  const amp = dbToGain(-30) * (isLeft ? dbToGain(-1) : dbToGain(1));
  playSfx('normal', (c, d, t) => [
    tone(c, d, t, freq, amp, 0.08),
    noise(c, d, t, 'highpass', 1800, amp * 0.25, 0.12, 0.02),
  ]);
}

// —— C1 五声调式：宫商角徵羽 = 0/2/4/7/9 半音；A4=440 十二平均律 ——
export type ScaleGroupId = 'bronze' | 'imperial' | 'golden' | 'elegant' | 'late';
export const PENTATONIC_SEMITONES = [0, 2, 4, 7, 9] as const;
// 大时代主音：bronze=羽(A3)、imperial=宫(C4)、golden=徵(G3)、elegant=商(D4)、late=角(E4)
export const GROUP_TONIC_HZ: Record<ScaleGroupId, number> = {
  bronze: 220, imperial: 261.6256, golden: 196, elegant: 293.6648, late: 329.6276,
};
export function scaleNote(groupId: ScaleGroupId, degree: number, octave = 0): number {
  const deg = ((Math.round(degree) % 5) + 5) % 5;
  return GROUP_TONIC_HZ[groupId] * Math.pow(2, octave + PENTATONIC_SEMITONES[deg] / 12);
}

// —— F4 解锁三音：d1 夏商周→bronze(羽A)、d2 秦汉→imperial(宫C)、d3 唐宋→golden(徵G，取唐之徵)；
// 五个大时代组 id（eras.ts EraGroupId）直通映射——「已解锁：xx」按朝代所属组取音，11 朝不再全落 imperial ——
export const UNLOCK_TONE_GROUP: Record<string, ScaleGroupId> = {
  d1: 'bronze', d2: 'imperial', d3: 'golden',
  bronze: 'bronze', imperial: 'imperial', golden: 'golden', elegant: 'elegant', late: 'late',
};
// 音型 1→4→5（主音、徵、羽）＝五声度 0/3/4，按被解锁朝代主音移调，任何调式下都在五声内
export const unlockTriadFreqs = (dynastyId: string): number[] => {
  const g = UNLOCK_TONE_GROUP[dynastyId] ?? 'imperial';
  return [0, 3, 4].map(deg => scaleNote(g, deg, 0));
};

function renderChimeNote(c: BaseAudioContext, dest: AudioNode, t0: number, freq: number, amp: number, tail: number): VoiceNode[] {
  // 石磬/钟：正弦主音 + 2.76 泛音 + 15ms 低通噪声击打
  return [
    tone(c, dest, t0, freq, amp, tail),
    tone(c, dest, t0, freq * 2.76, amp * 0.35, Math.min(tail, 0.7)),
    noise(c, dest, t0, 'lowpass', 1200, amp * 0.5, 0.015, 0.004),
  ];
}

export function playUnlockChime(dynastyId: string): void {
  duck(6, 2000); // 播放期间 ambience −6dB，2s 后恢复
  playSfx('critical', (c, d, t) => {
    const freqs = unlockTriadFreqs(dynastyId);
    const amp = dbToGain(-18) * 0.6;
    return [
      ...renderChimeNote(c, d, t, freqs[0], amp, 1.2),
      ...renderChimeNote(c, d, t + 0.55, freqs[1], amp, 1.2),
      ...renderChimeNote(c, d, t + 1.1, freqs[2], amp, 1.8),
    ];
  });
}

// —— C3 编钟双音：原 4 泛音 + 第二组（基频 +300 音分小三度）延迟 90ms、音量 0.7 ——
export const bellDoublePartials = (base: number) => ({
  first: bellPartials(base),
  second: bellPartials(base * Math.pow(2, 300 / 1200)),
  secondDelaySec: 0.09,
  secondAmpScale: 0.7,
});

// —— W4 ducking：对 ambience 总线 setTargetAtTime，200ms 进 / 800ms 出；
// 同一时刻多次调用取最大值不叠加；mute 时 no-op。只做 gain automation，不用 sidechain。
export const DUCK_IN_SEC = 0.2;
export const DUCK_OUT_SEC = 0.8;
export const duckTargetGain = (amountDb: number) => dbToGain(-amountDb);
let duckAmountDb = 0;
let duckTimer: ReturnType<typeof setTimeout> | null = null;

function applyDuck(): void {
  const c = ctx;
  if (!c || !ambienceBus) return;
  const g = ambienceBus.gain;
  const t = c.currentTime;
  const target = duckTargetGain(duckAmountDb);
  try {
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    // timeConstant 取目标时长的 1/3：约 3τ（200ms/800ms）到位
    g.setTargetAtTime(target, t, (duckAmountDb > 0 ? DUCK_IN_SEC : DUCK_OUT_SEC) / 3);
  } catch { /* 静默 */ }
}

export function duck(amountDb: number, holdMs: number): void {
  if (muted || failed) return;
  if (!getAudio()) return;
  duckAmountDb = Math.max(duckAmountDb, amountDb);
  applyDuck();
  if (duckTimer !== null) clearTimeout(duckTimer);
  duckTimer = setTimeout(() => { duckTimer = null; duckAmountDb = 0; applyDuck(); }, holdMs);
}


// DEV 调试面：audio-check 脚本据 __audioDebug 校验单例/静音/声部；
// extra 由声景层（soundscape.ts）注册，透出当前 scene
type DebugExtra = () => Record<string, unknown>;
let debugExtra: DebugExtra | null = null;
export function setAudioDebugExtra(fn: DebugExtra | null): void { debugExtra = fn; }

if (import.meta.env?.DEV && typeof window !== 'undefined') {
  (window as any).__audioDebug = {
    get contexts() { return ctx ? 1 : 0; },
    get state() { return ctx ? ctx.state : 'none'; },
    get masterGain() { return master ? master.gain.value : 0; },
    get ambienceGain() { return ambienceBus ? ambienceBus.gain.value : 0; },
    get muted() { return muted; },
    get voices() { return voices.size; },
    get reverbOn() { return reverbOn; },
    get extra() { try { return debugExtra ? debugExtra() : {}; } catch { return {}; } },
    renderBellOffline,
  };
}
