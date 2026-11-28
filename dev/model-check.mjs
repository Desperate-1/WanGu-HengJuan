// 真实模型入库专项校验（Edge 无头 + CDP + SwiftShader 软渲染）：npm run dev 起本地页后执行
//   node dev/model-check.mjs [url]
// 校验重点：11 朝 44 件器物逐件点开——44 件均出 WebGL 画布，无「加载中／加载失败」残留；温酒／奏乐点击激活仍出反馈 Toast。
// 画布拖拽旋转无报错；全程收集控制台错误；逐件截图存 dev/screenshots/model-*.png。
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const URL_ = process.argv[2] ?? 'http://localhost:5173/';
// 导航一律自动带 ?guide=off 绕过新手引导；已有 query 时保留其余参数、不覆盖既有 guide
const withGuideOff = u => { const url = new URL(u); if (!url.searchParams.has('guide')) url.searchParams.set('guide', 'off'); return url.toString(); };
const NAV_URL = withGuideOff(URL_);
const PORT = 9334;
const SHOT_DIR = 'dev/screenshots';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// [圆盘 aria-label, 是否有模型]，顺序与 ERA_DATA.artifacts 一致
const ERAS = [
  { id: 'xia', items: [['乳钉纹铜爵', true], ['绿松石龙形器', true], ['白陶鬶', true], ['牙璋', true]] },
  { id: 'shang', items: [['青铜爵', true], ['编钟', true], ['妇好鸮尊', true], ['后母戊鼎', true]] },
  { id: 'zhou', items: [['大盂鼎', true], ['利簋', true], ['玉组佩', true], ['凤纹盉', true]] },
  { id: 'qin', items: [['兵马俑', true], ['铜车马', true], ['半两钱', true], ['秦权诏版', true]] },
  { id: 'han', items: [['长信宫灯', true], ['铜奔马', true], ['素纱襌衣', true], ['金缕玉衣', true]] },
  { id: 'sui', items: [['青瓷莲花尊', true], ['白瓷双系罐', true], ['游春图', true], ['开皇五铢', true]] },
  { id: 'tang', items: [['三彩骆驼载乐俑', true], ['舞马衔杯银壶', true], ['昭陵六骏', true], ['海兽葡萄镜', true]] },
  { id: 'song', items: [['汝窑莲花式温碗', true], ['定窑孩儿枕', true], ['建窑兔毫盏', true], ['清明上河图', true]] },
  { id: 'yuan', items: [['青花鬼谷子下山图罐', true], ['富春山居图', true], ['掐丝珐琅鼎式炉', true], ['卵白釉「枢」府高足杯', true]] },
  { id: 'ming', items: [['成化斗彩鸡缸杯', true], ['铜宣德炉', true], ['三龙二凤冠', true], ['甜白釉僧帽壶', true]] },
  { id: 'qing', items: [['珐琅彩花卉纹瓶', true], ['翠玉白菜', true], ['宜兴紫砂壶', true], ['广彩十三行外销盘', true]] },
];

