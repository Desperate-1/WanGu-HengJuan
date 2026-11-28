// 首次新手引导验收（Edge 无头 + CDP）：npm run dev 起本地页后执行
//   node dev/onboarding-check.mjs [url]
// 覆盖：11 步逐步步进与文案、目标框并集/挖洞、锁定（洞外拦截/洞内放行）、
// 引导期纸片/阅卷页零淡入（opacity===1、截图非空白）、selector-pick 额外洞放行「上一阶段」、
// viewer-model 手势开关 mask 重新压暗、步骤11 不渲染跳过按钮（点任意区域结束）、
// 反馈纸签 4.2s、已解锁 Toast、跳过引导、阅卷页 X/4 与 N/44 计数、
// 字体栈回退、?guide=off 绕行、390×844 窄屏全流程（提示框不溢出＋重出 01/04/06/11 mobile 截图）。
// 截图落 dev/screenshots/onboarding-*.png。
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const URL_ = process.argv[2] ?? 'http://localhost:5173/';
const PORT = 9336;
const SHOT_DIR = 'dev/screenshots';
// 每次跑用全新 profile：localStorage 干净，首访流程可重放
const PROFILE = `${tmpdir()}/wg-onboarding-check-${Date.now()}`;

const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${PROFILE}`,
  '--disable-gpu', '--no-first-run', '--autoplay-policy=no-user-gesture-required',
  '--window-size=1440,900', 'about:blank',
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
const send = (method, params = {}) => new Promise(res => {
  const id = ++seq;
  pending.set(id, res);
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (fn, arg) => {
  const expression = arg === undefined ? `(${fn})()` : `(${fn})(${JSON.stringify(arg)})`;
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result?.result?.value;
};
const clickAt = async (x, y) => {
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mousePressed' ? 1 : 0 });
  }
};
const rectOf = (sel) => evaluate((s) => {
  const el = document.querySelector(s);
  if (!el) return null;
  const b = el.getBoundingClientRect();
  return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
}, sel);
const clickSel = async sel => { const r = await rectOf(sel); if (!r) throw new Error(`未找到 ${sel}`); await clickAt(r.cx, r.cy); };
const shot = async name => {
  mkdirSync(SHOT_DIR, { recursive: true });
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${SHOT_DIR}/${name}.png`, Buffer.from(r.result.data, 'base64'));
  return r.result.data;
};
// 截图缩样到 96×96 后统计量化颜色数：>8 视为非空白
const colorCount = (b64) => evaluate(async (d) => {
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('截图解码失败')); img.src = `data:image/png;base64,${d}`; });
  const c = document.createElement('canvas');
  c.width = 96; c.height = 96;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, 96, 96);
  const px = ctx.getImageData(0, 0, 96, 96).data;
  const set = new Set();
  for (let i = 0; i < px.length; i += 4) set.add((px[i] >> 3) * 65536 + (px[i + 1] >> 3) * 256 + (px[i + 2] >> 3));
  return set.size;
}, b64);
const piecesOpacity = () => evaluate(() =>
  [...document.querySelectorAll('.ps-piece--building')].map(el => getComputedStyle(el).opacity));

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });

