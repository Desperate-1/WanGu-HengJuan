// 朝代选择页字号放大＋阅卷签条＋喇叭图标 校验（Edge 无头 + CDP）：npm run dev 起本地页后执行
//   node dev/ps-typography-check.mjs [url]
// 本轮验收口径（第四十一轮）：
// ① 卡面朝代大字 76px 保持；年代 16/入卷 15/文物名 32/题签 19（top 下移 12px）/上下页 17/造物 32+14/背景题注 15；
// ② 五页纸片视觉左上角坐标与 data.ts 冻结表逐枚吻合（±2.5px）、z 层序不变 ⇒ 交叠关系不变；
// ③ 「点击入卷」悬停浮现（opacity 1）且不压卡面朝代大字（rect 不相交）；
// ④ 阅卷签条 152×56 左下 5%/5%、SVG 背景双金线四角云纹、hover 上抬 1px＋图标吃主题色；未来页同款；
// ⑤ 右上角 44×44 线描喇叭：点击静音（声波隐/斜杠显/::after 退役）、再点恢复；与竖排题签不重叠；
// ⑥ 390×844 无横向溢出，年代/点击入卷/文物名保持隐藏，窄屏字号档（题签16/上下页15/造物25+12/签条128×48）。
// 截图落 dev/screenshots：ps-typo-1 桌面首屏 / 2 入卷悬停 / 3 签条悬停 / 4 静音 / 5 明清页 / 6 卷终页 / 7 移动端 / 8 移动端明清页。
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const URL_ = process.argv[2] ?? 'http://localhost:5173/';
const PORT = 9346;
const SHOT_DIR = 'dev/screenshots';

// data.ts 冻结坐标表（视觉左上角 left/top 百分比，舞台口径）——本轮一字未改，作为对照基准
const TRIO = { back: [45, 30, 10], mid: [28, 35, 20], front: [61, 48, 30] };
const DUO = { back: [32, 32, 10], front: [58, 46, 30] };
const TRIO_ART = [[38, 65], [52, 60]];
const DUO_ART = [[40, 65], [54, 62]];
const BG = [[15, 30, 5], [78, 35, 5]];

const sleep = ms => new Promise(r => setTimeout(r, ms));

// 清理残留无头实例（Edge 单例会把新进程会话委托给旧实例，见 story-check 同款注释）
try {
  const ver = await fetch(`http://127.0.0.1:${PORT}/json/version`);
  const bw = new WebSocket((await ver.json()).webSocketDebuggerUrl);
  await new Promise((res, rej) => { bw.onopen = res; bw.onerror = rej; });
  bw.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
  await sleep(1000);
  bw.close();
} catch { /* 端口干净 */ }

const browser = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${tmpdir()}/wg-ps-typo-check`,
  '--disable-gpu', '--no-first-run', '--window-size=1440,900', 'about:blank',
], { stdio: 'ignore' });
process.on('exit', () => browser.kill());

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
const pageErrors = [];
const consoleErrors = [];
const netErrors = [];
ws.onmessage = e => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Runtime.exceptionThrown') pageErrors.push(msg.params.exceptionDetails?.text ?? 'unknown');
  if (msg.method === 'Log.entryAdded' && msg.params.entry?.level === 'error') consoleErrors.push(msg.params.entry.text ?? 'unknown');
  if (msg.method === 'Network.responseReceived' && msg.params.response?.status >= 400) netErrors.push(`${msg.params.response.status} ${msg.params.response.url}`);
};
const send = (method, params = {}) => new Promise(res => {
  const id = ++seq;
  pending.set(id, res);
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async fn => {
  const r = await send('Runtime.evaluate', { expression: `(${fn})()`, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.text);
  return r.result?.result?.value;
};
const shot = async name => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${SHOT_DIR}/${name}.png`, Buffer.from(r.result.data, 'base64'));
};
const mouseMove = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
const clickAt = async (x, y) => {
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mousePressed' ? 1 : 0 });
  }
};
const clickSel = async sel => {
  const r = await evaluate(`() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }`);
  if (!r) throw new Error(`点击目标不存在：${sel}`);
  await clickAt(r.x, r.y);
};
const setViewport = (width, height, mobile) =>
  send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Network.enable');

