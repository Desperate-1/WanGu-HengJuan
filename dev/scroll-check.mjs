// 纵向长卷校验（Edge 无头 + CDP）：npm run dev 起本地页后执行
//   node dev/scroll-check.mjs [url]
// 取代 flow-check.mjs / figures-check.mjs 里那些随丝带重构一并退役的断言。校验重点：
//   1 三段流转：landing →（onStart）→ selector →（onSelect）→ viewer →（onBack）→ selector；
//   2 卷面顺序：11 格自屏幕下方（夏）排到上方（清），下标越大屏幕 y 越小，相邻间距恒为 STEP；
//   3 位移口径：居中格＝index 当且仅当 track 的 translateY === index*220（与组件 STEP 同源）；
//   4 方向语义：顶热区／↑ 与「向下滚」＝走向近现代（+1），底热区／↓ 与「向上滚」＝回到远古（−1），
//     端点 disabled 且不越界；滚轮另加 300ms 前沿锁——一串连发只翻一格，锁未松时第二串整串作废；
//   5 左上题辞：逐字取自居中格所属大时代的 groupSummary，换组即换文；分段线恰 4 条（5 组 − 1）；
//   6 数据闭环：点某一格进展馆，题签的朝代名与年代、圆盘上的四枚标签、注入的 --theme-color 都必须就是那一格的；
//   7 「返」字印：左下角、默认取该朝主题色半透明，hover 提到满不透明并起 drop-shadow 外发光，过渡 ≥0.5s；
//   8 风格铁律：屏无滚动条、纸色 #F4F1EA、字色 #33302B、全盘衬线、圆角 0、无 sans-serif 元素。
// 两个口径上的坑（踩过，改脚本时别退回）：
//   · 热区的取样点必须落在卷面之外（x=200）——格子在卷面列内且层序更高，正中那一枪会打到格子上，
//     测出来的「翻卷失败」其实是「入卷成功」。
//   · 回卷后 index 归 0 是设计而非 bug：EraSelector 随 stage 卸载重挂，来处的取景不被记住。
//   · 「上一格再下一格」连着按是回到出发那一格，不是再退一格：底热区那条取 before 与 before*STEP，
//     写成 before−1 会把一次正确的往返报成 FAIL（本轮就这么冤枉过页面一次）。
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const URL_ = process.argv[2] ?? 'http://localhost:5173/';
const PORT = 9337;
const SHOT_DIR = 'dev/screenshots';

// 与 src/data/eras.ts 手工对齐的外部对照表：断言的是「页面真的渲染了这份数据」
const ORDER = ['xia', 'shang', 'zhou', 'qin', 'han', 'sui', 'tang', 'song', 'yuan', 'ming', 'qing'];
const NAMES = ['夏', '商', '周', '秦', '汉', '隋', '唐', '宋', '元', '明', '清'];
const GROUPS = [
  ['xia', '夏商周', '青铜时代：礼与乐铸成秩序。'],
  ['qin', '秦汉', '大一统帝国：车同轨，书同文。'],
  ['sui', '隋唐', '大唐盛世：万国来朝，气象万千。'],
  ['song', '宋元', '市井与山水：雅致走入日常。'],
  ['ming', '明清', '工匠与园林：器物汇入世俗繁华。'],
];
const STEP = 220;
const SETTLE = 950; // 0.8s 的位移跑完再取样，否则读到的是插值中途

