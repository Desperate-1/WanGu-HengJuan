// 第四十二轮人工五项的脚本化复核（Edge 无头 + CDP，1440×900）：
//   node dev/manual-check-r42.mjs [url]
// ① 进馆不点任何东西模型即居中（截图像素包围盒中心偏差 ≤2%）
// ② 连续点开 8 件无「只剩红点」 ③ sweep 器物出墨环无白条、爵无墨环
// ④ 阅卷 1440 一屏三行 11 朝＋未来、格宽一致、无横滚 ⑤ 700px 每行可横滑不溢出
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const URL_ = process.argv[2] ?? 'http://localhost:5173/';
const PORT = 9345;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${tmpdir()}/wg-manual-r42`,
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--no-first-run', '--window-size=1440,900', 'about:blank',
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
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise(res => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async fn => {
  const r = await send('Runtime.evaluate', { expression: `(${fn})()`, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result?.result?.value;
};
const evalWith = async (fn, arg) => {
  const r = await send('Runtime.evaluate', { expression: `(${fn})(${JSON.stringify(arg)})`, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result?.result?.value;
};
const clickAt = async (x, y) => {
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mousePressed' ? 1 : 0 });
  }
};

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: URL_ });
await evaluate(() => { localStorage.clear(); sessionStorage.setItem('wg-gesture-mode', '1'); return true; });
await send('Page.reload');

// 开场 → 过场 → 立体书点夏 → 展馆（与 model-check 同路径）
for (let i = 0; i < 40; i++) {
  if (await evaluate(() => !!document.querySelector('.lp'))) break;
  await sleep(400);
}
await evaluate(() => { document.querySelector('.lp')?.click(); return true; });
await sleep(800);
for (let i = 0; i < 120; i++) {
  const s = await evaluate(() => ({
    st: !!document.querySelector('.st'), sl: !!document.querySelector('.sl'),
    veilBtn: !!document.querySelector('.st-veil-btn'), sel: !!document.querySelector('.ps-piece--building'),
  }));
  if (s.sel && !s.st) break;
  if (s.veilBtn) await evaluate(() => { document.querySelector('.st-veil-btn')?.click(); return true; });
  else if (s.st) await evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); return true; });
  else if (s.sl) await evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' })); return true; });
  await sleep(350);
}
await sleep(1500);
for (let i = 0; i < 25; i++) {
  if (await evaluate(() => !!document.querySelector('.wg-orb'))) break;
  await evaluate(() => { document.querySelector('.ps-piece--building[data-era-id="xia"]')?.click(); return true; });
  await sleep(400);
}
if (!await evaluate(() => !!document.querySelector('.wg-orb'))) throw new Error('未能进入展馆页');

const rightState = () => evaluate(() => {
  const right = document.querySelector('.wg-right');
  const canvas = right?.querySelector('canvas');
  const text = document.body.textContent ?? '';
  return {
    hasCanvas: !!canvas, canvasW: canvas?.width ?? 0,
    loading: text.includes('加载中…'), failed: text.includes('3D 模型加载失败'),
    blank: right?.querySelector('.wg-model-blank')?.getAttribute('data-artifact') ?? null,
    cardTitle: document.querySelector('.wg-card h2')?.textContent ?? null,
    toast: document.querySelector('.wg-feedback')?.textContent ?? null,
    hotspots: document.querySelectorAll('.wg-hotspot').length,
  };
});
const waitSettled = async (timeoutMs = 15000) => {
  const t0 = Date.now();
  let s;
  while (Date.now() - t0 < timeoutMs) {
    s = await rightState();
    if (s.hasCanvas && !s.loading) break;
    await sleep(300);
  }
  await sleep(800);
  return rightState();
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

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      ${detail}`); };

