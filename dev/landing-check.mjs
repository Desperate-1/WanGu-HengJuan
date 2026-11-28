// 开场页校验（第二十六轮·补3 首页终版，Edge 无头 + CDP）：npm run dev 起本地页后执行
//   node dev/landing-check.mjs [url]
// 16 条断言（数值进断言）：四层结构与羽化 mask、纳米老宋题字/字距/墨色、Fredericka 英文一行、
// SVG 朱印（viewBox＋2 text＋mask）、纸面余影 ::after 9%、空格/回车/点击进入、双纸同时抽离、
// 白幕单调升至 ≥.98、.lp 移除 .st 接管、进馆后知识卡吃 SiyinSong、390×844 无溢出竖排、
// 首屏可交互 ≤5s、全程零未捕获异常。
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

const browser = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${tmpdir()}/wg-landing-check`,
  '--disable-gpu', '--no-first-run', '--window-size=1440,900', 'about:blank',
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
const exceptions = [];
ws.onmessage = e => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Runtime.exceptionThrown') {
    exceptions.push(msg.params.exceptionDetails?.exception?.description ?? msg.params.exceptionDetails?.text ?? 'unknown');
  }
};
const send = (method, params = {}) => new Promise(res => {
  const id = ++seq;
  pending.set(id, res);
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async fn => {
  const r = await send('Runtime.evaluate', { expression: `(${fn})()`, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  if (!r.result || !r.result.result) throw new Error('CDP 返回异常：' + JSON.stringify(r).slice(0, 400));
  if (r.result.result.value === undefined) throw new Error('求值结果为空：' + JSON.stringify(r).slice(0, 800));
  return r.result.result.value;
};
// 位移解析：matrix(a,b,c,d,e,f) 的 e/f 即 translate 的 x/y
const ty = m => { const r = /matrix\(([^)]+)\)/.exec(m || 'none'); return r ? +r[1].split(',')[5] : 0; };

const state = () => evaluate(() => {
  const q = s => document.querySelector(s);
  const box = e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom }; };
  const cs = e => getComputedStyle(e);
  const title = e => e ? { text: e.textContent, rect: box(e), color: cs(e).color, ls: cs(e).letterSpacing, size: cs(e).fontSize, font: cs(e).fontFamily, wm: cs(e).writingMode } : null;
  const lp = q('.lp');
  const hint = q('.lp-hint');
  const half = s => q(s) ? { rect: box(q(s)), transform: cs(q(s)).transform } : null;
  const veil = q('.lp-veil');
  const seal = q('.lp-seal');
  const paperAfter = q('.lp-paper') ? getComputedStyle(q('.lp-paper'), '::after') : null;
  const cardH2 = q('.wg-card h2');
  return {
    vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
    hasLanding: !!lp,
    landing: lp ? { rect: box(lp), z: cs(lp).zIndex, cursor: cs(lp).cursor, role: lp.getAttribute('role'), aria: lp.getAttribute('aria-label') } : null,
    hasBase: !!q('.lp-base'),
    top: half('.lp-half--top'),
    bottom: half('.lp-half--bottom'),
    papers: [...document.querySelectorAll('.lp-paper')].map(p => ({ rect: box(p), mask: cs(p).maskImage || cs(p).webkitMaskImage, bg: cs(p).backgroundColor })),
    paperAfter: paperAfter ? { opacity: paperAfter.opacity, bg: paperAfter.backgroundImage.slice(0, 60) } : null,
    veil: veil ? { opacity: cs(veil).opacity, z: cs(veil).zIndex, pe: cs(veil).pointerEvents, bg: cs(veil).backgroundColor } : null,
    titleTop: title(q('.lp-title--top')),
    titleBottom: title(q('.lp-title--bottom')),
    latin: q('.lp-latin') ? { text: q('.lp-latin').textContent, rect: box(q('.lp-latin')), size: cs(q('.lp-latin')).fontSize, font: cs(q('.lp-latin')).fontFamily, wrap: cs(q('.lp-latin')).whiteSpace } : null,
    seal: seal ? {
      tag: seal.tagName.toLowerCase(), viewBox: seal.getAttribute('viewBox'), rect: box(seal),
      texts: [...seal.querySelectorAll('text')].map(t => t.textContent), hasMask: !!seal.querySelector('mask'),
      blend: cs(seal).mixBlendMode, pe: cs(seal).pointerEvents,
    } : null,
    verse: q('.lp-verse')?.textContent ?? null,
    sub: q('.lp-latin-sub')?.textContent ?? null,
    hint: hint ? { text: hint.textContent, rect: box(hint), opacity: cs(hint).opacity, size: cs(hint).fontSize } : null,
    cardFont: cardH2 ? cs(cardH2).fontFamily : null,
    hasSl: !!q('.sl'),
    hasStory: !!q('.st'),
    hasStStage: !!q('.st-stage'),
    selector: q('.ps') ? { opacity: cs(q('.ps')).opacity } : null,
    eraLine: q('.wg-era')?.dataset.eraId ?? null,
    hasOrb: !!q('.wg-orb'),
  };
});

const clickAt = async (x, y) => {
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mousePressed' ? 1 : 0 });
  }
};

mkdirSync(SHOT_DIR, { recursive: true });
const shot = async name => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${SHOT_DIR}/${name}.png`, Buffer.from(r.result.data, 'base64'));
};
const waitLanding = async () => {
  for (let i = 0; i < 60; i++) {
    if (await evaluate(() => !!document.querySelector('.lp-hint'))) return;
    await sleep(100);
  }
  throw new Error(`未渲染出开场页 .lp，请确认 dev 地址：${URL_}`);
};

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

