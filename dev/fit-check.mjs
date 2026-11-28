// 3D 取景专项量化验收：node dev/fit-check.mjs [url] [width] [height]
// 逐件实测投影包围盒（readPixels 非透明像素）：高占比 / 宽占比 / 中心偏差 / 是否遮挡右上手势开关与左下归卷印 / 是否有跳帧。
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const URL_ = process.argv[2] ?? 'http://localhost:5173/';
const VW = Number(process.argv[3] ?? 1440);
const VH = Number(process.argv[4] ?? 900);
const PORT = 9335;
const SHOT_DIR = 'dev/screenshots';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${tmpdir()}/wg-fit-check`,
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--no-first-run', `--window-size=${VW},${VH}`, 'about:blank',
], { stdio: 'ignore' });

let target;
for (let i = 0; i < 40 && !target; i++) {
  await sleep(500);
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
    target = (await res.json()).find(t => t.type === 'page');
  } catch { /* 浏览器尚未就绪 */ }
}
if (!target) { browser.kill(); throw new Error('未取到 CDP page target'); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const pending = new Map();
ws.onmessage = e => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
};
const send = (method, params = {}) => new Promise(res => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async fn => {
  const r = await send('Runtime.evaluate', { expression: `(${fn})()`, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text);
  return r.result?.result?.value;
};
const evalWith = async (fn, arg) => {
  const r = await send('Runtime.evaluate', { expression: `(${fn})(${JSON.stringify(arg)})`, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text);
  return r.result?.result?.value;
};
const shot = async name => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${SHOT_DIR}/${name}.png`, Buffer.from(r.result.data, 'base64'));
};
const clickAt = async (x, y) => {
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mousePressed' ? 1 : 0 });
  }
};

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: VW, height: VH, deviceScaleFactor: 1, mobile: false });
const nav = await send('Page.navigate', { url: URL_ });
if (nav.result?.errorText) throw new Error(`页面加载失败：${nav.result.errorText}`);
await evaluate(() => { localStorage.clear(); sessionStorage.setItem('wg-gesture-mode', '1'); return true; });
await send('Page.reload');

// 开场帘幕 → 剧情过场 → 立体书点夏 → 展馆（与 model-check 相同的引导序列）
for (let i = 0; i < 40; i++) {
  if (await evaluate(() => !!document.querySelector('.lp'))) break;
  await sleep(400);
}
await evaluate(() => { document.querySelector('.lp')?.click(); return true; });
await sleep(800);
for (let i = 0; i < 120; i++) {
  const s = await evaluate(() => ({
    st: !!document.querySelector('.st'),
    sl: !!document.querySelector('.sl'),
    veilBtn: !!document.querySelector('.st-veil-btn'),
    sel: !!document.querySelector('.ps-piece--building'),
  }));
  if (s.sel && !s.st) break;
  if (s.veilBtn) {
    await evaluate(() => { document.querySelector('.st-veil-btn')?.click(); return true; });
  } else if (s.st) {
    await evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); return true; });
  } else if (s.sl) {
    await evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' })); return true; });
  }
  await sleep(350);
}
await sleep(1500);
for (let i = 0; i < 25; i++) {
  if (await evaluate(() => !!document.querySelector('.wg-orb'))) break;
  await evaluate(() => { document.querySelector('.ps-piece--building[data-era-id="xia"]')?.click(); return true; });
  await sleep(400);
}
if (!await evaluate(() => !!document.querySelector('.wg-orb'))) throw new Error('未能进入展馆页');
await sleep(1500);

const ERA_PHASE = { shang: 0, qin: 1, yuan: 3, qing: 4 };
const enterEra2 = async id => {
  await evaluate(() => { document.querySelector('.wg-back')?.click(); return true; });
  await sleep(1000);
  for (let i = 0; i < 20; i++) {
    if (await evaluate(() => !!document.querySelector('.ps-piece--building'))) break;
    await sleep(300);
  }
  const ph = ERA_PHASE[id];
  for (let i = 0; i < 10; i++) {
    const phase = await evaluate(() => Number(document.querySelector('[data-phase]')?.getAttribute('data-phase') ?? -1));
    if (phase === ph) break;
    await evaluate(() => { document.querySelector('.ps-nav[data-nav="next"]')?.click(); return true; });
    await sleep(1400);
  }
  await sleep(1200);
  let entered = false;
  for (let i = 0; i < 15 && !entered; i++) {
    entered = await evalWith(eraId => {
      document.querySelector(`.ps-piece--building[data-era-id="${eraId}"]`)?.click();
      return document.querySelector('.wg-app')?.dataset.era === eraId && !!document.querySelector('.wg-orb');
    }, id);
    if (!entered) await sleep(500);
  }
  await sleep(800);
  return entered;
};