// ① 进馆后不点任何东西：截 canvas 区域，页内解码算非背景像素包围盒中心
await waitSettled();
const centering = await evaluate(async () => {
  const hidden = [];
  document.querySelectorAll('.wg-gesture-toggle, .wg-hotspot').forEach(el => { hidden.push(el); el.style.visibility = 'hidden'; });
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const canvas = document.querySelector('.wg-right canvas');
  const b = canvas.getBoundingClientRect();
  window.__clip = { x: b.x, y: b.y, width: b.width, height: b.height };
  window.__restore = () => hidden.forEach(el => { el.style.visibility = ''; });
  return window.__clip;
});
const shotR = await send('Page.captureScreenshot', { format: 'png', clip: { ...centering, scale: 1 } });
await evaluate(() => { window.__restore(); return true; });
const bbox = await evalWith(async dataUrl => {
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = dataUrl; });
  const cv = document.createElement('canvas');
  cv.width = img.width; cv.height = img.height;
  const ctx = cv.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
  const bg = [d[0], d[1], d[2]];
  // 底纹是暖灰（r>g）、器物铜绿/青铜偏冷（g>r）或高饱和：色相＋色差双判据，避免把底纹当模型
  const isModel = i => {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    const diff = Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]);
    return diff > 60 && (g > r + 5 || sat > 40);
  };
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const rowHit = new Array(cv.height).fill(0);
  for (let y = 0; y < cv.height; y++) {
    for (let x = 0; x < cv.width; x++) {
      if (isModel((y * cv.width + x) * 4)) { rowHit[y]++; if (x < x0) x0 = x; if (x > x1) x1 = x; }
    }
  }
  for (let y = 0; y < cv.height; y++) if (rowHit[y] > 3) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0 || y1 < 0) return null;
  return { w: cv.width, h: cv.height, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}, `data:image/png;base64,${shotR.result.data}`);
if (!bbox) check('① 进馆即居中', false, '截图内未找到模型像素');
else {
  const dx = Math.abs(bbox.cx - bbox.w / 2) / bbox.w, dy = Math.abs(bbox.cy - bbox.h / 2) / bbox.h;
  check('① 进馆不点任何东西模型即居中', dx <= 0.02 && dy <= 0.02,
    `画布${bbox.w}x${bbox.h} 中心偏差 x=${(dx * 100).toFixed(2)}% y=${(dy * 100).toFixed(2)}%（阈值2%）`);
}
const s0 = await rightState();
check('① 附：热点已锚定渲染', s0.hotspots >= 1, `wg-hotspot=${s0.hotspots}`);