const sleep = ms => new Promise(r => setTimeout(r, ms));
// 数据层存的是 hex，落到 computed 上已是 rgb()；按 hex 复算才能断言「三处同一色」而不是「三处都有色」
const hexToRgb = hex => {
  const h = String(hex).replace('#', '');
  return `rgb(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)})`;
};
const results = [];
const check = (name, ok, detail) => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const browser = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${tmpdir()}/wg-scroll-check`,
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
ws.onmessage = e => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise(res => {
  const id = ++seq;
  pending.set(id, res);
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (fn, ...args) => {
  const call = args.map(a => JSON.stringify(a)).join(',');
  const r = await send('Runtime.evaluate', { expression: `(${fn})(${call})`, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  if (!r.result || !r.result.result) throw new Error('CDP 返回异常：' + JSON.stringify(r).slice(0, 400));
  if (r.result.result.value === undefined) throw new Error('求值结果为空：' + JSON.stringify(r).slice(0, 800));
  return r.result.result.value;
};
const setViewport = (width, height) =>
  send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 800 });
const mouse = (type, x, y) =>
  send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mouseReleased' ? 0 : 1 });
const click = async (x, y) => { await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };
const hover = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
const wheelAt = (x, y, deltaY) =>
  send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
// 「快速滑动」＝同一 tick 内连发 n 枪滚轮：防抖做好了就只翻一格
const wheelBurst = (x, y, deltaY, n = 6) => Promise.all(Array.from({ length: n }, () => wheelAt(x, y, deltaY)));
const pressKey = async (keyName, vk) => {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: keyName, key: keyName, windowsVirtualKeyCode: vk });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: keyName, key: keyName, windowsVirtualKeyCode: vk });
};
const shot = async name => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${SHOT_DIR}/${name}`, Buffer.from(r.result.data, 'base64'));
};

// 卷面快照：格子身份与屏幕位置、轨道位移、题辞、热区，以及风格铁律的 computed 取样
const snapshot = () => evaluate(() => {
  const q = s => document.querySelector(s);
  const box = el => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
  };
  const cs = (el, ...props) => {
    if (!el) return null;
    const s = getComputedStyle(el);
    return Object.fromEntries(props.map(p => [p, s[p]]));
  };
  const nodes = [...document.querySelectorAll('.es-node')].map(el => ({
    id: el.dataset.eraId,
    active: el.dataset.active === 'true',
    label: el.querySelector('.es-node-name')?.textContent,
    time: el.querySelector('.es-node-time')?.textContent,
    logo: el.querySelector('.es-node-logo path')?.getAttribute('d') ?? null,
    box: box(el),
  }));
  const m = getComputedStyle(q('.es-track')).transform;
  const nums = !m || m === 'none' ? [0, 0] : m.slice(m.indexOf('(') + 1, -1).split(',').map(Number).slice(-2);
  return {
    stage: { landing: !!q('.lp'), selector: !!q('.es'), viewer: !!q('.wg-app') },
    era: q('.es')?.dataset.era ?? null,
    index: q('.es') ? +q('.es').dataset.index : null,
    dir: q('.es')?.dataset.dir ?? null,
    step: q('.es') ? +q('.es').dataset.step : null,
    nodeCount: nodes.length,
    nodes,
    trackY: nums[1],
    summaryGroup: q('.es-summary-group')?.textContent ?? null,
    summaryText: q('.es-summary-text')?.textContent ?? null,
    summaryBox: box(q('.es-summary')),
    bandBox: box(q('.es-canvas-paper')),
    paperLabel: q('.es-canvas-paper span')?.textContent ?? null,
    dividers: document.querySelectorAll('.es-divider').length,
    focal: !!q('.es-focal'),
    hotTop: q('.es-hot--top') ? { box: box(q('.es-hot--top')), disabled: q('.es-hot--top').disabled, text: q('.es-hot--top').textContent } : null,
    hotBottom: q('.es-hot--bottom') ? { box: box(q('.es-hot--bottom')), disabled: q('.es-hot--bottom').disabled, text: q('.es-hot--bottom').textContent } : null,
    esStyle: cs(q('.es'), 'backgroundColor', 'overflow', 'position', 'width', 'height'),
    bodyStyle: cs(document.body, 'backgroundColor', 'color', 'fontFamily'),
    nodeStyle: cs(q('.es-node'), 'borderRadius', 'boxShadow', 'fontFamily', 'transitionDuration', 'opacity'),
    activeStyle: cs(q('.es-node.is-active'), 'opacity', 'color'),
    doc: { scrollH: document.documentElement.scrollHeight, clientH: document.documentElement.clientHeight, scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth },
    sans: [...document.querySelectorAll('.es *')].filter(el => {
      const f = getComputedStyle(el).fontFamily || '';
      return /sans-serif/i.test(f) && !/serif/i.test(f);
    }).map(el => String(el.className?.baseVal ?? el.className ?? el.tagName).slice(0, 24)),
  };
});