// —— 首屏可交互计时：导航起表，轮询到 .lp 挂载且可点 ——
const t0 = Date.now();
const nav = await send('Page.navigate', { url: NAV_URL });
if (nav.result?.errorText) throw new Error(`页面加载失败：${nav.result.errorText}（${URL_}）`);
let tti = -1;
for (let i = 0; i < 100; i++) {
  const ready = await evaluate(() => {
    const lp = document.querySelector('.lp');
    return !!lp && getComputedStyle(lp).pointerEvents !== 'none' && getComputedStyle(lp).cursor === 'pointer';
  });
  if (ready) { tti = Date.now() - t0; break; }
  await sleep(100);
}
if (tti < 0) throw new Error(`未渲染出开场页 .lp，请确认 dev 地址：${URL_}`);
await sleep(1400); // 等字体 swap 与首帧稳定

const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });

const s0 = await state();

// —— 静帧构图（1440×900 定值表）——
check('01 .lp 整屏覆盖 z200 role=button cursor=pointer', s0.hasLanding && Math.abs(s0.landing.rect.w - s0.vw) < 1 && Math.abs(s0.landing.rect.h - s0.vh) < 1 && s0.landing.z === '200' && s0.landing.role === 'button' && s0.landing.cursor === 'pointer' && s0.landing.aria === '点击任意处开始', JSON.stringify(s0.landing));
check('02 四层结构齐备（base/上纸/下纸/veil）且 .lp-paper 有羽化 mask-image', s0.hasBase && !!s0.top && !!s0.bottom && !!s0.veil && s0.papers.length === 2 && s0.papers.every(p => p.mask && p.mask !== 'none'), `base=${s0.hasBase} top=${!!s0.top} bottom=${!!s0.bottom} veil=${!!s0.veil} mask=${s0.papers.map(p => p.mask?.slice(0, 40)).join(' / ')}`);
const sizeT = parseFloat(s0.titleTop?.size ?? '0');
check('03 万古 纳米老宋 205–215px 墨色 rgb(79,70,46)', !!s0.titleTop && s0.titleTop.text === '万古' && sizeT >= 205 && sizeT <= 215 && /WanGuTitle/.test(s0.titleTop.font) && s0.titleTop.color === 'rgb(79, 70, 46)', `size=${s0.titleTop?.size} font=${s0.titleTop?.font?.slice(0, 40)} color=${s0.titleTop?.color}`);
const lsB = parseFloat(s0.titleBottom?.ls ?? '0');
check('04 恒卷 字距 ≥60px（.32em）', !!s0.titleBottom && s0.titleBottom.text === '恒卷' && lsB >= 60, `letter-spacing=${s0.titleBottom?.ls}`);
check('05 ETERNAL SCROLL 一行 66–70px WanGuDisplay 块底 ≤0.27×vh', !!s0.latin && s0.latin.text.replace(/\s+/g, ' ').trim() === 'ETERNAL SCROLL' && parseFloat(s0.latin.size) >= 66 && parseFloat(s0.latin.size) <= 70 && /WanGuDisplay/.test(s0.latin.font) && s0.latin.wrap === 'nowrap' && s0.latin.rect.h <= parseFloat(s0.latin.size) * 1.6 && s0.latin.rect.bottom <= 0.27 * s0.vh, `size=${s0.latin?.size} h=${s0.latin?.rect.h.toFixed(1)} bottom=${s0.latin?.rect.bottom.toFixed(1)} (0.27vh=${(0.27 * s0.vh).toFixed(0)})`);
check('06 朱印为 SVG viewBox="0 0 36 54" 含 2 text + mask', !!s0.seal && s0.seal.tag === 'svg' && s0.seal.viewBox === '0 0 36 54' && s0.seal.texts.join('') === '恒卷' && s0.seal.hasMask && s0.seal.blend === 'multiply' && s0.seal.pe === 'none', JSON.stringify(s0.seal));
const afterOp = parseFloat(s0.paperAfter?.opacity ?? '0');
check('07 纸面余影 ::after opacity .07–.11（底图 9% 叠回纸面）', !!s0.paperAfter && afterOp >= 0.07 && afterOp <= 0.11 && /landing-painting/.test(s0.paperAfter.bg), `opacity=${s0.paperAfter?.opacity} bg=${s0.paperAfter?.bg}`);
await shot('landing-default');