const dotByLabel = async label => {
  for (let k = 0; k < 10; k++) {
    const d = await evalWith(l => {
      const el = [...document.querySelectorAll('.alb-dot')].find(x => x.getAttribute('aria-label') === l);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
    }, label);
    if (d) return d;
    await sleep(300);
  }
  throw new Error('圆盘标签未找到：' + label);
};

// 投影包围盒实测：WebGL readPixels（rAF 内在 R3F 渲染之后取帧缓冲），alpha>8 视为模型像素
const measure = () => evaluate(() => new Promise(resolve => {
  const canvas = document.querySelector('.wg-right canvas');
  if (!canvas) return resolve(null);
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  requestAnimationFrame(() => {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (px[(y * w + x) * 4 + 3] > 8) {
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
    }
    const rect = canvas.getBoundingClientRect();
    const ui = sel => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
    if (x1 < 0) return resolve({ empty: true });
    // readPixels y 向上，页面 y 向下：换算成页面坐标
    const toPage = (px_, py_) => [rect.x + (px_ / w) * rect.width, rect.y + (1 - py_ / h) * rect.height];
    const [bx0, by1p] = toPage(x0, y0); // 像素 y0(下) → 页面 top
    const [bx1, by0p] = toPage(x1, y1); // 像素 y1(上) → 页面 bottom
    const bbox = { x: bx0, y: by0p, w: bx1 - bx0, h: by1p - by0p };
    const overlap = r => !!r && bbox.x < r.x + r.w && bbox.x + bbox.w > r.x && bbox.y < r.y + r.h && bbox.y + bbox.h > r.y;
    resolve({
      w, h,
      projH: (y1 - y0 + 1) / h,
      projW: (x1 - x0 + 1) / w,
      centerY: ((y0 + y1) / 2 / h - 0.5),   // >0 表示投影中心偏上
      centerX: ((x0 + x1) / 2 / w - 0.5),   // >0 表示投影中心偏右
      hitToggle: overlap(ui('.wg-gesture-toggle')),
      hitBack: overlap(ui('.wg-back')),
    });
  });
}));

const waitFirstFrame = async (timeoutMs = 15000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const m = await measure();
    if (m && !m.empty) return m;
    await sleep(120);
  }
  return null;
};

const PLAN = [
  { era: 'shang', label: '青铜爵', slug: 'jue' },
  { era: 'shang', label: '编钟', slug: 'bianzhong' },
  { era: 'qin', label: '兵马俑', slug: 'bingmayong' },
  { era: 'yuan', label: '富春山居图', slug: 'fuchun' },
  { era: 'qing', label: '珐琅彩花卉纹瓶', slug: 'ping' },
];

mkdirSync(SHOT_DIR, { recursive: true });
const rows = [];
let lastEra = 'xia';
for (const item of PLAN) {
  if (item.era !== lastEra) {
    const ok = await enterEra2(item.era);
    if (!ok) throw new Error(`进入 ${item.era} 展馆失败`);
    lastEra = item.era;
  }
  const dot = await dotByLabel(item.label);
  await clickAt(dot.cx, dot.cy);
  const first = await waitFirstFrame();   // 首个可测帧（检验是否按旧机位闪帧）
  await sleep(1500);
  const settled = await measure();
  await shot(`fit-${VW}x${VH}-${item.slug}`);
  const jump = first && settled &&
    (Math.abs(first.projH - settled.projH) > 0.02 || Math.abs(first.projW - settled.projW) > 0.02 ||
     Math.abs(first.centerY - settled.centerY) > 0.02);
  rows.push({ item: `${item.era}/${item.label}`, ...settled, jump: !!jump });
}

console.log(`viewport ${VW}x${VH}`);
for (const r of rows) {
  const pct = v => (v * 100).toFixed(1) + '%';
  console.log(
    `${r.item}  投影高=${pct(r.projH)} 宽=${pct(r.projW)} 中心Y偏差=${pct(r.centerY)} 中心X偏差=${pct(r.centerX)} ` +
    `遮手势开关=${r.hitToggle ? '是' : '否'} 遮归卷印=${r.hitBack ? '是' : '否'} 跳帧=${r.jump ? '有' : '无'}`,
  );
}
browser.kill();
