// 音频引擎校验（Edge 无头 + CDP，复用 visual-check.mjs 的浏览器启动与日志写法）：
//   node dev/audio-check.mjs [url]     # 默认 http://localhost:5173/（需先 npm run dev）
// 校验：__audioDebug.contexts===1（单例）；visibilitychange 后 state==='suspended'、回来恢复；
// renderBellOffline() 峰值 ≤1 且 RMS > -60dB（非静音）；点静音按钮 masterGain→0 且 localStorage 持久化；
// 刷新后仍静音；控制台零未捕获错误。结果写 dev/logs/audio-check.log，失败 exit 1。
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const URL_ = process.argv[2] ?? 'http://localhost:5173/';
const PORT = 9344;
const LOG = 'dev/logs/audio-check.log';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const lines = [];
const log = s => { lines.push(s); console.log(s); };
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures += 1;
  log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${tmpdir()}/wg-audio-check`,
  '--disable-gpu', '--no-first-run', '--window-size=1440,900',
  // 无头环境保证 AudioContext 可 resume（仅校验脚本，不影响应用自动播放策略本身）
  '--autoplay-policy=no-user-gesture-required', 'about:blank',
], { stdio: 'ignore' });

const finish = () => {
  mkdirSync('dev/logs', { recursive: true });
  writeFileSync(LOG, lines.join('\n') + '\n');
  browser.kill();
  process.exit(failures ? 1 : 0);
};

try {
  let target;
  for (let i = 0; i < 40 && !target; i++) {
    await sleep(500);
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      target = (await res.json()).find(t => t.type === 'page');
    } catch { /* 浏览器尚未就绪 */ }
  }
  if (!target) throw new Error('未取到 CDP page target');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let seq = 0;
  const pending = new Map();
  const pageErrors = [];
  ws.onmessage = e => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
    if (msg.method === 'Runtime.exceptionThrown') {
      pageErrors.push(msg.params.exceptionDetails?.exception?.description ?? 'exceptionThrown');
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      pageErrors.push((msg.params.args ?? []).map(a => a.value ?? a.description ?? '').join(' '));
    }
  };
  const send = (method, params = {}) => new Promise(res => {
    const id = ++seq;
    pending.set(id, res);
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async fn => {
    const r = await send('Runtime.evaluate', { expression: `(${fn})()`, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'evaluate 失败');
    return r.result?.result?.value;
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: URL_ });
  await sleep(2500);

  // 1) 单例：landing 首次 pointerdown 预热后 contexts===1、state running
  const primed = await evaluate(() => {
    window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    return true;
  });
  await sleep(400);
  const dbg1 = await evaluate(() => {
    const d = window.__audioDebug;
    return d ? { contexts: d.contexts, state: d.state, masterGain: d.masterGain, muted: d.muted } : null;
  });
  check('prime 触发成功', primed === true);
  check('__audioDebug.contexts === 1（单例）', dbg1?.contexts === 1, JSON.stringify(dbg1));
  check('state === running', dbg1?.state === 'running', String(dbg1?.state));
  check('默认未静音且 masterGain≈0.9', dbg1?.muted === false && Math.abs(dbg1.masterGain - 0.9) < 0.01, String(dbg1?.masterGain));

  // 2) visibilitychange：hidden → suspended；visible → running
  await evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    return true;
  });
  await sleep(400);
  const stHidden = await evaluate(() => window.__audioDebug.state);
  check('hidden 后 state === suspended', stHidden === 'suspended', String(stHidden));
  await evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    return true;
  });
  await sleep(400);
  const stVisible = await evaluate(() => window.__audioDebug.state);
  check('visible 后 state === running', stVisible === 'running', String(stVisible));

  // 3) 离线渲染编钟：峰值 ≤1 且 RMS > −60dB
  const bell = await evaluate(async () => {
    const r = await window.__audioDebug.renderBellOffline();
    return { peak: r.peak, rmsDb: r.rmsDb };
  });
  check('renderBellOffline 峰值 ≤ 1（无削波）', bell?.peak > 0 && bell.peak <= 1, JSON.stringify(bell));
  check('renderBellOffline RMS > −60dB（非静音）', bell?.rmsDb > -60, JSON.stringify(bell));

  // 4) 静音：点 .wg-audio-toggle → masterGain 20ms ramp 到 0、localStorage 持久化
  await evaluate(() => { document.querySelector('.wg-audio-toggle').click(); return true; });
  await sleep(200);
  const afterMute = await evaluate(() => ({
    masterGain: window.__audioDebug.masterGain,
    muted: window.__audioDebug.muted,
    stored: localStorage.getItem('wg-audio-muted'),
    pressed: document.querySelector('.wg-audio-toggle').getAttribute('aria-pressed'),
  }));
  check('静音后 masterGain === 0', Math.abs(afterMute.masterGain) < 0.001, JSON.stringify(afterMute));
  check('localStorage[wg-audio-muted] === 1', afterMute.stored === '1', String(afterMute.stored));
  check('aria-pressed === true', afterMute.pressed === 'true', String(afterMute.pressed));

  // 5) 刷新后仍静音（contexts 依旧单例）
  await send('Page.navigate', { url: URL_ });
  await sleep(2500);
  const afterReload = await evaluate(() => {
    window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    return { muted: window.__audioDebug.muted, stored: localStorage.getItem('wg-audio-muted') };
  });
  await sleep(300);
  const gainReload = await evaluate(() => ({ contexts: window.__audioDebug.contexts, masterGain: window.__audioDebug.masterGain }));
  check('刷新后仍静音（muted + localStorage）', afterReload.muted === true && afterReload.stored === '1', JSON.stringify(afterReload));
  check('刷新后 contexts === 1 且 masterGain === 0', gainReload.contexts === 1 && Math.abs(gainReload.masterGain) < 0.001, JSON.stringify(gainReload));

  // 6) 控制台零未捕获错误
  check('零未捕获错误/零 console.error', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));

  log(`\n结果：${failures === 0 ? '全部通过' : `${failures} 项失败`}`);
  ws.close();
  finish();
} catch (err) {
  log(`ERROR  ${err.message}`);
  failures += 1;
  finish();
}