// 键盘走到指定格（唯一可靠的翻页方式：热区在卷面列内会被格子抢走）
const walkTo = async target => {
  await evaluate(() => { document.querySelector('.es').focus(); return true; });
  let cur = (await snapshot()).index;
  let guard = 0;
  while (cur !== target && guard++ < 16) {
    const up = target > cur;
    await pressKey(up ? 'ArrowUp' : 'ArrowDown', up ? 38 : 40);
    await sleep(SETTLE);
    cur = (await snapshot()).index;
  }
  return cur;
};

await send('Page.enable');
await send('Runtime.enable');
await setViewport(1440, 900);
await send('Page.navigate', { url: URL_ });
await sleep(2200);

if (!await evaluate(() => !!document.querySelector('.lp'))) throw new Error('开场页未渲染，请确认 dev 地址：' + URL_);
check('开场页就位（.lp）', true);

// —— landing → selector ——
await click(720, 450);
for (let i = 0; i < 30 && !await evaluate(() => !!document.querySelector('.es')); i++) await sleep(200);
await sleep(1200);
let s = await snapshot();
check('点开场后画卷页接管（.es 挂载、.lp 卸载）', s.stage.selector && !s.stage.landing);
check('满屏取景：.es fixed 且铺满 1440×900', s.esStyle?.position === 'fixed' && s.esStyle.width === '1440px' && s.esStyle.height === '900px', `${s.esStyle?.width}×${s.esStyle?.height}`);
check('overflow:hidden 且文档无滚动条', s.esStyle?.overflow === 'hidden' && s.doc.scrollH <= s.doc.clientH && s.doc.scrollW <= s.doc.clientW, `doc ${s.doc.scrollW}×${s.doc.scrollH} / client ${s.doc.clientW}×${s.doc.clientH}`);
check('案面底色＝宣纸 #F4F1EA（无纯白）', s.esStyle?.backgroundColor === 'rgb(244, 241, 234)', s.esStyle?.backgroundColor);
check('正文色＝深褐 #33302B（无纯黑）', s.bodyStyle?.color === 'rgb(51, 48, 43)', s.bodyStyle?.color);
check('全局衬线、卷上无 sans-serif 元素', /serif/i.test(s.bodyStyle?.fontFamily ?? '') && s.sans.length === 0, s.sans.join(','));
check('格子圆角 0、无投影（不做卡片）', s.nodeStyle?.borderRadius === '0px' && s.nodeStyle?.boxShadow === 'none', `${s.nodeStyle?.borderRadius} / ${s.nodeStyle?.boxShadow}`);
check('格子过渡缓慢（每档 ≥0.5s）', (s.nodeStyle?.transitionDuration ?? '').split(',').every(d => parseFloat(d) >= 0.5), s.nodeStyle?.transitionDuration);