const report = (extra) => {
  if (extra) results.push({ name: '脚本异常', ok: false, detail: extra });
  const failed = results.filter(r => !r.ok);
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `\n      ${r.detail}` : ''}`);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  try { browser.kill(); } catch { /* 已退出 */ }
  return failed.length;
};
process.on('uncaughtException', (e) => {
  try { ws.close(); } catch { /* 忽略 */ }
  process.exit(report(String(e?.message ?? e)) ? 1 : 0);
});

// —— 引导状态探针 ——
const guideState = () => evaluate(() => ({
  step: localStorage.getItem('wg-guide-step'),
  done: localStorage.getItem('wg-guide-done'),
  panel: document.querySelector('.wg-guide-panel')?.textContent ?? null,
  main: document.querySelector('.wg-guide-main')?.textContent ?? null,
  sub: document.querySelector('.wg-guide-sub')?.textContent ?? null,
  cont: document.querySelector('.wg-guide-cont')?.textContent ?? null,
  hasLock: !!document.querySelector('.wg-guide-lock'),
  hasDim: !!document.querySelector('.wg-guide-dim'),
  hasFrame: !!document.querySelector('.wg-guide-frame'),
  hasSkip: !!document.querySelector('.wg-guide-skip'),
  dimFill: document.querySelector('.wg-guide-dim rect[mask]')?.getAttribute('fill') ?? null,
  frame: (() => { const el = document.querySelector('.wg-guide-frame'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })(),
  panelRect: (() => { const el = document.querySelector('.wg-guide-panel'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })(),
  toast: document.querySelector('.wg-toast--unlock')?.textContent ?? null,
  feedback: document.querySelector('.wg-feedback')?.textContent ?? null,
  vw: innerWidth, vh: innerHeight,
}));
// elementFromPoint 单独求值（returnByValue 不能带函数）
const hitAt2 = async (x, y) => {
  const r = await send('Runtime.evaluate', { expression: `(() => { const el = document.elementFromPoint(${x}, ${y}); return el ? el.tagName.toLowerCase() + '.' + (el.getAttribute('class') ?? '') : null; })()`, returnByValue: true });
  return r.result?.result?.value ?? null;
};
// 步进后 React 层要等 rAF 量到目标框才渲染提示框：连带等到主标题变为新步文案，避免读到上一步残影
const waitPanelShown = async () => {
  for (let i = 0; i < 30; i++) {
    if (await evaluate(() => !!document.querySelector('.wg-guide-panel'))) return;
    await sleep(150);
  }
};
const waitStep = async (step, timeout = 12000, expectMain = null) => {
  for (let i = 0; i < timeout / 200; i++) {
    const s = await evaluate(() => localStorage.getItem('wg-guide-step'));
    if (s === step) {
      if (!expectMain) { await waitPanelShown(); return true; }
      for (let j = 0; j < timeout / 200; j++) {
        const m = await evaluate(() => document.querySelector('.wg-guide-main')?.textContent ?? null);
        if (m === expectMain) return true;
        await sleep(200);
      }
      return false;
    }
    await sleep(200);
  }
  return false;
};
const waitGone = async (step, timeout = 10000) => {
  for (let i = 0; i < timeout / 200; i++) {
    const s = await evaluate(() => localStorage.getItem('wg-guide-step'));
    if (s !== step) return true;
    await sleep(200);
  }
  return false;
};
const waitSel = async (sel, timeout = 15000) => {
  for (let i = 0; i < timeout / 300; i++) {
    if (await evaluate((s) => !!document.querySelector(s), sel)) return true;
    await sleep(300);
  }
  return false;
};

// 从开场走到沙盘（引导第 1 步出现即停）
async function walkthroughToSelector() {
  for (let i = 0; i < 90; i++) {
    if (await evaluate(() => !!document.querySelector('.wg-guide-panel'))) return true;
    await evaluate(() => {
      document.querySelector('.lp')?.click();
      if (document.querySelector('.sl')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' }));
      if (document.querySelector('.st')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      document.querySelector('.st-veil')?.click();
      return true;
    });
    await sleep(400);
  }
  return false;
}

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
const nav = await send('Page.navigate', { url: URL_ });
if (nav.result?.errorText) throw new Error(`页面加载失败：${nav.result.errorText}（${URL_}）`);
await sleep(1500);
check('首访进入沙盘即出引导第 1 步', await walkthroughToSelector(), await evaluate(() => JSON.stringify({ step: localStorage.getItem('wg-guide-step'), done: localStorage.getItem('wg-guide-done') })));

// —— 步骤 1 selector-cards：并集框全部朝代卡，整屏点击即进下一步 ——
let g = await guideState();
check('步骤1 文案（朝代卡/点开进入对应朝代/点任意区域继续）',
  g.main === '朝代卡' && g.sub === '点开进入对应朝代' && g.cont === '—— 点任意区域继续 ——', `${g.main}｜${g.sub}｜${g.cont}`);
const cardsCover = await evaluate(() => {
  const f = document.querySelector('.wg-guide-frame')?.getBoundingClientRect();
  if (!f) return { ok: false, n: 0 };
  const cards = [...document.querySelectorAll('.ps-piece--building')].map(el => el.getBoundingClientRect()).filter(b => b.width > 0 || b.height > 0);
  // 并集框按视口裁切（unionRect 行为一致），故卡片 rect 先夹回视口再比
  const ok = cards.length > 0 && cards.every(b => {
    const x1 = Math.max(0, b.x), y1 = Math.max(0, b.y);
    const x2 = Math.min(innerWidth, b.x + b.width), y2 = Math.min(innerHeight, b.y + b.height);
    return x1 >= f.x - 2 && y1 >= f.y - 2 && x2 <= f.x + f.width + 2 && y2 <= f.y + f.height + 2;
  });
  return { ok, n: cards.length };
});
check('步骤1 金框为全部朝代卡的并集框', cardsCover.ok, `卡数=${cardsCover.n}`);
const cardHit = await evaluate(() => {
  const el = document.querySelector('.ps-piece--building');
  const b = el.getBoundingClientRect();
  const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
  return top ? top.className : null;
});
check('步骤1 锁定层盖住朝代卡（点卡不会误入卷）', String(cardHit).includes('wg-guide-lock'), `命中=${cardHit}`);
const op1 = await piecesOpacity();
check('步骤1 朝代卡 computed opacity 全为 1（引导期不做入场淡入）',
  op1.length > 0 && op1.every(o => o === '1'), `opacity=${op1.join(',')}`);
await sleep(300);
const shot01 = await shot('onboarding-01-selector-cards');
const colors01 = await colorCount(shot01);
check('步骤1 截图非空白', colors01 > 8, `量化颜色数=${colors01}`);
const neutral = { x: 15, y: 450 };
await clickAt(neutral.x, neutral.y);
check('步骤1 整屏点击进第 2 步', await waitStep('selector-next', 12000, '章节切换'));

// —— 步骤 2 selector-next：只许点右下「下一页」，洞外拦截 ——
g = await guideState();
check('步骤2 文案（章节切换/点右下“下一页”…）',
  g.main === '章节切换' && g.sub === '点右下“下一页”，看更多朝代' && g.cont === '—— 点“下一页”继续 ——', `${g.main}｜${g.sub}｜${g.cont}`);
await shot('onboarding-02-selector-next');
await clickAt(neutral.x + 200, neutral.y);
g = await guideState();
check('步骤2 洞外点击被拦截（仍在第 2 步）', g.step === 'selector-next', `step=${g.step}`);
const nextBtn = await rectOf('[data-nav="next"]');
const nextHit = await hitAt2(nextBtn.cx, nextBtn.cy);
check('步骤2 洞内放行（下一页按钮可直接命中）', String(nextHit).includes('ps-nav'), `命中=${nextHit}`);
await clickAt(nextBtn.cx, nextBtn.cy);
const paged = await waitStep('selector-prev', 12000, '上一阶段');
const phaseNow = await evaluate(() => document.querySelector('.ps')?.dataset.phase);
check('步骤2 点下一页后 phase 变化并进第 3 步', paged && phaseNow === '1', `phase=${phaseNow}`);

// —— 步骤 3 selector-prev：框左上按钮，整屏点击继续 ——
g = await guideState();
check('步骤3 文案（上一阶段/想回上一页…）', g.main === '上一阶段' && g.sub === '想回上一页，点左上这里', `${g.main}｜${g.sub}`);
await shot('onboarding-03-selector-prev');
await clickAt(700, 450);
check('步骤3 整屏点击进第 4 步', await waitStep('selector-pick', 12000, '现在点一张喜欢的朝代卡'));

// —— 步骤 4 selector-pick：只许点朝代卡；额外洞放行「上一阶段」 ——
g = await guideState();
check('步骤4 文案（现在点一张喜欢的朝代卡/想回上一页提示）',
  g.main === '现在点一张喜欢的朝代卡' && g.sub === '想回上一页，点左上这里' && g.cont === '—— 点朝代卡继续 ——', `${g.main}｜${g.sub}｜${g.cont}`);
const op4 = await piecesOpacity();
check('步骤4 朝代卡 computed opacity 全为 1（换层无淡入，点不到透明卡）',
  op4.length > 0 && op4.every(o => o === '1'), `opacity=${op4.join(',')}`);
await sleep(300);
const shot04 = await shot('onboarding-04-selector-pick');
const colors04 = await colorCount(shot04);
check('步骤4 截图非空白', colors04 > 8, `量化颜色数=${colors04}`);
// 洞外拦截先在 phase 1 验证（回 phase 0 后卡片并集框位置不同）
await clickAt(neutral.x + 200, neutral.y);
g = await guideState();
check('步骤4 洞外点击被拦截', g.step === 'selector-pick', `step=${g.step}`);
// 额外洞：第 3 步没点过 prev，这里也能直接命中并回上一页，且引导不退出
const prevR = await rectOf('[data-nav="prev"]');
const prevHit = prevR ? await hitAt2(prevR.cx, prevR.cy) : null;
check('步骤4 [data-nav="prev"] 经额外洞可命中', String(prevHit).includes('ps-nav'), `命中=${prevHit}`);
if (prevR) await clickAt(prevR.cx, prevR.cy);
const prevBack = await evaluate(() => ({
  phase: document.querySelector('.ps')?.dataset.phase ?? null,
  step: localStorage.getItem('wg-guide-step'),
  done: localStorage.getItem('wg-guide-done'),
}));
check('步骤4 点 prev 回上一页且引导不退出（phase=0、仍 selector-pick）',
  prevBack.phase === '0' && prevBack.step === 'selector-pick' && prevBack.done !== '1', JSON.stringify(prevBack));
// 额外洞随 prev 卸载自动忽略：phase 0 无 prev，不报错不卡住
const prevGone = await evaluate(() => !document.querySelector('[data-nav="prev"]'));
check('步骤4 phase 0 无 prev 时引导照常（额外洞自动忽略）', prevGone && (await guideState()).step === 'selector-pick');
// 已回 phase 0（夏商周）：点第一张建筑卡，Toast 断言放宽到「已解锁：×」
// Toast 只活 3s 而无头 CDP 往返可达秒级：先在页内挂 MutationObserver，插入瞬间记录文本与 z
await evaluate(() => {
  window.__toastSeen = null;
  const mo = new MutationObserver(() => {
    const el = document.querySelector('.wg-toast--unlock');
    if (el && !window.__toastSeen) window.__toastSeen = { text: el.textContent, z: getComputedStyle(el).zIndex };
  });
  mo.observe(document.body, { childList: true, subtree: true });
});
await clickSel('.ps-piece--building');
check('步骤4 点朝代卡入卷并进第 5 步', await waitStep('viewer-disk', 12000, '左侧圆盘') && await waitSel('.wg-app'));
const toastSeen = await evaluate(() => window.__toastSeen);
check('首阅该朝出「已解锁：×」Toast 且压过遮罩（z=10002）',
  /^已解锁：.+/.test(toastSeen?.text ?? '') && toastSeen?.z === '10002', `toast=${toastSeen?.text} z=${toastSeen?.z}`);

// —— 步骤 5 viewer-disk ——
g = await guideState();
check('步骤5 文案（左侧圆盘/滚轮切换文物）', g.main === '左侧圆盘' && g.sub === '滚轮切换文物', `${g.main}｜${g.sub}`);
await shot('onboarding-05-viewer-disk');
await clickAt(700, 800);
check('步骤5 整屏点击进第 6 步', await waitStep('viewer-model', 12000, '文物模型'));

// —— 步骤 6 viewer-model：挖掉手势开关；点文物→遮罩退场→纸签 4.2s→手势步 ——
g = await guideState();
check('步骤6 文案（文物模型/拖动旋转，点一下试试）', g.main === '文物模型' && g.sub === '拖动旋转，点一下试试', `${g.main}｜${g.sub}`);
await shot('onboarding-06-viewer-model');
const toggle = await rectOf('.wg-gesture-toggle');
const toggleHit = await hitAt2(toggle.cx, toggle.cy);
check('步骤6 手势开关被盖回（洞内挖除，点不到）', String(toggleHit).includes('wg-guide-lock'), `命中=${toggleHit}`);
// 只锁不暗会显得可点：mask 里必须有白色 rect 把 notch 重新压暗（截图人工复核 onboarding-06）
const maskFills = await evaluate(() =>
  [...document.querySelectorAll('.wg-guide-dim mask rect')].map(r => r.getAttribute('fill')));
check('步骤6 手势开关在压暗 mask 中被重新压暗（fill=#fff rect）', maskFills.includes('#fff'), `fills=${maskFills.join(',')}`);
const right = await rectOf('.wg-right');
const artName = await evaluate(() => (document.querySelector('.wg-card h2')?.textContent ?? '').trim().slice(0, 6) || null);
// 模型网格不一定铺满整列：多个候选点逐个试，谁唤起纸签算谁
for (const dy of [0.1, 0, 0.25, -0.15]) {
  await clickAt(right.cx, right.cy + right.h * dy);
  if (await evaluate(() => !!document.querySelector('.wg-feedback'))) break;
  await sleep(1200);
}
const veilGone = await evaluate(() => !document.querySelector('.wg-guide-panel') && !document.querySelector('.wg-guide-lock'));
check('步骤6 点文物后引导遮罩立即退场', veilGone);
await waitSel('.wg-feedback', 4000);
g = await guideState();
const fbFont = await evaluate(() => getComputedStyle(document.querySelector('.wg-feedback') ?? document.body).fontFamily);
check('反馈纸签出现（文物名＋正文）且用 var(--font-serif)', !!g.feedback && !!artName && g.feedback.includes(artName) && /SiyinSong/.test(fbFont), `feedback=${(g.feedback ?? '').slice(0, 30)} 卡题=${artName} font=${(fbFont ?? '').split(',')[0]}`);
await shot('onboarding-feedback');
await sleep(2200);
const stillThere = await evaluate(() => !!document.querySelector('.wg-feedback'));
check('纸签停留超过 3s（4.2s 契约）', stillThere);
check('步骤6 纸签 4.2s 后进第 7 步', await waitStep('viewer-gesture', 12000, '手势模式'));

// —— 步骤 7 viewer-gesture：只提示，不打开摄像头 ——
g = await guideState();
check('步骤7 文案（手势模式/挥挥手也能触发互动）', g.main === '手势模式' && g.sub === '挥挥手也能触发互动', `${g.main}｜${g.sub}`);
await shot('onboarding-07-viewer-gesture');
await clickAt(700, 800);
check('步骤7 整屏点击进第 8 步（未触动手势开关）',
  await waitStep('viewer-zoom', 12000, '滑动鼠标滚轮，还能放大缩小哦') && await evaluate(() => !document.querySelector('.wg-gesture')), '');

// —— 步骤 8 viewer-zoom：不锁、压暗 32%、滚轮可用 ——
g = await guideState();
check('步骤8 单行文案（滑动鼠标滚轮，还能放大缩小哦）', g.main === '滑动鼠标滚轮，还能放大缩小哦' && !g.sub, `${g.main}`);
check('步骤8 压暗降到 0.32 且无锁定层', (g.dimFill ?? '').includes('0.32') && !g.hasLock, `fill=${g.dimFill} lock=${g.hasLock}`);
const wheelHit = await hitAt2(right.cx, right.cy);
check('步骤8 滚轮/点击可直达模型区（不拦截）', !String(wheelHit).includes('wg-guide-lock'), `命中=${wheelHit}`);
await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: right.cx, y: right.cy, deltaX: 0, deltaY: 200 });
await shot('onboarding-08-viewer-zoom');
await clickAt(700, 800);
check('步骤8 点击进第 9 步', await waitStep('viewer-back', 12000, '点击 归卷 返回'));

// —— 步骤 9 viewer-back：只框归卷 ——
g = await guideState();
check('步骤9 单行文案（点击 归卷 返回）', g.main === '点击 归卷 返回' && g.cont === '—— 点“归卷”继续 ——', `${g.main}｜${g.cont}`);
await shot('onboarding-09-viewer-back');
await clickAt(neutral.x + 200, neutral.y + 200);
g = await guideState();
check('步骤9 洞外点击被拦截', g.step === 'viewer-back', `step=${g.step}`);
await clickSel('.wg-back');
check('步骤9 点归卷回沙盘并进第 10 步', await waitStep('selector-scroll', 12000, '点击阅卷按钮') && await waitSel('.ps'));

// —— 步骤 10 selector-scroll：只框阅卷 ——
g = await guideState();
check('步骤10 单行文案（点击阅卷按钮）', g.main === '点击阅卷按钮' && g.cont === '—— 点“阅卷”继续 ——', `${g.main}｜${g.cont}`);
await shot('onboarding-10-selector-scroll');
await clickSel('.ps-open');
check('步骤10 点阅卷进第 11 步', await waitStep('scroll-progress', 12000, '阅卷进度') && await waitSel('.sp'));

// —— 步骤 11 scroll-progress：不压暗、框 .sp-count、提示框在左侧、点任意处结束 ——
g = await guideState();
check('步骤11 文案（阅卷进度/收集情况/点任意区域结束）',
  g.main === '阅卷进度' && g.sub === '这里可以查看各朝代文物的收集情况' && g.cont === '—— 点任意区域结束 ——', `${g.main}｜${g.sub}`);
check('步骤11 不压暗（无 dim 层）', !g.hasDim && g.hasFrame, `dim=${g.hasDim} frame=${g.hasFrame}`);
check('步骤11 提示框在 .sp-count 左侧', g.panelRect && g.frame && g.panelRect.x + g.panelRect.w <= g.frame.x + 4, `panel右缘=${g.panelRect?.x + g.panelRect?.w} frame左缘=${g.frame?.x}`);
const panelFont = await evaluate(() => getComputedStyle(document.querySelector('.wg-guide-panel')).fontFamily);
const siteFont = await evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--site-font').trim());
check('提示框字体走 --font-serif（SiyinSong 栈）', /SiyinSong/.test(panelFont) && siteFont.startsWith('"SiyinSong", "STSong", "华文宋体"'), `font=${panelFont.split(',')[0]} --site-font=${siteFont.slice(0, 48)}`);
const fallbackW = await evaluate(() => {
  const s = document.createElement('span');
  s.style.cssText = 'position:fixed;left:-9999px;font-family:var(--site-font);font-size:24px';
  s.textContent = '樂襌鬶·–「」';
  document.body.appendChild(s);
  const w = s.getBoundingClientRect().width;
  s.remove();
  return w;
});
check('源缺字 7 字回落渲染（宽度>0，无豆腐塌陷）', fallbackW > 40, `width=${fallbackW.toFixed(1)}`);
const spOp = await evaluate(() => {
  const el = document.querySelector('.sp');
  return el ? getComputedStyle(el).opacity : null;
});
check('步骤11 .sp computed opacity 为 1（引导期无 0.7s 淡入发白）', spOp === '1', `opacity=${spOp}`);
check('步骤11 不渲染跳过按钮（点任意区域即结束，不压 .sp-back 返印）',
  !(await evaluate(() => !!document.querySelector('.wg-guide-skip'))));
await sleep(300);
const shot11 = await shot('onboarding-11-scroll-progress');
const colors11 = await colorCount(shot11);
check('步骤11 截图非空白', colors11 > 8, `量化颜色数=${colors11}`);
// 计数：每朝格 X/4，和 = 已收集 N/44
const counts = await evaluate(() => {
  const cells = [...document.querySelectorAll('.sp-cell-count')].map(el => el.textContent);
  const sum = cells.reduce((n, t) => n + parseInt(t, 10), 0);
  const head = document.querySelector('.sp-count')?.textContent ?? '';
  const rows = document.querySelectorAll('.sp-row').length;
  return { cells, sum, head, rows, collectMatch: head.match(/已收集 (\d+)\/44/)?.[1] };
});
check('每朝格右下角 X/4（11 格、未来格不计）', counts.cells.length === 11 && counts.cells.every(t => /^\d\/4$/.test(t)), counts.cells.join(' '));
check('「已收集 N/44」与各格之和一致，且保留「已阅」', Number(counts.collectMatch) === counts.sum && /已阅/.test(counts.head), `head=${counts.head} sum=${counts.sum}`);
check('三行布局不变（夏商周/秦汉…/未来）', counts.rows === 3, `rows=${counts.rows}`);
await clickAt(700, 700);
await waitGone('scroll-progress');
g = await guideState();
check('步骤11 点任意处结束：done=1、遮罩全部移除', g.done === '1' && !g.panel && !g.hasLock && !g.hasFrame && !g.hasSkip, `done=${g.done} panel=${g.panel}`);

// —— 跳过引导：清档重放，第 1 步直接跳过 ——
await evaluate(() => { localStorage.removeItem('wg-guide-done'); localStorage.removeItem('wg-guide-step'); });
await send('Page.navigate', { url: URL_ });
await sleep(1200);
check('重放：第 1 步再次出现', await walkthroughToSelector());
const skipR = await rectOf('.wg-guide-skip');
check('跳过按钮固定右上（top≈14 right≈110）', skipR && Math.abs(skipR.y - 14) < 6 && Math.abs(1440 - (skipR.x + skipR.w)) < 130, JSON.stringify(skipR && { x: skipR.x, y: skipR.y }));
await shot('onboarding-skip');
await clickSel('.wg-guide-skip');
await sleep(400);
g = await guideState();
check('点跳过引导即 done 并移除遮罩', g.done === '1' && !g.panel && !g.hasLock && !g.hasFrame, `done=${g.done} panel=${g.panel}`);

// —— 390×844 窄屏：提示框不溢出、跳过可点 ——
await evaluate(() => { localStorage.removeItem('wg-guide-done'); localStorage.removeItem('wg-guide-step'); });
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: URL_ });
await sleep(1200);
check('窄屏重放：第 1 步出现', await walkthroughToSelector());
g = await guideState();
const inViewport = g.panelRect && g.panelRect.x >= 0 && g.panelRect.y >= 0 && g.panelRect.x + g.panelRect.w <= 390 && g.panelRect.y + g.panelRect.h <= 844;
check('窄屏提示框不溢出视口', inViewport, JSON.stringify(g.panelRect));
const skipM = await rectOf('.wg-guide-skip');
const skipHitM = await hitAt2(skipM.cx, skipM.cy);
check('窄屏跳过按钮右上可点（top≈54 right≈90）',
  skipM && Math.abs(skipM.y - 54) < 8 && Math.abs(390 - (skipM.x + skipM.w)) < 110 && String(skipHitM).includes('wg-guide-skip'),
  `rect=${JSON.stringify(skipM && { x: Math.round(skipM.x), y: Math.round(skipM.y) })} 命中=${skipHitM}`);
await shot('onboarding-mobile');

// —— 窄屏全流程步进：重出 onboarding-01/04/06/11 mobile 截图 ＋ 同款断言 ——
const mop1 = await piecesOpacity();
check('窄屏步骤1 朝代卡 computed opacity 全为 1', mop1.length > 0 && mop1.every(o => o === '1'), `opacity=${mop1.join(',')}`);
await sleep(300);
const mshot01 = await shot('onboarding-01-selector-cards-mobile');
const mcolors01 = await colorCount(mshot01);
check('窄屏步骤1 截图非空白', mcolors01 > 8, `量化颜色数=${mcolors01}`);
await clickAt(15, 450);
check('窄屏步骤1 整屏点击进第 2 步', await waitStep('selector-next', 15000, '章节切换'));
const mNext = await rectOf('[data-nav="next"]');
await clickAt(mNext.cx, mNext.cy);
check('窄屏步骤2 点下一页进第 3 步', await waitStep('selector-prev', 15000, '上一阶段'));
await clickAt(195, 420);
check('窄屏步骤3 整屏点击进第 4 步', await waitStep('selector-pick', 15000, '现在点一张喜欢的朝代卡'));
const mop4 = await piecesOpacity();
check('窄屏步骤4 朝代卡 computed opacity 全为 1', mop4.length > 0 && mop4.every(o => o === '1'), `opacity=${mop4.join(',')}`);
await sleep(300);
const mshot04 = await shot('onboarding-04-selector-pick-mobile');
const mcolors04 = await colorCount(mshot04);
check('窄屏步骤4 截图非空白', mcolors04 > 8, `量化颜色数=${mcolors04}`);
const mPrev = await rectOf('[data-nav="prev"]');
const mPrevHit = mPrev ? await hitAt2(mPrev.cx, mPrev.cy) : null;
check('窄屏步骤4 [data-nav="prev"] 经额外洞可命中', String(mPrevHit).includes('ps-nav'), `命中=${mPrevHit}`);
if (mPrev) { await clickAt(mPrev.cx, mPrev.cy); await sleep(600); }
const mBack = await evaluate(() => ({ phase: document.querySelector('.ps')?.dataset.phase ?? null, step: localStorage.getItem('wg-guide-step') }));
check('窄屏步骤4 点 prev 回上一页且引导不退出', mBack.phase === '0' && mBack.step === 'selector-pick', JSON.stringify(mBack));
await clickSel('.ps-piece--building');
check('窄屏步骤4 点朝代卡入卷进第 5 步', await waitStep('viewer-disk', 15000, '左侧圆盘') && await waitSel('.wg-app'));
await clickAt(195, 700);
check('窄屏步骤5 整屏点击进第 6 步', await waitStep('viewer-model', 15000, '文物模型'));
await sleep(300);
await shot('onboarding-06-viewer-model-mobile');
const mToggle = await rectOf('.wg-gesture-toggle');
const mToggleHit = mToggle ? await hitAt2(mToggle.cx, mToggle.cy) : null;
check('窄屏步骤6 手势开关仍被锁定层拦截', String(mToggleHit).includes('wg-guide-lock'), `命中=${mToggleHit}`);
const mRight = await rectOf('.wg-right');
for (const dy of [0.1, 0, 0.25, -0.15]) {
  await clickAt(mRight.cx, mRight.cy + mRight.h * dy);
  if (await evaluate(() => !!document.querySelector('.wg-feedback'))) break;
  await sleep(1200);
}
check('窄屏步骤6 点文物→反馈纸签→进第 7 步', await waitStep('viewer-gesture', 20000, '手势模式'));
await clickAt(195, 700);
check('窄屏步骤7 进第 8 步', await waitStep('viewer-zoom', 15000, '滑动鼠标滚轮，还能放大缩小哦'));
await clickAt(195, 700);
check('窄屏步骤8 进第 9 步', await waitStep('viewer-back', 15000, '点击 归卷 返回'));
await clickSel('.wg-back');
check('窄屏步骤9 点归卷回沙盘进第 10 步', await waitStep('selector-scroll', 15000, '点击阅卷按钮') && await waitSel('.ps'));
await clickSel('.ps-open');
check('窄屏步骤10 点阅卷进第 11 步', await waitStep('scroll-progress', 15000, '阅卷进度') && await waitSel('.sp'));
const mSpOp = await evaluate(() => {
  const el = document.querySelector('.sp');
  return el ? getComputedStyle(el).opacity : null;
});
check('窄屏步骤11 .sp computed opacity 为 1', mSpOp === '1', `opacity=${mSpOp}`);
check('窄屏步骤11 不渲染跳过按钮', !(await evaluate(() => !!document.querySelector('.wg-guide-skip'))));
await sleep(300);
const mshot11 = await shot('onboarding-11-scroll-progress-mobile');
const mcolors11 = await colorCount(mshot11);
check('窄屏步骤11 截图非空白', mcolors11 > 8, `量化颜色数=${mcolors11}`);
await clickAt(195, 700);
await waitGone('scroll-progress');
g = await guideState();
check('窄屏步骤11 点任意处结束：done=1', g.done === '1' && !g.panel && !g.hasFrame, `done=${g.done}`);

// —— ?guide=off 绕行（dev 脚本通道）——
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await evaluate(() => { localStorage.removeItem('wg-guide-done'); localStorage.removeItem('wg-guide-step'); });
await send('Page.navigate', { url: `${URL_.split('?')[0]}?guide=off` });
await sleep(1200);
await evaluate(() => {
  document.querySelector('.lp')?.click();
  return true;
});
await sleep(600);
for (let i = 0; i < 60; i++) {
  const at = await evaluate(() => !!document.querySelector('.ps'));
  if (at) break;
  await evaluate(() => {
    document.querySelector('.lp')?.click();
    if (document.querySelector('.sl')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' }));
    if (document.querySelector('.st')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    document.querySelector('.st-veil')?.click();
    return true;
  });
  await sleep(400);
}
g = await guideState();
const offOk = await evaluate(() => !!document.querySelector('.ps') && !document.querySelector('.wg-guide-panel') && !document.querySelector('.wg-guide-skip') && !document.querySelector('.wg-guide-lock'));
check('?guide=off 到沙盘无任何引导层（旧脚本可直点朝代卡）', offOk, `step=${g.step} done=${g.done}`);
const directHit = await evaluate(() => {
  const el = document.querySelector('.ps-piece--building');
  if (!el) return null;
  const b = el.getBoundingClientRect();
  const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
  return top ? top.className : null;
});
check('绕行后朝代卡可直接命中', String(directHit).includes('ps-piece--building'), `命中=${directHit}`);

ws.close();
process.exit(report() ? 1 : 0);