const browser = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${tmpdir()}/wg-model-check`,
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
const consoleErrors = [];
const toasts = new Set();
ws.onmessage = e => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
  if (msg.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(msg.params.exceptionDetails?.exception?.description ?? msg.params.exceptionDetails?.text ?? 'unknown');
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(msg.params.args.map(a => a.value ?? a.description ?? '').join(' '));
  }
};
const send = (method, params = {}) => new Promise(res => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async fn => {
  const r = await send('Runtime.evaluate', { expression: `(${fn})()`, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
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
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
const nav = await send('Page.navigate', { url: NAV_URL });
if (nav.result?.errorText) throw new Error(`页面加载失败：${nav.result.errorText}`);
// 浏览器 profile 跨次复用：上一轮点过的页码存在 localStorage，会让立体书不开在夏页。清掉再重载。
// 手势模式种入 sessionStorage（组件挂载时读取）：商朝温酒/奏乐走点击降级，解锁 Toast 依赖 useSuccess
await evaluate(() => { localStorage.clear(); sessionStorage.setItem('wg-gesture-mode', '1'); return true; });
await send('Page.reload');

// 开场帘幕 → 剧情过场（方向键推进约 37 步，遮罩按钮出现即点）→ 立体书点夏 → 展馆
for (let i = 0; i < 40; i++) {
  if (await evaluate(() => !!document.querySelector('.lp'))) break;
  await sleep(400);
}
await evaluate(() => { document.querySelector('.lp')?.click(); return true; });
await sleep(800);
const stageState = () => evaluate(() => ({
  st: !!document.querySelector('.st'),
  sl: !!document.querySelector('.sl'),
  veilBtn: !!document.querySelector('.st-veil-btn'),
  sel: !!document.querySelector('.ps-piece--building'),
  orb: !!document.querySelector('.wg-orb'),
  app: !!document.querySelector('.wg-app'),
  xiaBtn: !!document.querySelector('.ps-piece--building[data-era-id="xia"]'),
}));
for (let i = 0; i < 120; i++) {
  const s = await stageState();
  if (s.sel && !s.st) break;
  if (s.veilBtn) {
    await evaluate(() => { document.querySelector('.st-veil-btn')?.click(); return true; });
  } else if (s.st) {
    await evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); return true; });
  } else if (s.sl) {
    // 文字过场夹在开场与剧情之间：回车翻屏直到交棒 story
    await evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' })); return true; });
  }
  await sleep(350);
}
await sleep(1500);
// 立体书入场淡入期间纸片可能尚未可点：点不中就重试，直到展馆挂载
for (let i = 0; i < 25; i++) {
  if (await evaluate(() => !!document.querySelector('.wg-orb'))) break;
  await evaluate(() => { document.querySelector('.ps-piece--building[data-era-id="xia"]')?.click(); return true; });
  await sleep(400);
}
if (!await evaluate(() => !!document.querySelector('.wg-orb'))) throw new Error('未能进入展馆页：' + JSON.stringify(await stageState()));
await sleep(1500);

const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });

const evalWith = async (fn, arg) => {
  const r = await send('Runtime.evaluate', { expression: `(${fn})(${JSON.stringify(arg)})`, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result?.result?.value;
};
// 立体书分五阶段（夏商周/秦汉/隋唐/宋元/明清），返回后重置到第一阶段，先翻页再点朝代
const ERA_PHASE = { xia: 0, shang: 0, zhou: 0, qin: 1, han: 1, sui: 2, tang: 2, song: 3, yuan: 3, ming: 4, qing: 4 };
const enterEra2 = async id => {
  await evaluate(() => { document.querySelector('.wg-back')?.click(); return true; });
  await sleep(1000);
  for (let i = 0; i < 20; i++) {
    if (await evaluate(() => !!document.querySelector('.ps-piece--building'))) break;
    await sleep(300);
  }
  const target = ERA_PHASE[id];
  for (let i = 0; i < 10; i++) {
    const phase = await evaluate(() => Number(document.querySelector('[data-phase]')?.getAttribute('data-phase') ?? -1));
    if (phase === target) break;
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
      return { cx: b.x + b.width / 2, cy: b.y + b.height / 2, active: el.classList.contains('is-active') };
    }, label);
    if (d) return d;
    await sleep(300);
  }
  throw new Error('圆盘标签未找到：' + label);
};

const rightState = () => evaluate(() => {
  const right = document.querySelector('.wg-right');
  const canvas = right?.querySelector('canvas');
  const text = document.body.textContent ?? '';
  return {
    hasCanvas: !!canvas,
    canvasW: canvas?.width ?? 0, canvasH: canvas?.height ?? 0,
    loading: text.includes('加载中…'),
    failed: text.includes('3D 模型加载失败'),
    blank: right?.querySelector('.wg-model-blank')?.getAttribute('data-artifact') ?? null,
    cardTitle: document.querySelector('.wg-card h2')?.textContent ?? null,
    gestureBtn: !!document.querySelector('.wg-gesture button'),
    toast: document.querySelector('.wg-feedback')?.textContent ?? null, // 第四十三轮：反馈纸签由 .wg-toast--feedback 改 .wg-feedback
    unlockToast: document.querySelector('.wg-toast--unlock')?.textContent ?? null,
  };
});

const waitModelSettled = async (expectModel, timeoutMs = 12000) => {
  const t0 = Date.now();
  let s;
  while (Date.now() - t0 < timeoutMs) {
    s = await rightState();
    if (s.unlockToast) toasts.add(s.unlockToast);
    if (expectModel ? (s.hasCanvas && !s.loading) : !!s.blank) break;
    await sleep(300);
  }
  return s;
};

mkdirSync(SHOT_DIR, { recursive: true });

for (let e = 0; e < ERAS.length; e++) {
  const era = ERAS[e];
  if (e > 0) {
    const entered = await enterEra2(era.id);
    check(`进入${era.id}展馆`, entered, `data-era=${await evaluate(() => document.querySelector('.wg-app')?.dataset.era)}`);
  }
  const arias = await evaluate(() => [...document.querySelectorAll('.alb-dot')].map(d => d.getAttribute('aria-label')));
  check(`${era.id} 圆盘4枚且顺序正确`, arias.length === 4 && arias.every((a, i) => a === era.items[i][0]), arias.join('|'));
  for (let i = 0; i < era.items.length; i++) {
    const [label, hasModel] = era.items[i];
    // 每次点击前按 aria-label 重取坐标：选中后圆盘公转停靠，旧坐标会失效
    const dot = await dotByLabel(label);
    await clickAt(dot.cx, dot.cy);
    for (let k = 0; k < 5; k++) {
      const t = await rightState();
      if (t.unlockToast) toasts.add(t.unlockToast);
      await sleep(250);
    }
    const s = await waitModelSettled(hasModel);
    if (s.unlockToast) toasts.add(s.unlockToast);
    check(`${era.id}/${label} 选中且知识卡同步`, (s.cardTitle ?? '') === label, `卡题=${s.cardTitle}`);
    if (hasModel) {
      check(`${era.id}/${label} 模型渲染`, s.hasCanvas && s.canvasW > 0 && !s.loading && !s.failed && !s.blank,
        `canvas=${s.canvasW}x${s.canvasH} loading=${s.loading} failed=${s.failed} blank=${s.blank} 卡题=${s.cardTitle}`);
    } else {
      check(`${era.id}/${label} 保持占位框`, !!s.blank && !s.hasCanvas, `blank=${s.blank}`);
    }
    await shot(`model-${era.id}-${i}`);
    // 标杆用途：商朝爵（温酒）与编钟（奏乐）走点击降级，验证反馈 Toast 仍出
    if (era.id === 'shang' && (i === 0 || i === 1) && s.gestureBtn) {
      const btn = await evaluate(() => {
        const b = document.querySelector('.wg-gesture button');
        const r = b.getBoundingClientRect();
        return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
      });
      await clickAt(btn.cx, btn.cy);
      await sleep(700);
      const after = await rightState();
      if (after.unlockToast) toasts.add(after.unlockToast);
      check(`${label} 点击激活出反馈`, !!after.toast, `toast=${after.toast}`);
      await shot(`model-${era.id}-${i}-use`);
      await sleep(2600);
    }
    // 每朝首件做一次画布拖拽旋转，确认 OrbitControls 无异常
    if (i === 0 && hasModel) {
      const c = await evaluate(() => {
        const b = document.querySelector('.wg-right canvas').getBoundingClientRect();
        return { cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
      });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: c.cx, y: c.cy, button: 'left', clickCount: 1, buttons: 1 });
      for (let k = 1; k <= 8; k++) {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.cx + k * 12, y: c.cy - k * 4, button: 'left', buttons: 1 });
        await sleep(40);
      }
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: c.cx + 96, y: c.cy - 32, button: 'left', clickCount: 1, buttons: 0 });
      await sleep(500);
      const dragged = await rightState();
      check(`${era.id}/${label} 拖拽旋转后仍正常`, dragged.hasCanvas && !dragged.failed, `failed=${dragged.failed}`);
      await shot(`model-${era.id}-${i}-orbit`);
    }
  }
}

// 控制台错误：摄像头在無頭環境必然失敗（NotFoundError/NotAllowedError），属预期降级，不计失败
const benign = /getUserMedia|NotFoundError|NotAllowedError|NotFoundError|Camera|camera|Permissions policy|webglcontext/i;
const realErrors = consoleErrors.filter(t => !benign.test(t));
check('控制台无未捕获错误（摄像头降级除外）', realErrors.length === 0, realErrors.slice(0, 5).join(' || ') || `共${consoleErrors.length}条均为摄像头/权限类预期降级`);
check('解锁 Toast 仍触发（进度逻辑未破坏）', toasts.size > 0, [...toasts].join(' | ') || '未观察到');

const failed = results.filter(r => !r.ok);
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}\n      ${r.detail}`);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
ws.close();
browser.kill();
process.exit(failed.length ? 1 : 0);