// —— 顺序：远古在下、近现代在上 ——
check('卷面 11 格，顺序＝夏→清', s.nodeCount === 11 && s.nodes.map(n => n.id).join(',') === ORDER.join(','), s.nodes.map(n => n.id).join(','));
check('朝代名逐字取自数据层', s.nodes.map(n => n.label).join('') === NAMES.join(''), s.nodes.map(n => n.label).join(''));
check('每格都带白描 Logo path', s.nodes.every(n => (n.logo ?? '').startsWith('M')));
const ys = s.nodes.map(n => n.box.cy);
check('下标越大屏幕 y 越小（远古在下、近现代在上）', ys.every((y, i) => i === 0 || y < ys[i - 1]), `夏 ${ys[0]?.toFixed(1)} → 清 ${ys[10]?.toFixed(1)}`);
// 脚本里的 STEP 是「外部对照表」，页面的 data-step 是组件写出来的真值；两者一旦分叉，
// 下面所有 translateY／间距断言都会集体变红，所以先单独钉一颗钉子，免得看客误读成取景 bug。
check('组件 STEP 与脚本 STEP 同源（data-step＝220）', s.step === STEP, `页面 data-step=${s.step}`);
check('相邻格间距恒为 STEP=220', s.nodes.every((n, i) => i === 0 || Math.abs((ys[i - 1] - ys[i]) - STEP) < 0.6), `实测 ${(ys[0] - ys[1]).toFixed(2)}`);
check('初始居中＝夏（index 0、translateY 0）', s.index === 0 && s.era === 'xia' && Math.abs(s.trackY) < 0.5, `y=${s.trackY}`);
check('居中格与卷面同轴、且落在视口中线', Math.abs(s.nodes[0].box.cx - s.bandBox.cx) < 1 && Math.abs(s.nodes[0].box.cy - 450) < 1, `cx ${s.nodes[0].box.cx.toFixed(1)}（卷轴 ${s.bandBox.cx.toFixed(1)}）cy ${s.nodes[0].box.cy.toFixed(1)}`);
check('底图为带边框的淡黄长矩形，写着「长卷占位图」', s.paperLabel === '长卷占位图' && s.bandBox.h > 900, `band ${s.bandBox.w.toFixed(0)}×${s.bandBox.h.toFixed(0)}`);
check('分段线恰 4 条（5 个大时代 − 1）', s.dividers === 4, String(s.dividers));
check('取景标记存在', s.focal === true);

// —— 题辞随大时代而变 ——
for (const [firstId, groupName, text] of GROUPS) {
  const i = ORDER.indexOf(firstId);
  const arrived = await walkTo(i);
  s = await snapshot();
  check(`${groupName}：题辞逐字为「${text}」`, arrived === i && s.summaryText === text && s.summaryGroup === groupName, `组「${s.summaryGroup}」句「${s.summaryText}」@index ${s.index}`);
  check(`${groupName}：居中格＝${NAMES[i]}，translateY＝index*STEP`, s.era === firstId && Math.abs(s.trackY - i * STEP) < 0.6, `y=${s.trackY} 期望 ${i * STEP}`);
  await shot(`scroll-desktop-${firstId}.png`);
}
check('题辞在左上且不与卷面相撞（左留白归题辞、卷面偏右）', s.summaryBox.x < 200 && s.summaryBox.y < 300 && s.summaryBox.x + s.summaryBox.w <= s.bandBox.x + 1, `题辞右 ${(s.summaryBox.x + s.summaryBox.w).toFixed(1)} / 卷面左 ${s.bandBox.x.toFixed(1)}`);

// —— 方向：热区与键盘同向，端点夹住 ——
s = await snapshot();
const before = s.index;
const HOT_X = 200; // 卷面之外的取样点
await click(HOT_X, s.hotTop.box.cy);
await sleep(SETTLE);
let after = await snapshot();
check('顶部热区＝走向近现代（下标 +1、画卷向下走）', after.index === before + 1 && Math.abs(after.trackY - (before + 1) * STEP) < 0.6, `${before}→${after.index}，y ${after.trackY}`);
await click(HOT_X, s.hotBottom.box.cy);
await sleep(SETTLE);
after = await snapshot();
// 上一格、下一格连着按：正好回到出发那一格，故下标＝before、trackY＝before*STEP（不是 before−1，那会多退一格）
check('底部热区＝回到远古（下标 −1、画卷向上走）', after.index === before && Math.abs(after.trackY - before * STEP) < 0.6, `${after.index}，y ${after.trackY}`);
check('两条热区各占 20% 屏高（180px）', Math.abs(s.hotTop.box.h - 180) < 1 && Math.abs(s.hotBottom.box.h - 180) < 1, `${s.hotTop.box.h.toFixed(1)} / ${s.hotBottom.box.h.toFixed(1)}`);
check('顶热区提示＝走向近现代，底热区＝回到远古', s.hotTop.text.includes('走向近现代') && s.hotBottom.text.includes('回到远古'));