const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });

// —— 进入长卷：landing → prologue(Enter) → story(→ 长按) → 遮罩按钮 → selector（不点任何纸片） ——
const enterSelector = async () => {
  for (let i = 0; i < 90; i++) {
    if (await evaluate(() => !!document.querySelector('.ps-stage'))) return true;
    await evaluate(() => {
      document.querySelector('.lp')?.click();
      if (document.querySelector('.sl')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' }));
      if (document.querySelector('.st')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      document.querySelector('.st-veil-btn')?.click();
      return true;
    });
    await sleep(400);
  }
  return false;
};

// —— 纸片坐标采集：视觉左上角相对舞台的 px 偏移 + z ——
const slotRects = () => evaluate(() => {
  const stage = document.querySelector('.ps-stage').getBoundingClientRect();
  const out = [];
  document.querySelectorAll('.ps-slot').forEach(slot => {
    const piece = slot.querySelector('.ps-piece');
    const r = piece.getBoundingClientRect();
    out.push({
      type: slot.dataset.type, role: slot.dataset.role ?? null,
      dx: r.left - stage.left, dy: r.top - stage.top,
      z: Number(getComputedStyle(slot).zIndex),
    });
  });
  return { w: stage.width, h: stage.height, out };
});

const verifyCoords = async (label, trio) => {
  // 等入场错峰浮现完全落定：连续两次采样逐枚差 <0.1px 才测量（翻页退场+stagger 全程可达 3s+）
  let prev = await slotRects();
  for (let i = 0; i < 25; i++) {
    await sleep(400);
    const cur = await slotRects();
    const still = cur.out.length === prev.out.length &&
      cur.out.every((s, j) => Math.abs(s.dx - prev.out[j].dx) < 0.1 && Math.abs(s.dy - prev.out[j].dy) < 0.1);
    prev = cur;
    if (still) break;
  }
  const { w, h, out } = prev;
  const bTable = trio ? TRIO : DUO;
  const aTable = trio ? TRIO_ART : DUO_ART;
  const buildings = out.filter(s => s.type === 'building');
  const artifacts = out.filter(s => s.type === 'artifact');
  const bgs = out.filter(s => s.type === 'background');
  const details = [];
  let ok = buildings.length === Object.keys(bTable).length && artifacts.length === 2 && bgs.length === 2;
  for (const b of buildings) {
    const t = bTable[b.role];
    if (!t) { ok = false; continue; }
    const ex = t[0] / 100 * w, ey = t[1] / 100 * h;
    const good = Math.abs(b.dx - ex) <= 2.5 && Math.abs(b.dy - ey) <= 2.5 && b.z === t[2];
    ok = ok && good;
    details.push(`${b.role}(${b.dx.toFixed(1)},${b.dy.toFixed(1)})期望(${ex.toFixed(1)},${ey.toFixed(1)})z${b.z}${good ? '✓' : '✗'}`);
  }
  artifacts.forEach((a, i) => {
    const ex = aTable[i][0] / 100 * w, ey = aTable[i][1] / 100 * h;
    const good = Math.abs(a.dx - ex) <= 2.5 && Math.abs(a.dy - ey) <= 2.5 && a.z === 35;
    ok = ok && good;
    details.push(`art${i}(${a.dx.toFixed(1)},${a.dy.toFixed(1)})期望(${ex.toFixed(1)},${ey.toFixed(1)})${good ? '✓' : '✗'}`);
  });
  bgs.forEach((g, i) => {
    const ex = BG[i][0] / 100 * w, ey = BG[i][1] / 100 * h;
    const good = Math.abs(g.dx - ex) <= 2.5 && Math.abs(g.dy - ey) <= 2.5 && g.z === 5;
    ok = ok && good;
    details.push(`bg${i}(${g.dx.toFixed(1)},${g.dy.toFixed(1)})期望(${ex.toFixed(1)},${ey.toFixed(1)})${good ? '✓' : '✗'}`);
  });
  check(`${label} 纸片坐标/层序与冻结表吻合`, ok, details.join(' | '));
};

const cssOf = (sel, props, pseudo) => evaluate(`() => {
  const el = document.querySelector(${JSON.stringify(sel)});
  if (!el) return null;
  const cs = getComputedStyle(el${pseudo ? `, ${JSON.stringify(pseudo)}` : ''});
  const o = {};
  for (const p of ${JSON.stringify(props)}) o[p] = cs.getPropertyValue(p);
  return o;
}`);

// ═══════════ 桌面 1440×900 ═══════════
await setViewport(1440, 900, false);
const nav = await send('Page.navigate', { url: URL_ });
if (nav.result?.errorText) throw new Error(`页面加载失败：${nav.result.errorText}`);
await sleep(1200);
await evaluate(() => { localStorage.clear(); return true; }); // 冷启动：清掉上一轮运行残留的页码/静音/造物存档
await send('Page.navigate', { url: URL_ });
if (!await enterSelector()) throw new Error('未能进入朝代选择页（.ps-stage 未挂载）');
await sleep(2200); // 入场错峰浮现落定
await mouseMove(2, 450); // 鼠标停在画外边缘，避免 whileHover 位移干扰坐标测量
await sleep(500);
await shot('ps-typo-1-desktop');

// —— A 字号 ——
const name = await cssOf('.ps-piece--building .ps-piece-name', ['font-size']);
check('A1 卡面朝代大字保持 76px', name?.['font-size'] === '76px', JSON.stringify(name));
const time = await cssOf('.ps-piece--building .ps-piece-time', ['font-size', 'letter-spacing']);
check('A2 年代 16px/字距1px', time?.['font-size'] === '16px' && time?.['letter-spacing'] === '1px', JSON.stringify(time));
const cta = await cssOf('.ps-piece-cta', ['font-size', 'letter-spacing', 'opacity']);
check('A3 点击入卷 15px/字距3px（常态隐藏）', cta?.['font-size'] === '15px' && cta?.['letter-spacing'] === '3px' && cta?.opacity === '0', JSON.stringify(cta));
const artName = await cssOf('.ps-art-name', ['font-size', 'letter-spacing']);
check('A4 文物竖排名 32px/字距5px', artName?.['font-size'] === '32px' && artName?.['letter-spacing'] === '5px', JSON.stringify(artName));
const phase = await evaluate(() => {
  const el = document.querySelector('.ps-phase');
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  const p = el.offsetParent.getBoundingClientRect();
  return { fs: cs.fontSize, ls: cs.letterSpacing, top: r.top, expect: p.top + p.height * 0.05 + 12 };
});
check('A5 题签 19px/字距7px 且 top=5%+12px', phase.fs === '19px' && phase.ls === '7px' && Math.abs(phase.top - phase.expect) <= 1, JSON.stringify(phase));
const navCss = await cssOf('.ps-nav--next', ['font-size', 'padding-top', 'padding-left', 'opacity']);
check('A6 上下页 17px/padding 20 24/常态 α0.5', navCss?.['font-size'] === '17px' && navCss?.['padding-top'] === '20px' && navCss?.['padding-left'] === '24px' && navCss?.opacity === '0.5', JSON.stringify(navCss));
const bgLabel = await cssOf('.ps-piece--background .ps-piece-time', ['font-size', 'letter-spacing', 'color']);
check('A7 背景占位题注 15px（字距3/色 α0.4 不动）', bgLabel?.['font-size'] === '15px' && bgLabel?.['letter-spacing'] === '3px' && bgLabel?.color === 'rgba(51, 48, 43, 0.4)', JSON.stringify(bgLabel));

// —— B 首页（夏商周）坐标 ——
await verifyCoords('B 夏商周页', true);

// —— C 点击入卷悬停 ——
const xiaCenter = await evaluate(() => {
  const el = document.querySelector('.ps-piece--building[data-era-id="xia"]');
  const b = el.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
});
await mouseMove(xiaCenter.x, xiaCenter.y);
await sleep(600);
const hoverCta = await evaluate(() => {
  const piece = document.querySelector('.ps-piece--building[data-era-id="xia"]');
  const cta = piece.querySelector('.ps-piece-cta');
  const name = piece.querySelector('.ps-piece-name');
  const c = cta.getBoundingClientRect(), n = name.getBoundingClientRect();
  const overlap = c.left < n.right && c.right > n.left && c.top < n.bottom && c.bottom > n.top;
  return { opacity: getComputedStyle(cta).opacity, fs: getComputedStyle(cta).fontSize, overlap };
});
check('C 悬停「点击入卷」浮现 opacity1/15px 且不压朝代大字', hoverCta.opacity === '1' && hoverCta.fs === '15px' && !hoverCta.overlap, JSON.stringify(hoverCta));
await shot('ps-typo-2-cta-hover');
await mouseMove(2, 450);
await sleep(500);

// —— D 阅卷签条 ——
const openCss = await evaluate(() => {
  const el = document.querySelector('.ps-open');
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  const svg = el.querySelector('svg');
  const sr = svg.getBoundingClientRect();
  const span = el.querySelector('span');
  return {
    w: r.width, h: r.height, left: r.left, bottomGap: innerHeight - r.bottom,
    fs: cs.fontSize, opacity: cs.opacity, bw: cs.borderTopWidth,
    bgImg: cs.backgroundImage.includes('data:image/svg+xml'), bgColor: cs.backgroundColor,
    svgW: sr.width, svgH: sr.height, svgStroke: getComputedStyle(svg).stroke,
    spanLs: getComputedStyle(span).letterSpacing,
    expectLeft: innerWidth * 0.05, expectBottom: innerHeight * 0.05,
  };
});
check('D1 签条 152×56 左下 5%/5%、18px α1、零 border、SVG 双框云纹背景',
  Math.abs(openCss.w - 152) < 0.5 && Math.abs(openCss.h - 56) < 0.5 &&
  Math.abs(openCss.left - openCss.expectLeft) <= 1 && Math.abs(openCss.bottomGap - openCss.expectBottom) <= 1 &&
  openCss.fs === '18px' && openCss.opacity === '1' && openCss.bw === '0px' && openCss.bgImg &&
  openCss.bgColor === 'rgba(250, 247, 240, 0.72)', JSON.stringify(openCss));
check('D2 签条图标 24×24 金线 α0.85、字距5px',
  Math.abs(openCss.svgW - 24) < 0.5 && Math.abs(openCss.svgH - 24) < 0.5 &&
  openCss.svgStroke === 'rgba(197, 160, 89, 0.85)' && openCss.spanLs === '5px', JSON.stringify(openCss));
const openCenter = await evaluate(() => { const b = document.querySelector('.ps-open').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
await mouseMove(openCenter.x, openCenter.y);
await sleep(500);
const openHover = await evaluate(() => {
  const el = document.querySelector('.ps-open');
  const cs = getComputedStyle(el);
  const theme = getComputedStyle(el).getPropertyValue('--theme-color').trim();
  const probe = document.createElement('span');
  probe.style.color = theme;
  el.parentElement.appendChild(probe);
  const themeRgb = getComputedStyle(probe).color;
  probe.remove();
  return { transform: cs.transform, filter: cs.filter, stroke: getComputedStyle(el.querySelector('svg')).stroke, themeRgb };
});
check('D3 签条 hover 上抬1px＋金晕＋图标吃主题色',
  openHover.transform === 'matrix(1, 0, 0, 1, 0, -1)' && openHover.filter.includes('drop-shadow') && openHover.stroke === openHover.themeRgb,
  JSON.stringify(openHover));
await shot('ps-typo-3-open-hover');
await clickAt(openCenter.x, openCenter.y);
await sleep(1200);
const inScroll = await evaluate(() => !!document.querySelector('.sp'));
check('D4 点签条进阅卷页', inScroll, `.sp=${inScroll}`);
await clickSel('.sp-back');
await sleep(1600);
check('D5 阅卷页返回长卷', await evaluate(() => !!document.querySelector('.ps-stage')), '');
await mouseMove(2, 450);

// —— E 喇叭按钮 ——
const audioBtn = await evaluate(() => {
  const el = document.querySelector('.wg-audio-toggle');
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  const icon = el.querySelector('.wg-audio-icon');
  return {
    w: r.width, h: r.height, top: r.top, rightGap: innerWidth - r.right,
    radius: cs.borderRadius, bg: cs.backgroundColor,
    paths: icon ? icon.querySelectorAll('path').length : 0,
    waveOp: getComputedStyle(el.querySelector('.wg-audio-wave')).opacity,
    slashOp: getComputedStyle(el.querySelector('.wg-audio-slash')).opacity,
    pressed: el.getAttribute('aria-pressed'), label: el.getAttribute('aria-label'),
    text: el.textContent.trim(),
  };
});
check('E1 喇叭 44×44 top/right 10px 圆底纸色、4 path、声波显/斜杠隐、无「声」字',
  Math.abs(audioBtn.w - 44) < 0.5 && Math.abs(audioBtn.h - 44) < 0.5 && Math.abs(audioBtn.top - 10) <= 0.5 &&
  Math.abs(audioBtn.rightGap - 10) <= 0.5 && audioBtn.radius === '50%' && audioBtn.bg === 'rgba(250, 247, 240, 0.55)' &&
  audioBtn.paths === 4 && audioBtn.waveOp === '1' && audioBtn.slashOp === '0' && audioBtn.text === '' &&
  audioBtn.pressed === 'false' && audioBtn.label === '静音', JSON.stringify(audioBtn));
const audioCenter = { x: audioBtn.rightGap, y: 0 };
const ac = await evaluate(() => { const b = document.querySelector('.wg-audio-toggle').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
await clickAt(ac.x, ac.y);
await sleep(500);
const muted = await evaluate(() => {
  const el = document.querySelector('.wg-audio-toggle');
  return {
    cls: el.className, pressed: el.getAttribute('aria-pressed'), label: el.getAttribute('aria-label'),
    waveOp: getComputedStyle(el.querySelector('.wg-audio-wave')).opacity,
    slashOp: getComputedStyle(el.querySelector('.wg-audio-slash')).opacity,
    after: getComputedStyle(el, '::after').display,
    stillSelector: !!document.querySelector('.ps-stage'),
  };
});
check('E2 点一下静音：斜杠显/声波隐/旧::after 退役/aria 同步/不触发页面监听',
  muted.cls.includes('is-muted') && muted.pressed === 'true' && muted.label === '取消静音' &&
  muted.waveOp === '0' && muted.slashOp === '1' && muted.after === 'none' && muted.stillSelector, JSON.stringify(muted));
await shot('ps-typo-4-muted');
await clickAt(ac.x, ac.y);
await sleep(500);
const unmuted = await evaluate(() => {
  const el = document.querySelector('.wg-audio-toggle');
  return { cls: el.className, waveOp: getComputedStyle(el.querySelector('.wg-audio-wave')).opacity, slashOp: getComputedStyle(el.querySelector('.wg-audio-slash')).opacity };
});
check('E3 再点恢复：is-muted 摘除/声波回/斜杠隐', !unmuted.cls.includes('is-muted') && unmuted.waveOp === '1' && unmuted.slashOp === '0', JSON.stringify(unmuted));
const overlapPhase = await evaluate(() => {
  const a = document.querySelector('.wg-audio-toggle').getBoundingClientRect();
  const p = document.querySelector('.ps-phase').getBoundingClientRect();
  return { overlap: a.left < p.right && a.right > p.left && a.top < p.bottom && a.bottom > p.top, aBottom: a.bottom, pTop: p.top };
});
check('E4 喇叭与竖排题签不重叠（题签已下移12px）', !overlapPhase.overlap, JSON.stringify(overlapPhase));

// —— F 上下页 hover ——
const nextBtn = await evaluate(() => { const b = document.querySelector('.ps-nav--next').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
await mouseMove(nextBtn.x, nextBtn.y);
await sleep(1100);
const navHover = await cssOf('.ps-nav--next', ['opacity']);
check('F 上下页 hover α0.85', navHover?.opacity === '0.85', JSON.stringify(navHover));
await mouseMove(2, 450);

// —— G 翻完五页：每页坐标 + 末页造物字号 ——
for (let p = 1; p <= 4; p++) {
  await clickSel('.ps-nav--next');
  await sleep(2000);
  await mouseMove(2, 450);
  await sleep(400);
  await verifyCoords(`G${p} 第${p + 1}页`, false);
}
const forgeFont = await evaluate(() => {
  const main = document.querySelector('.ps-forge-main');
  const sub = document.querySelector('.ps-forge-sub');
  return { main: main && getComputedStyle(main).fontSize, sub: sub && getComputedStyle(sub).fontSize, subLs: sub && getComputedStyle(sub).letterSpacing };
});
check('G5 末页造物入口 32px/14px 字距4px', forgeFont.main === '32px' && forgeFont.sub === '14px' && forgeFont.subLs === '4px', JSON.stringify(forgeFont));
await shot('ps-typo-5-phase4');

// —— H 未来页同款签条：种入已落印存档 → 落笔第十二卷 → 合卷 → 卷终页 ——
await evaluate(() => {
  localStorage.setItem('wg-forge-v1', JSON.stringify({
    choices: { shape: 'ding', material: 'qingtong', pattern: 'yunlei' },
    draft: null,
    sealed: { name: '铜·云雷·三足鼎', tiga: ['以青铜为骨', '取云雷为纹', '铸三足之鼎'], seal: '三足', sealedAt: new Date().toISOString() },
    createdAt: new Date().toISOString(),
  }));
  return true;
});
await clickSel('.ps-nav--forge');
await sleep(1800);
const combineThere = await evaluate(() => !!document.querySelector('.fg-combine'));
check('H1 落笔进第十二卷（锁稿态·合卷可见）', combineThere, `.fg-combine=${combineThere}`);
await clickSel('.fg-combine');
await sleep(1600);
const fpOpen = await evaluate(() => {
  const el = document.querySelector('.fp .ps-open');
  if (!el) return null;
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  return { w: r.width, h: r.height, fs: cs.fontSize, bgImg: cs.backgroundImage.includes('data:image/svg+xml'), bgColor: cs.backgroundColor, left: r.left, bottomGap: innerHeight - r.bottom };
});
check('H2 卷终页左下签条与选择页同款（152×56/18px/同背景）',
  !!fpOpen && Math.abs(fpOpen.w - 152) < 0.5 && Math.abs(fpOpen.h - 56) < 0.5 && fpOpen.fs === '18px' && fpOpen.bgImg && fpOpen.bgColor === 'rgba(250, 247, 240, 0.72)',
  JSON.stringify(fpOpen));
const fpOpenCenter = await evaluate(() => { const b = document.querySelector('.fp .ps-open').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
await mouseMove(fpOpenCenter.x, fpOpenCenter.y);
await sleep(500);
const fpHover = await cssOf('.fp .ps-open', ['transform', 'filter']);
check('H3 卷终页签条 hover 上抬1px＋金晕', fpHover?.transform === 'matrix(1, 0, 0, 1, 0, -1)' && fpHover?.filter.includes('drop-shadow'), JSON.stringify(fpHover));
await shot('ps-typo-6-future');
await clickSel('.fp-back');
await sleep(1800);
check('H4 归卷回长卷末页', await evaluate(() => !!document.querySelector('.ps-stage')), '');

// ═══════════ 移动端 390×844 ═══════════
await setViewport(390, 844, true);
await send('Page.navigate', { url: URL_ });
if (!await enterSelector()) throw new Error('移动端未能进入朝代选择页');
await sleep(2200);
// 冷启动读 localStorage 恢复页码（桌面留在末页）：翻回首页
for (let i = 0; i < 4; i++) {
  const hasPrev = await evaluate(() => !!document.querySelector('.ps-nav--prev'));
  if (!hasPrev) break;
  await clickSel('.ps-nav--prev');
  await sleep(1800);
}
await mouseMove(1, 500);
await sleep(500);
const mob = await evaluate(() => {
  const cs = sel => { const el = document.querySelector(sel); return el ? getComputedStyle(el) : null; };
  const name = cs('.ps-piece--building .ps-piece-name');
  const phase = cs('.ps-phase');
  const nav = cs('.ps-nav--next');
  const open = document.querySelector('.ps-open');
  const or = open.getBoundingClientRect();
  const time = cs('.ps-piece--building .ps-piece-time');
  const cta = cs('.ps-piece-cta');
  const artName = cs('.ps-art-name');
  const audio = document.querySelector('.wg-audio-toggle').getBoundingClientRect();
  const pr = document.querySelector('.ps-phase').getBoundingClientRect();
  return {
    scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
    nameFs: name?.fontSize, phaseFs: phase?.fontSize, phaseLs: phase?.letterSpacing,
    navFs: nav?.fontSize, navPad: nav && `${nav.paddingTop}/${nav.paddingLeft}`,
    openW: or.width, openH: or.height, openFs: getComputedStyle(open).fontSize,
    openSvgW: open.querySelector('svg').getBoundingClientRect().width,
    timeDisp: time?.display, ctaDisp: cta?.display, artDisp: artName?.display,
    audioW: audio.width, audioTop: audio.top, audioRightGap: innerWidth - audio.right,
    overlap: audio.left < pr.right && audio.right > pr.left && audio.top < pr.bottom && audio.bottom > pr.top,
    audioBottom: audio.bottom, phaseTop: pr.top,
  };
});
check('M1 390 无横向溢出', mob.scrollW <= mob.innerW + 1, `scrollW=${mob.scrollW} innerW=${mob.innerW}`);
check('M2 年代/点击入卷/文物名保持隐藏', mob.timeDisp === 'none' && mob.ctaDisp === 'none' && mob.artDisp === 'none', JSON.stringify({ t: mob.timeDisp, c: mob.ctaDisp, a: mob.artDisp }));
check('M3 朝代大字仍 76px（整纸 --ps-piece-scale 收小）', mob.nameFs === '76px', mob.nameFs);
check('M4 窄屏题签16/字距5、上下页15/padding16 18', mob.phaseFs === '16px' && mob.phaseLs === '5px' && mob.navFs === '15px' && mob.navPad === '16px/18px', JSON.stringify(mob));
check('M5 窄屏签条 128×48/16px/图标22', Math.abs(mob.openW - 128) < 0.5 && Math.abs(mob.openH - 48) < 0.5 && mob.openFs === '16px' && Math.abs(mob.openSvgW - 22) < 0.5, JSON.stringify(mob));
check('M6 窄屏喇叭 44/顶右10 且与题签不重叠', Math.abs(mob.audioW - 44) < 0.5 && Math.abs(mob.audioTop - 10) <= 0.5 && Math.abs(mob.audioRightGap - 10) <= 0.5 && !mob.overlap, JSON.stringify(mob));
await shot('ps-typo-7-mobile');
await verifyCoords('M7 移动端夏商周页', true);
for (let p = 1; p <= 4; p++) {
  await clickSel('.ps-nav--next');
  await sleep(1800);
  await mouseMove(1, 500);
  await sleep(300);
  await verifyCoords(`M8-${p} 移动端第${p + 1}页`, false);
}
const mForge = await evaluate(() => {
  const main = document.querySelector('.ps-forge-main');
  const sub = document.querySelector('.ps-forge-sub');
  const sw = document.documentElement.scrollWidth;
  return { main: main && getComputedStyle(main).fontSize, sub: sub && getComputedStyle(sub).fontSize, overflow: sw > innerWidth + 1 };
});
check('M9 移动端末页造物 25/12 且无溢出', mForge.main === '25px' && mForge.sub === '12px' && !mForge.overflow, JSON.stringify(mForge));
await shot('ps-typo-8-mobile-phase4');

// —— 收尾：运行时零错误 ——
check('Z1 全程 0 未捕获异常', pageErrors.length === 0, pageErrors.join(' | ') || '0');
check('Z2 全程 0 控制台错误', consoleErrors.length === 0, consoleErrors.join(' | ') || '0');
check('Z3 全程 0 网络 ≥400', netErrors.length === 0, netErrors.join(' | ') || '0');

let pass = 0, fail = 0;
for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  —— ${r.detail}` : ''}`);
  r.ok ? pass++ : fail++;
}
console.log(`\n${pass} pass / ${fail} fail`);
await send('Browser.close');
browser.kill();
process.exit(fail ? 1 : 0);