// ② 连续点开 8 件（夏 4 + 商 4），件件出画布
const XIA = ['乳钉纹铜爵', '绿松石龙形器', '白陶鬶', '牙璋'];
const SHANG = ['青铜爵', '编钟', '妇好鸮尊', '后母戊鼎'];
const selectItem = async label => {
  // 圆盘是移动靶：点不中（卡题不同步）就重取坐标再点，最多 3 次
  for (let k = 0; k < 3; k++) {
    const dot = await dotByLabel(label);
    await clickAt(dot.cx, dot.cy);
    const s = await waitSettled();
    if (s.cardTitle === label) return s;
  }
  return rightState();
};
let streak = 0;
const streakDetail = [];
for (const label of XIA) {
  const s = await selectItem(label);
  const ok = s.hasCanvas && !s.loading && !s.failed && !s.blank && s.cardTitle === label;
  if (ok) streak++;
  streakDetail.push(`${label}:${ok ? 'ok' : JSON.stringify(s)}`);
}
// ③a 绿松石龙形器（sweep）：点模型 → 墨环（中心起小网格找命中点，600ms 节流间隔）
{
  await selectItem('绿松石龙形器');
  await evaluate(() => { const r = document.querySelector('.wg-ring'); if (r) r.dataset.mark = 'old'; return true; });
  const c = await evaluate(() => {
    const b = document.querySelector('.wg-right canvas').getBoundingClientRect();
    return { x: b.x, y: b.y, w: b.width, h: b.height };
  });
  // 龙形器是 S 形扁件，包围盒中心是空隙：截图找离中心最近的「器身像素」再点（等价人工点可见部位）
  await evaluate(() => {
    window.__hidden = [];
    document.querySelectorAll('.wg-gesture-toggle, .wg-hotspot').forEach(el => { window.__hidden.push(el); el.style.visibility = 'hidden'; });
    return true;
  });
  await sleep(120);
  const shotS = await send('Page.captureScreenshot', { format: 'png', clip: { x: c.x, y: c.y, width: c.w, height: c.h, scale: 1 } });
  await evaluate(() => { window.__hidden.forEach(el => { el.style.visibility = ''; }); return true; });
  const hit = await evalWith(async dataUrl => {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = dataUrl; });
    const cv = document.createElement('canvas');
    cv.width = img.width; cv.height = img.height;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const bg = [d[0], d[1], d[2]];
    const isModel = (x, y) => {
      if (x < 0 || y < 0 || x >= cv.width || y >= cv.height) return false;
      const i = (y * cv.width + x) * 4;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      const diff = Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]);
      return diff > 60 && (g > r + 5 || sat > 40);
    };
    let best = null, bestD = Infinity;
    for (let y = 2; y < cv.height - 2; y++) {
      for (let x = 2; x < cv.width - 2; x++) {
        // 只要器身内部像素（十字邻域全中），避开 1px 抗锯齿边缘——边缘点射线会落空
        if (!isModel(x, y) || !isModel(x - 2, y) || !isModel(x + 2, y) || !isModel(x, y - 2) || !isModel(x, y + 2)) continue;
        const dd = (x - cv.width / 2) ** 2 + (y - cv.height / 2) ** 2;
        if (dd < bestD) { bestD = dd; best = { x, y }; }
      }
    }
    return best ? { fx: best.x / cv.width, fy: best.y / cv.height } : null;
  }, `data:image/png;base64,${shotS.result.data}`);
  const probes = hit
    ? [[hit.fx, hit.fy], [hit.fx + 0.02, hit.fy], [hit.fx, hit.fy + 0.02], [hit.fx - 0.02, hit.fy], [0.5, 0.5]]
    : [[0.5, 0.5]];
  let ring = null; const probeLog = [];
  for (const [fx, fy] of probes) {
    const px = c.x + c.w * fx, py = c.y + c.h * fy;
    const top = await evalWith(([x, y]) => {
      const el = document.elementFromPoint(x, y);
      return el ? el.tagName + '.' + (el.className?.baseVal ?? el.className ?? '') : null;
    }, [px, py]);
    await clickAt(px, py);
    await sleep(400);
    const st = await evaluate(() => {
      const r = document.querySelector('.wg-ring');
      return {
        ring: r ? { fresh: r.dataset.mark !== 'old', anim: getComputedStyle(r).animationName, border: getComputedStyle(r).borderTopWidth } : null,
        toast: document.querySelector('.wg-feedback')?.textContent ?? null,
      };
    });
    probeLog.push(`(${fx},${fy}) top=${top} toast=${st.toast ? 'y' : 'n'} ring=${st.ring ? (st.ring.fresh ? 'fresh' : 'old') : 'null'}`);
    if (st.ring?.fresh) { ring = st.ring; break; }
    await sleep(400);
  }
  check('③ 绿松石龙形器点击出墨环（新环、1px、wg-ring-out）',
    !!ring && ring.anim === 'wg-ring-out' && ring.border === '1px',
    probeLog.join(' | '));
  await sleep(1400);
}
// 进商朝
await evaluate(() => { document.querySelector('.wg-back')?.click(); return true; });
await sleep(1200);
for (let i = 0; i < 15; i++) {
  const ok = await evaluate(() => {
    document.querySelector('.ps-piece--building[data-era-id="shang"]')?.click();
    return document.querySelector('.wg-app')?.dataset.era === 'shang' && !!document.querySelector('.wg-orb');
  });
  if (ok) break;
  await sleep(500);
}
await sleep(800);
for (const label of SHANG) {
  const s = await selectItem(label);
  const ok = s.hasCanvas && !s.loading && !s.failed && !s.blank && s.cardTitle === label;
  if (ok) streak++;
  streakDetail.push(`${label}:${ok ? 'ok' : JSON.stringify(s)}`);
}
check('② 连续点开 8 件无「只剩红点」', streak === 8, `8 件中 ${streak} 件出画布且知识卡同步\n      ${streakDetail.join('\n      ')}`);
// ③b 青铜爵：点模型中心 → 出蒸汽/温酒反馈，无新墨环
{
  await selectItem('青铜爵');
  await evaluate(() => { document.querySelectorAll('.wg-ring').forEach(r => { r.dataset.mark = 'old'; }); return true; });
  const c = await evaluate(() => {
    const b = document.querySelector('.wg-right canvas').getBoundingClientRect();
    return { cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
  });
  await clickAt(c.cx, c.cy);
  await sleep(500);
  const st = await evaluate(() => ({
    freshRing: [...document.querySelectorAll('.wg-ring')].some(r => r.dataset.mark !== 'old'),
    toast: document.querySelector('.wg-feedback')?.textContent ?? null,
  }));
  check('③ 青铜爵点击无墨环、出温酒反馈（蒸汽路径）', !st.freshRing && !!st.toast, JSON.stringify(st));
  await sleep(2600);
}

// ④ 阅卷页 1440×900：三行 + 两金线 + 12 格同宽 + 一屏 + 无横滚
await evaluate(() => { document.querySelector('.wg-back')?.click(); return true; });
await sleep(1200);
for (let i = 0; i < 10; i++) {
  if (await evaluate(() => !!document.querySelector('.ps-open'))) break;
  await sleep(300);
}
await evaluate(() => { document.querySelector('.ps-open')?.click(); return true; });
await sleep(1200);
const wide = await evaluate(() => {
  const stage = document.querySelector('.sp-stage');
  const sheet = document.querySelector('.sp-sheet');
  const rows = [...document.querySelectorAll('.sp-row')];
  const cells = [...document.querySelectorAll('.sp-cell')];
  const widths = cells.map(c => c.getBoundingClientRect().width);
  const sb = sheet.getBoundingClientRect();
  return {
    rows: rows.length, rules: document.querySelectorAll('.sp-rule').length, cells: cells.length,
    forgeInRow3: !!rows[2]?.querySelector('.sp-forge-cell'),
    futureName: rows[2]?.querySelector('.sp-group-name')?.textContent ?? null,
    wMin: Math.min(...widths), wMax: Math.max(...widths),
    hScroll: stage.scrollWidth > stage.clientWidth,
    sheetTop: sb.top, sheetBottom: sb.bottom, vh: window.innerHeight,
  };
});
check('④ 阅卷三行＋两金线＋12 格（未来在第三行）',
  wide.rows === 3 && wide.rules === 2 && wide.cells === 12 && wide.forgeInRow3 && wide.futureName === '未来',
  JSON.stringify({ rows: wide.rows, rules: wide.rules, cells: wide.cells, forgeInRow3: wide.forgeInRow3, futureName: wide.futureName }));
check('④ 11 格＋未来格宽完全一致', wide.wMax - wide.wMin < 0.5, `min=${wide.wMin.toFixed(1)} max=${wide.wMax.toFixed(1)}（1440 预期≈116）`);
check('④ 1440×900 一屏见全部、无横向滚动',
  !wide.hScroll && wide.sheetTop >= 0 && wide.sheetBottom <= wide.vh + 1,
  `hScroll=${wide.hScroll} sheet=[${wide.sheetTop.toFixed(0)},${wide.sheetBottom.toFixed(0)}] vh=${wide.vh}`);

// ⑤ 700px：每行独立横滑、页面不横向溢出
await send('Emulation.setDeviceMetricsOverride', { width: 700, height: 900, deviceScaleFactor: 1, mobile: false });
await sleep(800);
const narrow = await evaluate(() => {
  const stage = document.querySelector('.sp-stage');
  const rows = [...document.querySelectorAll('.sp-row')];
  return {
    stageHScroll: stage.scrollWidth > stage.clientWidth,
    bodyHScroll: document.documentElement.scrollWidth > window.innerWidth,
    rows: rows.map(r => ({ scrollable: r.scrollWidth > r.clientWidth, overflowX: getComputedStyle(r).overflowX })),
  };
});
check('⑤ 700px 长行可横滑、页面不溢出',
  !narrow.stageHScroll && !narrow.bodyHScroll && narrow.rows[1].scrollable && narrow.rows.every(r => r.overflowX === 'auto'),
  JSON.stringify(narrow));

const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
ws.close();
browser.kill();
process.exit(failed.length ? 1 : 0);