await walkTo(10);
s = await snapshot();
check('连按 ↑ 停在末格＝清（不外溢）', s.index === 10 && s.era === 'qing', `index ${s.index} era ${s.era}`);
check('到顶后顶热区 disabled、底热区仍可用', s.hotTop.disabled === true && s.hotBottom.disabled === false);
await click(HOT_X, s.hotTop.box.cy);
await sleep(600);
check('disabled 热区点击不越界', (await snapshot()).index === 10);
await walkTo(0);
s = await snapshot();
check('连按 ↓ 停在首格＝夏（不外溢），底热区 disabled', s.index === 0 && s.era === 'xia' && s.hotBottom.disabled === true, `index ${s.index}`);
check('dir 随入口同步（+1 走近现代 / −1 回远古）', s.dir === '-1' || s.dir === '1', String(s.dir));

// —— 滚轮翻页与 300ms 防抖 ——
const WHEEL_X = HOT_X; // 卷面之外，打的是热区那一层，事件照旧冒泡到 .es
const LOCK = await evaluate(() => +(document.querySelector('.es')?.dataset.wheelLock ?? -1));
const WHEEL_LOCK = 300;
const TANG = ['三彩骆驼载乐俑', '舞马衔杯银壶', '昭陵六骏', '海兽葡萄镜'];
check('页面自报防抖窗口＝300ms（与组件常量同源）', LOCK === WHEEL_LOCK, `data-wheel-lock=${LOCK}`);
s = await snapshot();
await wheelBurst(WHEEL_X, s.nodes[0].box.cy, 120);   // 六枪连发＝一次快速向下滑
await sleep(SETTLE);
after = await snapshot();
check('快速向下滑一整串滚轮只翻一格（防抖生效）', after.index === 1 && Math.abs(after.trackY - STEP) < 0.6, `${s.index}→${after.index}，y ${after.trackY}`);
check('向下滚＝走向未来（下标 +1）', after.era === 'shang' && after.dir === '1', `era=${after.era} dir=${after.dir}`);
await wheelBurst(WHEEL_X, after.nodes[1].box.cy, -120); // 等锁释放后再来一串，方向朝上
await sleep(SETTLE);
after = await snapshot();
check('向上滚＝走向远古（再来一串仍能翻，锁会自己松开）', after.index === 0 && after.era === 'xia', `${after.index} era=${after.era}`);
await wheelBurst(WHEEL_X, 450, -120);
await sleep(SETTLE);
after = await snapshot();
check('卷首继续向上滚不外溢（夹持仍归 nextEraIndex 一处管）', after.index === 0, `index ${after.index}`);
await wheelBurst(WHEEL_X, 450, 120);
await sleep(200);
await wheelBurst(WHEEL_X, 450, 120);
await sleep(SETTLE);
after = await snapshot();
check('300ms 锁未松时第二串整串作废（前沿锁定，不补翻）', after.index === 1, `index ${after.index}`);