// —— 空格进入（window 派发，不点 .lp）——
const tKey = Date.now();
await evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space' })); return true; });
const at = async ms => { const wait = tKey + ms - Date.now(); if (wait > 0) await sleep(wait); return state(); };
const mA = await at(220);
check('08 只按一下空格即可进入（220ms 上纸已位移）', ty(mA.top?.transform) < -10, `上纸 ty=${ty(mA.top?.transform).toFixed(1)}px`);
const mB = await at(320);
check('10 退场双纸同时动（上<-40 下>40）', ty(mB.top?.transform) < -40 && ty(mB.bottom?.transform) > 40, `上=${ty(mB.top?.transform).toFixed(1)} 下=${ty(mB.bottom?.transform).toFixed(1)}`);
const mC = await at(600);
const mD = await at(820);
const mE = await at(910);
const veilSeq = [mB, mC, mD, mE].map(m => +(m.veil?.opacity ?? 1));
const monotonic = veilSeq.every((v, i) => i === 0 || v >= veilSeq[i - 1] - 0.02);
check('11 白幕 opacity 单调上升 结束时≥.98', monotonic && veilSeq[veilSeq.length - 1] >= 0.98, `采样=${veilSeq.map(v => v.toFixed(3)).join(' → ')}`);
let done = null;
for (let i = 0; i < 40; i++) {
  done = await state();
  if (!done.hasLanding && (done.hasSl || done.hasStory)) break;
  await sleep(100);
}
const lpGone = !done.hasLanding && (done.hasSl || done.hasStory);
// 文字过场（.sl）靠空格/回车翻屏：持续派发回车直到剧情过场 .st-stage 挂载
let stMounted = false;
for (let i = 0; i < 90; i++) {
  stMounted = await evaluate(() => !!document.querySelector('.st-stage'));
  if (stMounted) break;
  await evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' })); return true; });
  await sleep(400);
}
check('12 退场结束 .lp 移除，经文字过场后 .st 接管（mode="wait"）', lpGone && stMounted, `.lp=${done.hasLanding} .sl=${done.hasSl} .st-stage=${stMounted}`);

