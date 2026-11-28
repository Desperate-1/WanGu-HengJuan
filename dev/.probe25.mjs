// 临时探针（第二十五轮·墙盖人层级修复验证）：用完即删。
// 无头 Edge + CDP：起步仕女可见 → 墙带内被墙遮挡 → 终点 picking/reading/finished → 交棒长卷。
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const URL_ = process.argv[2] ?? 'http://localhost:5199/';
const PORT = 9345;
const SHOT_DIR = 'dev/screenshots';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${tmpdir()}/wg-probe25`,
  '--disable-gpu', '--no-first-run', '--window-size=1440,900', 'about:blank',
], { stdio: 'ignore' });

let target;
for (let i = 0; i < 40 && !target; i++) {
  await sleep(500);
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
    target = (await res.json()).find(t => t.type === 'page');
  } catch { /* 尚未就绪 */ }
}
if (!target) { browser.kill(); throw new Error('未取到 CDP page target'); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const pending = new Map();
const pageErrors = [];
ws.onmessage = e => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Runtime.exceptionThrown') pageErrors.push(msg.params.exceptionDetails?.text ?? 'unknown');
};
const send = (method, params = {}) => new Promise(res => {
  const id = ++seq;
  pending.set(id, res);
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async fn => {
  const r = await send('Runtime.evaluate', { expression: `(${fn})()`, returnByValue: true, awaitPromise: true });
  const ex = r.result?.exceptionDetails ?? r.exceptionDetails;
  if (ex) throw new Error(ex.exception?.description ?? ex.text);
  return r.result?.result?.value;
};
const shot = async name => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${SHOT_DIR}/${name}.png`, Buffer.from(r.result.data, 'base64'));
};
const clickAt = async (x, y) => {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
};
const key = (type, k) => send('Runtime.evaluate', {
  expression: `window.dispatchEvent(new KeyboardEvent('${type}', { key: '${k}' }))`, returnByValue: true,
});
const geo = () => evaluate(() => {
  const q = s => document.querySelector(s);
  const m = getComputedStyle(q('.st-figure')).transform.match(/matrix\(([^)]+)\)/);
  const figX = m ? +m[1].split(',')[4] : 0;
  const r = q('.st-lady').getBoundingClientRect();
  return { figX, phase: q('.st')?.dataset.phase ?? null, lady: { x: r.x + r.width / 2, y: r.y + r.height / 2 }, story: !!q('.st') };
});

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) { pass++; console.log(`  PASS ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? ' · ' + detail : ''}`); }
};

await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url: URL_ });
let btn = null;
for (let i = 0; i < 60 && !btn; i++) {
  await sleep(500);
  btn = await evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('开始'));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
}
check('landing 开始按钮存在', !!btn);
if (!btn) {
  console.log('DEBUG url/body:', await evaluate(() => ({ url: location.href, head: document.body.innerText.slice(0, 120), html: document.documentElement.outerHTML.slice(0, 300) })));
  console.log('DEBUG pageErrors:', pageErrors);
  ws.close(); browser.kill(); process.exit(1);
}
await clickAt(btn.x, btn.y);
await sleep(1600);
const g0 = await geo();
check('story 挂载·walking 起步', g0.story && g0.phase === 'walking' && g0.figX < 1, `figX=${g0.figX}`);
const layer = await evaluate(() => {
  const cs = s => getComputedStyle(document.querySelector(s));
  const wrap = document.querySelector('.st-figure-track').parentElement;
  return {
    bg: cs('.st-track').zIndex, fig: cs('.st-figure-track').zIndex, wall: cs('.st-wall-track').zIndex,
    wrapZ: cs(wrap).zIndex ?? getComputedStyle(wrap).zIndex, iso: getComputedStyle(wrap).isolation,
    order: !!(document.querySelector('.st-figure-track').compareDocumentPosition(document.querySelector('.st-wall-track')) & Node.DOCUMENT_POSITION_FOLLOWING),
  };
});
check('层级 bg1 < 包裹2(isolate) < 仕女10 < 墙50 且 DOM 先人后墙',
  layer.bg === '1' && layer.wrapZ === '2' && layer.iso === 'isolate' && layer.fig === '10' && layer.wall === '50' && layer.order,
  JSON.stringify(layer));
await shot('occl-1-start');

await key('keydown', 'ArrowRight');
let wallShot = false;
const t0 = Date.now();
let g = g0;
while (Date.now() - t0 < 12000) {
  g = await geo();
  if (!wallShot && g.figX > 1000 && g.figX < 1500) { await shot('occl-2-wall'); wallShot = true; }
  if (g.phase !== 'walking') break;
  await sleep(120);
}
await key('keyup', 'ArrowRight');
check('墙带内截图已取（figX 1000–1500＝世界 1448–1948 不透明带）', wallShot, `figX=${g.figX.toFixed(1)}`);
check('走到终点触发 picking', g.phase === 'picking' || g.phase === 'reading', `phase=${g.phase}`);
await shot('occl-3-pick');
await sleep(1700);
const gRead = await geo();
check('picking→reading', gRead.phase === 'reading' || gRead.phase === 'finished', `phase=${gRead.phase}`);
const scrollOp = await evaluate(() => getComputedStyle(document.querySelector('.st-scroll')).opacity);
check('reading 卷轴淡出', +scrollOp < 0.5, `opacity=${scrollOp}`);
await sleep(1700);
const gFin = await geo();
check('reading→finished 遮罩', gFin.phase === 'finished', `phase=${gFin.phase}`);
await sleep(1800);
await shot('occl-4-veil');
const veilBtn = await evaluate(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('展开画卷'));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
check('遮罩「展开画卷」按钮在屏', !!veilBtn);
await clickAt(veilBtn.x, veilBtn.y);
await sleep(1800);
const handed = await evaluate(() => !document.querySelector('.st'));
check('交棒长卷（story 卸载）', handed);
await shot('occl-5-selector');
check('无页内运行时异常', pageErrors.length === 0, pageErrors.join('|'));

console.log(`\nprobe25: ${pass} passed / ${fail} failed`);
ws.close();
browser.kill();
process.exit(fail ? 1 : 0);