// —— 点格入卷：数据闭环 ——
await walkTo(6);
s = await snapshot();
const picked = s.nodes[6];
await click(picked.box.cx, picked.box.cy);
for (let i = 0; i < 30 && !await evaluate(() => !!document.querySelector('.wg-app')); i++) await sleep(200);
await sleep(1500);
const v = await evaluate(() => {
  const q = sel => document.querySelector(sel);
  const b = q('.wg-back');
  const r = b?.getBoundingClientRect();
  const svg = q('.wg-back-mark');
  return {
    viewer: !!q('.wg-app'),
    selector: !!q('.es'),
    orb: !!q('.wg-orb'),
    eraId: q('.wg-era')?.dataset.eraId ?? null,
    eraName: q('.wg-era-name')?.textContent ?? null,
    eraTime: q('.wg-era-time')?.textContent ?? null,
    backBox: r ? { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 } : null,
    backStyle: b ? {
      color: getComputedStyle(b).color, opacity: getComputedStyle(b).opacity, filter: getComputedStyle(b).filter,
      position: getComputedStyle(b).position, radius: getComputedStyle(b).borderRadius, bg: getComputedStyle(b).backgroundColor,
      dur: getComputedStyle(b).transitionDuration, font: getComputedStyle(b).fontFamily,
    } : null,
    glyph: svg?.querySelector('.wg-back-glyph')?.textContent ?? null,
    dots: [...document.querySelectorAll('.alb-dot')].map(d => d.getAttribute('aria-label')),
    frames: svg ? svg.querySelectorAll('.wg-back-frame').length : 0,
    frets: svg ? svg.querySelectorAll('.wg-back-frets use').length : 0,
    glyphFont: svg ? getComputedStyle(svg.querySelector('.wg-back-glyph')).fontFamily : null,
    // 主题色：展馆页最外层注入的 CSS 变量，应同时落在轨道细线／朝代题签／这枚印上
    theme: (() => {
      const app = q('.wg-app');
      if (!app) return null;
      const s = getComputedStyle(app);
      return {
        eraId: app.dataset.era ?? null,
        dataTheme: app.dataset.theme ?? null,
        cssVar: s.getPropertyValue('--theme-color').trim(),
        orbit: q('.alb-orbit') ? getComputedStyle(q('.alb-orbit')).borderTopColor : null,
        eraName: q('.wg-era-name') ? getComputedStyle(q('.wg-era-name')).color : null,
      };
    })(),
  };
});
check('点「唐」格进展馆（.es 卸载、.wg-app 与圆盘挂载）', v.viewer && !v.selector && v.orb, `viewer=${v.viewer} selector=${v.selector}`);
check('展馆题签＝所点那一格（数据闭环）', v.eraId === 'tang' && v.eraName === '唐' && /618/.test(v.eraTime ?? ''), `${v.eraName} ${v.eraTime}`);
check('展馆主题色＝所点那一格的 themeColor', v.theme?.eraId === 'tang' && v.theme?.dataTheme === '#C83C23', `${v.theme?.eraId} → ${v.theme?.dataTheme}`);
check('圆盘四枚＝该朝 data.artifacts（逐枚全称取自 ERA_DATA）', v.dots.length === 4 && v.dots.every((label, i) => label === TANG[i]), v.dots.join(' | '));