// —— 剧情过场 → 长卷 → 展馆：进馆后知识卡吃 SiyinSong ——
// 剧情靠「按住右方向键」死区跟随推进，循环里持续派发 ArrowRight 直到遮罩按钮出现
for (let i = 0; i < 160; i++) {
  if (await evaluate(() => !!document.querySelector('.st-veil-btn'))) break;
  await evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); return true; });
  await sleep(150);
}
await evaluate(() => { document.querySelector('.st-veil-btn')?.click(); return true; });
for (let i = 0; i < 40; i++) {
  const st = await state();
  if (st.selector && parseFloat(st.selector.opacity) > 0.98) break;
  await sleep(150);
}
let figure = null;
for (let i = 0; i < 40; i++) {
  figure = await evaluate(() => {
    const el = document.querySelector('.ps-piece--building[data-era-id="xia"]');
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { cx: Math.round(b.x + b.width / 2), cy: Math.round(b.y + b.height / 2) };
  });
  if (figure) break;
  await sleep(250);
}
if (figure) await clickAt(figure.cx, figure.cy);
let entered = null;
for (let i = 0; i < 40; i++) {
  entered = await state();
  if (entered.hasOrb && entered.cardFont) break;
  await sleep(250);
}
check('13 进馆后 .wg-card h2 font-family 含 SiyinSong', entered.hasOrb && entered.eraLine === 'xia' && /SiyinSong/.test(entered.cardFont ?? ''), `orb=${entered.hasOrb} 题签=${entered.eraLine} figure=${JSON.stringify(figure)} font=${(entered.cardFont ?? '').slice(0, 50)}`);

// —— 点击进入（重载后真点 .lp，320ms 截退场帧）——
await send('Page.navigate', { url: NAV_URL });
await waitLanding();
await sleep(1200);
const tClick = Date.now();
await clickAt(720, 450);
const waitMs = 320 - (Date.now() - tClick);
if (waitMs > 0) await sleep(waitMs);
await shot('landing-exit');
const clicked = await state();
check('附 点击 .lp 同样触发退场（320ms 帧已截）', !clicked.hasLanding || ty(clicked.top?.transform) < -40, `上纸 ty=${ty(clicked.top?.transform).toFixed(1)}`);

// —— 回车进入 ——
await send('Page.navigate', { url: NAV_URL });
await waitLanding();
await sleep(500);
await evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' })); return true; });
let enterOk = false;
for (let i = 0; i < 30; i++) {
  enterOk = await evaluate(() => !document.querySelector('.lp') && (!!document.querySelector('.sl') || !!document.querySelector('.st-stage')));
  if (enterOk) break;
  await sleep(100);
}
check('09 回车同样可进入（.lp 移除、下一段挂载）', enterOk, `next=${enterOk}`);

// —— 窄屏 390×844 ——
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: NAV_URL });
await waitLanding();
await sleep(1400);
const n = await state();
const rightGap = n.vw - (n.titleBottom?.rect.right ?? n.vw);
check('14 390×844 scrollWidth≤391 题字 vertical-rl 恒卷右缘距右≥14px', n.scrollW <= 391 && n.titleTop?.wm === 'vertical-rl' && n.titleBottom?.wm === 'vertical-rl' && rightGap >= 14, `scrollW=${n.scrollW} wm=${n.titleTop?.wm}/${n.titleBottom?.wm} 恒卷右缘距右=${rightGap.toFixed(1)}px`);
await shot('landing-mobile');

check('15 首屏可交互≤5000ms', tti <= 5000, `实测=${tti}ms`);
check('16 全程零未捕获异常', exceptions.length === 0, exceptions.length ? exceptions.join(' | ').slice(0, 400) : '无异常');

const failed = results.filter(r => !r.ok);
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}\n      ${r.detail}`);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
console.log(`首屏可交互实测：${tti}ms（验收 ≤5000ms）`);
ws.close();
browser.kill();
process.exit(failed.length ? 1 : 0);