// —— 「返」字印 ——
check('印在左下角（left<120、底边距屏底<140）', v.backBox && v.backBox.x < 120 && v.backBox.y + v.backBox.h > 900 - 140, `x ${v.backBox?.x.toFixed(0)} 底 ${(v.backBox?.y + v.backBox?.h).toFixed(0)}`);
check('印是手写 SVG：八角双框 + 四角回纹 + 「返」字', v.frames === 2 && v.frets === 4 && v.glyph === '返', `框 ${v.frames} 回纹 ${v.frets} 字「${v.glyph}」`);
check('印内文字仍是衬线（无 sans-serif 漏网）', /serif/i.test(v.glyphFont ?? '') && !/sans-serif/i.test(v.glyphFont ?? ''), v.glyphFont);
check('默认态＝主题色半透明、无底框圆角（不是按钮）', v.backStyle?.color === hexToRgb(v.theme?.dataTheme) && +v.backStyle.opacity < 0.7 && v.backStyle.bg === 'rgba(0, 0, 0, 0)' && v.backStyle.radius === '0px', `${v.theme?.dataTheme} → ${v.backStyle?.color} α${v.backStyle?.opacity}`);
check('主题色三处同源：--theme-color＝轨道细线＝朝代题签', v.theme?.cssVar.toUpperCase() === v.theme?.dataTheme.toUpperCase() && v.theme.orbit === hexToRgb(v.theme.dataTheme) && v.theme.eraName === v.theme.orbit, `${v.theme?.eraId} var=${v.theme?.cssVar} 线=${v.theme?.orbit} 题=${v.theme?.eraName}`);
check('印的过渡缓慢（每档 ≥0.5s）', (v.backStyle?.dur ?? '').split(',').every(d => parseFloat(d) >= 0.5), v.backStyle?.dur);
await hover(v.backBox.cx, v.backBox.cy);
await sleep(1000);
const hv = await evaluate(() => {
  const b = document.querySelector('.wg-back');
  return b ? { color: getComputedStyle(b).color, opacity: getComputedStyle(b).opacity, filter: getComputedStyle(b).filter } : null;
});
check('hover 提到满不透明并起一圈外发光（色相仍是该朝主题色）', !!hv && hv.color === hexToRgb(v.theme?.dataTheme) && +hv.opacity > 0.95 && /drop-shadow/.test(hv.filter), `${hv?.color} α${hv?.opacity} ${hv?.filter}`);
await shot('viewer-back-hover.png');
await click(v.backBox.cx, v.backBox.cy);
for (let i = 0; i < 30 && !await evaluate(() => !!document.querySelector('.es')); i++) await sleep(200);
await sleep(1200);
s = await snapshot();
check('点「返」字印回到朝代长卷（stage 拨回 selector）', s.stage.selector && !s.stage.viewer && s.nodeCount === 11, `selector=${s.stage.selector} viewer=${s.stage.viewer}`);
check('回卷即重挂：取景回到卷首（夏＝index 0）', s.index === 0 && s.era === 'xia', `index ${s.index}`);

// —— 窄屏 ——
await setViewport(390, 844);
await sleep(800);
s = await snapshot();
check('窄屏 390×844：仍无滚动条、11 格齐备', s.doc.scrollH <= s.doc.clientH + 1 && s.nodeCount === 11, `doc ${s.doc.scrollW}×${s.doc.scrollH}`);
check('窄屏题辞与卷面不相交（窄屏断点另调轴与卷宽）', s.summaryBox.x + s.summaryBox.w <= s.bandBox.x + 1, `题辞右 ${(s.summaryBox.x + s.summaryBox.w).toFixed(1)} / 卷面左 ${s.bandBox.x.toFixed(1)}`);
check('窄屏居中格与卷面同轴、仍在屏内', Math.abs(s.nodes[0].box.cx - s.bandBox.cx) < 1 && s.bandBox.x >= -1 && s.bandBox.x + s.bandBox.w <= 391, `卷面 ${s.bandBox.x.toFixed(1)}..${(s.bandBox.x + s.bandBox.w).toFixed(1)}`);
check('窄屏格子不溢出卷面', s.nodes.every(n => n.box.x >= s.bandBox.x - 1 && n.box.x + n.box.w <= s.bandBox.x + s.bandBox.w + 1), `格宽 ${s.nodes[0].box.w.toFixed(1)} / 卷宽 ${s.bandBox.w.toFixed(1)}`);
check('窄屏年代串未折行', s.nodes.every(n => n.box.h < STEP), `格高 ${s.nodes[0].box.h.toFixed(1)}`);
await shot('scroll-mobile.png');

const failed = results.filter(r => !r.ok);
console.log(`\n合计 ${results.length} 项，PASS ${results.length - failed.length}，FAIL ${failed.length}`);
failed.forEach(f => console.log('  FAIL: ' + f.name + (f.detail ? ' — ' + f.detail : '')));
browser.kill();
process.exit(failed.length ? 1 : 0);
