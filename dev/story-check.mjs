// 剧情过场全流程校验（Edge 无头 + CDP）：npm run dev 起本地页后执行
//   node dev/story-check.mjs [url]
// 本轮「任务签宣纸片＋角花／星芒指示件／块面方向键／全站喇叭字形」校验重点（人物路径与摄像机几何冻结不动，
// SPEED=TOTAL/9 整程 9 秒不变）：
// 保留第二十四轮 16:9 舞台/死区摄像机/折线匀速/状态机全部断言（本地常量同步组件现值
// SEG1=16 / SEG2_X=224 / X_END=1700），另新增/调整——
// ① 提示锚点 left 58%/top 50%（928/450）保留、无框无底（transparent/border 0）保留，22px/字距 1.5px 常亮；
// ② 方向键左右各一（左右 3%＋bottom 10%）、中心 (48,810)/(1552,810)、块面箭头 SVG 64px、热区 68×68，
//    实心朱砂 #B33A2F＋面描边 #C5A059 1.5px＋底描边纸色 #F4F1EA 3.5px，且中心 y 与旁白中心 y 差 ≤2px；
// ③ 旁白锚点 left 50%/bottom 10%（800/90）、单行（offsetHeight 不随文案长度变化）、21px/字距 1px；
// ④ 首次按键后提示 0.8s easeInOut 内 opacity→0 并卸载；
// ⑤ 单程按序恰 4 句：下台阶→松风→落花→近卷（逐字相符），「竹帘」被 R2 跳过不出现（设计意图非 bug）；
// ⑥ 一次性句重复跨阈值不再现（R4）、复写句 6s 内不重出（R3）、冷却过后重出；
// ⑦ reading/finished 旁白为空（进入 reading 即清空，绝不与终幕标题同屏；picking 期间「近卷」可读完）；
// ⑧ 遮罩文案「开卷有声」「一窥究竟」；
// ⑨ 390×844 无横向溢出、提示/旁白 16px、方向键热区 ≥48×48 且中心在画幅内；
// ⑩ 全程 0 未捕获异常、0 控制台错误、0 个 404；
// ⑪ 任务签宣纸片：纸底 #E8D8B8 α0.97＋1px rgba(120,100,70,.35) 暗纸边＋feTurbulence 0.9 噪点 α0.05、
//    四角角花（4 枚 SVG、横 24–34/竖 18–26 四角各异、2px #3A3227 α0.6、末端 5px 回勾、无整圈灰框）、
//    朱印 20×20/13px、主行 21px/1.5px＋副行 14px/1px（主行下 4px）；两拍主副行逐字
//    （「一 · 循廊而行／随她走进画里，看看有什么」→ 越过 SCROLL_ENTER_X 换「二 · 前方有光／前方亮着什么，走近些」）、picking 后卸载；
// ⑫ 星芒指示件＝SVG path（119×136 画布显示高 72px、折角填充弧＋evenodd 菱形环、#F0D49A 填充/#8C7A46 描边、
//    right 9%/top 50%），仅卷轴在画外时挂载、越过 SCROLL_ENTER_X 后卸载；.st-scroll 的 filter 含 drop-shadow；
// ⑬ 全站喇叭：44×44 热区、无背景/无边框/无圆角，图标 34px、喇叭体 #F0D49A 填充＋#8C7A46 1px 描边、
//    声波 #8C7A46 1.6px；点击静音 opacity 0.55＋斜杠、再点恢复。
// 截图落 dev/screenshots：story-1 起步 / 2 行走 / 3 左行转身 / 4 拾取 / 5 捧读 / 6 遮罩 / 7 交棒 / 8 移动端
//   / 9 任务签+提示首帧 / 10 旁白 / 11 新遮罩 / 12 任务签+星芒 / 13 方向键 / 14 喇叭（静音态）/ 15 任务签第二拍。
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const URL_ = process.argv[2] ?? 'http://localhost:5173/';
// 导航一律自动带 ?guide=off 绕过新手引导；已有 query 时保留其余参数、不覆盖既有 guide
const withGuideOff = u => { const url = new URL(u); if (!url.searchParams.has('guide')) url.searchParams.set('guide', 'off'); return url.toString(); };
const NAV_URL = withGuideOff(URL_);
const PORT = 9344;
const SHOT_DIR = 'dev/screenshots';

// 与组件同口径：折线冻结常量以组件现值为准（SEG1=16 / SEG2_X=224 / X_END=1700；
// 旧脚本值 128/1065.75 属历史漂移，本轮同步），摄像机死区 350，卷轴终点锁随 X_END 派生
const CAM_DEAD = 350;
const FIG_LEFT_PX = 448;                 // 28%×1600
const FIG_BOTTOM_PX = 279;               // 31%×900
const SEG1 = 16;
const SEG2_X = 224;
const KNEE2_X = SEG1 + SEG2_X;           // 240：下台阶踏板落地点（「下台阶」旁白阈值）
const SEG2 = Math.hypot(SEG2_X, 108);
const X_END = 1700;                      // 组件冻结现值
const SEG3 = X_END - SEG1 - SEG2_X;
const TOTAL = SEG1 + SEG2 + SEG3;
const SPEED = TOTAL / 9;               // 本轮唯一时序改动：整程 9s
const CAM_END = -(X_END - CAM_DEAD);     // -1350
const SCROLL_WORLD = FIG_LEFT_PX + X_END + 140;   // 2288（屏幕位置仍 938＝仕女 798＋伸手 140）
const SCROLL_ENTER_X = SCROLL_WORLD - 1600 + CAM_DEAD;   // 1038：卷轴刚滑进画面那一刻的 ladyX
const SCROLL_BOTTOM_PX = 1750 * 0.09;    // 157.5 → 落地线 742.5
const MISSION_TEXT = ['一 · 循廊而行', '二 · 前方有光'];   // 任务签两拍主行（与组件 MISSION_BEATS 逐字一致）
const MISSION_SUB = ['随她走进画里，看看有什么', '前方亮着什么，走近些'];   // 两拍副行
const WALL_RATIO = 2512 / 5010;          // wall/bg 绘出宽比（同高 900，自然 2512×848 vs 5010×848）
// 旁白五句（与组件 NARR_LINES 逐字一致）
const NARR_TEXT = {
  stair: '好奇心驱使着你迈步，门扉后究竟有什么？',
  pine: '风过松枝，满树针叶齐响，侧耳细听或许还有鸟啼。',
  petal: '季花开得正盛，花瓣徐落。',
  blind: '檐下的竹帘半卷着，听不见半点人声。',
  scroll: '一轴长卷，正安静地等待着谁的到来。',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

// 清理上一轮残留无头实例：Edge 单例机制会让同 user-data-dir 的新进程把会话委托给旧实例后立刻退出，
// 脚本随之连上状态残缺的旧实例，表现为「landing 挂载失败／图片加载失败」这类伪故障
try {
  const ver = await fetch(`http://127.0.0.1:${PORT}/json/version`);
  const bw = new WebSocket((await ver.json()).webSocketDebuggerUrl);
  await new Promise((res, rej) => { bw.onopen = res; bw.onerror = rej; });
  bw.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
  await sleep(1000);
  bw.close();
} catch { /* 端口干净、无残留实例 */ }

const browser = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${tmpdir()}/wg-story-check`,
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
  const ex = r.result?.exceptionDetails ?? r.exceptionDetails;
  if (ex) throw new Error(ex.exception?.description ?? ex.text);
  return r.result?.result?.value;
};
const shot = async name => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${SHOT_DIR}/${name}.png`, Buffer.from(r.result.data, 'base64'));
};
const waitFor = async (fn, ms = 8000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await evaluate(fn)) return true;
    await sleep(120);
  }
  return false;
};

// 页内读数 helper：computed transform 的平移分量（matrix 的 e/f；none 记 0）。
// 每个闭包自带 helper，evaluate 只序列化函数本体、不传参。
const geo = () => evaluate(() => {
  const t = e => { const m = getComputedStyle(e).transform.match(/matrix\(([^)]+)\)/); return m ? [+m[1].split(',')[4], +m[1].split(',')[5]] : [0, 0]; };
  const q = s => document.querySelector(s);
  const [track] = t(q('.st-track'));
  const [figX, figY] = t(q('.st-figure'));
  const fm = getComputedStyle(q('.st-flip')).transform.match(/matrix\(([^)]+)\)/);
  const flip = fm ? +fm[1].split(',')[0] : 1;
  const fig = q('.st-figure').getBoundingClientRect();
  const st = q('.st-stage').getBoundingClientRect();
  return { track, figX, figY, flip, ladyLeft: fig.x, ladyH: fig.height, vw: window.innerWidth, vh: window.innerHeight, phase: q('.st').dataset.phase, stageX: st.x, stageW: st.width, stageH: st.height, scale: st.width / 1600 };
});
const trackX = () => evaluate(() => {
  const m = getComputedStyle(document.querySelector('.st-track')).transform.match(/matrix\(([^)]+)\)/);
  return m ? +m[1].split(',')[4] : 0;
});
const frameAttr = () => evaluate(() => document.querySelector('.st-figure')?.dataset.frame ?? '');
const key = (type, k) => send('Runtime.evaluate', {
  expression: `window.dispatchEvent(new KeyboardEvent('${type}', { key: '${k}' }))`,
  returnByValue: true,
});
// 页内 100ms 采样器：performance.now 时戳＋折线坐标，避免 CDP 往返抖动污染速度测量
const startSampler = () => evaluate(() => {
  window.__samples = [];
  clearInterval(window.__sampler);
  window.__sampler = setInterval(() => {
    const t = e => { const m = getComputedStyle(e).transform.match(/matrix\(([^)]+)\)/); return m ? [+m[1].split(',')[4], +m[1].split(',')[5]] : [0, 0]; };
    const [x, y] = t(document.querySelector('.st-figure'));
    window.__samples.push({ t: performance.now(), x, y });
  }, 100);
  return true;
});
const readSamples = () => evaluate(() => { clearInterval(window.__sampler); return window.__samples; });
// 弧长还原：与组件折线互逆（冻结路点 x=16 / x=240，与组件 arcFromX 同口径）
const arc = (x, y) => {
  if (y <= 0.01) return x <= SEG1 ? x : x + (SEG2 - SEG2_X);
  if (y >= 107.99) return SEG1 + SEG2 + (x - KNEE2_X);
  return SEG1 + (y / 108) * SEG2;
};
const speedStats = samples => {
  // 掐头去尾：按键生效前/松手后的静止帧不参与统计
  let a = 0, b = samples.length - 1;
  while (a < b && Math.abs(samples[a + 1].x - samples[a].x) < 0.1 && Math.abs(samples[a + 1].y - samples[a].y) < 0.1) a++;
  while (b > a && Math.abs(samples[b].x - samples[b - 1].x) < 0.1 && Math.abs(samples[b].y - samples[b - 1].y) < 0.1) b--;
  // 匀速 ⇔ 弧长(t) 是直线：最小二乘回归，斜率＝速度、最大残差＝不均匀度。
  // 逐间隔差分会被 setInterval 与 rAF 的帧时序混叠污染（单帧错位≈17px/s 假漂移），回归残差免疫此噪声。
  const pts = samples.slice(a, b + 1).map(s => ({ t: s.t / 1000, s: arc(s.x, s.y) }));
  const n = pts.length;
  const mt = pts.reduce((s, p) => s + p.t, 0) / n;
  const ms = pts.reduce((s, p) => s + p.s, 0) / n;
  let cov = 0, varT = 0;
  for (const p of pts) { cov += (p.t - mt) * (p.s - ms); varT += (p.t - mt) ** 2; }
  const slope = cov / varT;
  const intercept = ms - slope * mt;
  const drift = Math.max(...pts.map(p => Math.abs(p.s - (slope * p.t + intercept))));
  return { mean: slope, drift };
};

let pass = 0;
let fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) { pass++; console.log(`  PASS ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? ' · ' + detail : ''}`); }
};

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Log.enable');
await send('Page.navigate', { url: NAV_URL });
await waitFor(() => document.readyState === 'complete');

// —— 阶段一：开场帘幕仍在，点击后应进入 story 而非直接 selector ——
check('landing 挂载', await waitFor(() => !!document.querySelector('.lp')));
await evaluate(() => document.querySelector('.lp').click());
// 文字过场（.sl）夹在开场与剧情之间：回车翻屏直到交棒 story（断言不动，仅补引导）
for (let i = 0; i < 60; i++) {
  if (await evaluate(() => !!document.querySelector('.st-stage'))) break;
  await evaluate(() => { if (document.querySelector('.sl')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' })); return true; });
  await sleep(300);
}
check('点击开场进入 story（.st-stage 挂载）', await waitFor(() => !!document.querySelector('.st-stage')));
check('selector 未提前挂载', await evaluate(() => !document.querySelector('.ps')));
check('bg/wall/仕女 解码＋布局就绪（naturalWidth>0 且 rect 宽>0）', await waitFor(() => {
  const b = document.querySelector('.st-bg');
  const w = document.querySelector('.st-wall');
  const l = document.querySelector('.st-lady');
  return !!b && !!w && !!l && b.naturalWidth > 0 && w.naturalWidth > 0 && l.naturalWidth > 0
    && b.getBoundingClientRect().width > 1000 && w.getBoundingClientRect().width > 500 && l.getBoundingClientRect().width > 40;
}, 20000));

const s0 = await evaluate(() => {
  const cs = e => getComputedStyle(e);
  const q = s => document.querySelector(s);
  const fig = q('.st-figure').getBoundingClientRect();
  const scroll = q('.st-scroll');
  const scs = cs(scroll);
  const stageBox = q('.st-stage').getBoundingClientRect();
  const sc = stageBox.width / 1600;
  const hintText = q('.st-hint-text');
  const hcs = cs(q('.st-hint'));
  const tcs = cs(hintText);
  return {
    hintSpans: [...hintText.querySelectorAll('span')].map(s => s.textContent),
    hintAnchorLeft: hcs.left,
    hintAnchorTop: hcs.top,
    hintBg: tcs.backgroundColor,
    hintBorder: tcs.borderTopWidth,
    hintSize: tcs.fontSize,
    hintSpacing: tcs.letterSpacing,
    hintShadow: tcs.textShadow,
    hintLineGone: !q('.st-hint-line'),
    steps: [...document.querySelectorAll('.st-step')].map(b => {
      const r = b.getBoundingClientRect();
      const icon = b.querySelector('svg.st-step-icon');
      const ir = icon ? icon.getBoundingClientRect() : null;
      const face = b.querySelector('.st-step-face');
      const edge = b.querySelector('.st-step-edge');
      return {
        label: b.getAttribute('aria-label'),
        icon: !!icon,
        cx: (r.x + r.width / 2 - stageBox.x) / sc,
        cy: (r.y + r.height / 2 - stageBox.y) / sc,
        w: r.width, h: r.height,
        iconW: ir ? ir.width : 0, iconH: ir ? ir.height : 0,
        bg: cs(b).backgroundColor,
        border: cs(b).borderTopWidth,
        faceFill: face ? cs(face).fill : '',
        faceStroke: face ? cs(face).stroke : '',
        faceStrokeW: face ? cs(face).strokeWidth : '',
        edgeStroke: edge ? cs(edge).stroke : '',
        edgeStrokeW: edge ? cs(edge).strokeWidth : '',
      };
    }),
    narrAnchor: (() => { const n = q('.st-narr'); return n ? { left: cs(n).left, bottom: cs(n).bottom } : null; })(),
    mission: (() => {
      const m = q('.st-mission');
      if (!m) return null;
      const inner = q('.st-mission-inner');
      const ics = cs(inner);
      const seal = q('.st-mission-seal');
      const sealCs = cs(seal);
      const line = q('.st-mission-line');
      const sub = q('.st-mission-sub');
      const turb = q('.st-mission-grain feTurbulence');
      return {
        text: line?.textContent ?? '',
        subText: sub?.textContent ?? '',
        seal: seal?.textContent ?? '',
        sealW: sealCs.width, sealH: sealCs.height, sealFont: sealCs.fontSize,
        lineSize: cs(line).fontSize, lineSpacing: cs(line).letterSpacing, lineColor: cs(line).color,
        subSize: cs(sub).fontSize, subSpacing: cs(sub).letterSpacing, subColor: cs(sub).color, subGap: cs(sub).marginTop,
        paperBg: ics.backgroundColor,
        paperBorder: ics.borderTopColor,
        paperBorderW: ics.borderTopWidth,
        radius: ics.borderTopLeftRadius,
        grainOpacity: cs(q('.st-mission-grain')).opacity,
        grainFreq: turb ? turb.getAttribute('baseFrequency') : '',
        corners: [...document.querySelectorAll('.st-mission-corner')].map(c => {
          const [ph, pv] = c.querySelectorAll('path');
          const dh = ph.getAttribute('d');
          const dv = pv.getAttribute('d');
          const pcs = cs(ph);
          return {
            h: +(dh.match(/H([\d.]+)/)?.[1] ?? 0),
            v: +(dv.match(/V([\d.]+)/)?.[1] ?? 0),
            hooks: /v-?5$/.test(dh) && /h-?5$/.test(dv),
            stroke: pcs.stroke, strokeW: pcs.strokeWidth, strokeOp: pcs.strokeOpacity,
          };
        }),
        anchorLeft: cs(m).left,
        anchorTop: cs(m).top,
        pe: cs(m).pointerEvents,
      };
    })(),
    gold: (() => {
      const g = q('.st-gold');
      if (!g) return null;
      const svg = q('.st-gold-icon');
      const r = svg.getBoundingClientRect();
      const arc = q('.st-gold-arc');
      const ring = q('.st-gold-ring');
      const acs = cs(arc);
      return {
        anchorRight: cs(g).right, anchorTop: cs(g).top, pe: cs(g).pointerEvents,
        viewBox: svg.getAttribute('viewBox'),
        h: r.height, w: r.width,
        arcTag: arc.tagName, ringTag: ring.tagName,
        arcFill: acs.fill, arcStroke: acs.stroke, arcStrokeW: acs.strokeWidth,
        arcCurved: /[CQ]/.test(arc.getAttribute('d')),
        ringRule: ring.getAttribute('fill-rule'),
        ringFill: cs(ring).fill,
        glow: cs(svg).filter,
      };
    })(),
    audio: (() => {
      const b = q('.wg-audio-toggle');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      const icon = q('.wg-audio-icon');
      const ir = icon.getBoundingClientRect();
      const body = q('.wg-audio-body');
      const wave = q('.wg-audio-wave');
      const bcs = cs(b);
      return {
        w: r.width, h: r.height,
        bg: bcs.backgroundColor, border: bcs.borderTopWidth, radius: bcs.borderTopLeftRadius,
        opacity: +bcs.opacity,
        iconW: ir.width, iconH: ir.height,
        bodyFill: cs(body).fill, bodyStroke: cs(body).stroke, bodyStrokeW: cs(body).strokeWidth,
        waveStroke: cs(wave).stroke, waveStrokeW: cs(wave).strokeWidth,
      };
    })(),
    scrollFilter: scs.filter,
    paper: cs(q('.st')).backgroundColor,
    ink: tcs.color,
    font: tcs.fontFamily,
    bgBox: q('.st-bg').getBoundingClientRect().toJSON(),
    wallBox: q('.st-wall').getBoundingClientRect().toJSON(),
    z: [cs(q('.st-track')).zIndex, cs(q('.st-wall-track')).zIndex, cs(q('.st-figure-track')).zIndex],
    iso: (() => {
      const wr = q('.st-figure-track').parentElement;
      const c = cs(wr);
      return {
        isolation: c.isolation,
        z: c.zIndex,
        figBeforeWall: !!(q('.st-figure-track').compareDocumentPosition(q('.st-wall-track')) & 4),
      };
    })(),
    tripleTrack: !!q('.st-track') && q('.st-track').contains(q('.st-bg-layer'))
      && q('.st-wall-track').contains(q('.st-wall')) && q('.st-wall-track').contains(scroll)
      && q('.st-figure-track').contains(q('.st-figure')) && q('.st-stage').contains(q('.st-figure-track'))
      && !q('.st-track').contains(q('.st-figure')),
    stage: stageBox.toJSON(),
    scrollInWall: q('.st-wall-track').contains(scroll),
    scrollOp: +scs.opacity,
    scrollLeft: scs.left,
    scrollBottom: scs.bottom,
    ladySrc: q('.st-lady').getAttribute('src'),
    fig: { x: fig.x, y: fig.y, w: fig.width, h: fig.height },
    vw: window.innerWidth,
    vh: window.innerHeight,
  };
});
check('提示两行文案逐字（手动断行、不许自动换行）', s0.hintSpans.join('|') === '按 ← 或 → 行动，|长按画面可使人物前行。', s0.hintSpans.join('|'));
check('① 提示锚点 left 58% / top 50%（928/450）', Math.abs(parseFloat(s0.hintAnchorLeft) - 928) < 1 && Math.abs(parseFloat(s0.hintAnchorTop) - 450) < 1, `${s0.hintAnchorLeft}/${s0.hintAnchorTop}`);
check('① 提示去框（computed background transparent / border 0）', s0.hintBg === 'rgba(0, 0, 0, 0)' && s0.hintBorder === '0px', `${s0.hintBg}/${s0.hintBorder}`);
check('提示 22px/字距 1.5px/纸背光 text-shadow', s0.hintSize === '22px' && s0.hintSpacing === '1.5px' && s0.hintShadow !== 'none', `${s0.hintSize}/${s0.hintSpacing}`);
check('旧装饰细线 .st-hint-line 已删除', s0.hintLineGone);
check('② 方向键左右各一（块面箭头 SVG）、左右 3%＋bottom 10%、中心 (48,810)/(1552,810)', s0.steps.length === 2 && s0.steps[0].label === '向左退步' && s0.steps[1].label === '向右前行' && s0.steps.every(b => b.icon && Math.abs(b.cy - 810) < 3) && Math.abs(s0.steps[0].cx - 48) < 3 && Math.abs(s0.steps[1].cx - 1552) < 3, JSON.stringify(s0.steps.map(b => [+b.cx.toFixed(0), +b.cy.toFixed(0)])));
check('② 方向键透明底无边框、实心朱砂 #B33A2F、面描边金 #C5A059 1.5px', s0.steps.every(b => b.bg === 'rgba(0, 0, 0, 0)' && b.border === '0px' && b.faceFill === 'rgb(179, 58, 47)' && b.faceStroke === 'rgb(197, 160, 89)' && b.faceStrokeW === '1.5px'), JSON.stringify(s0.steps.map(b => [b.faceFill, b.faceStroke, b.faceStrokeW])));
check('② 方向键纸色外圈 #F4F1EA（底路径 3.5px＝金 1.5＋两侧各 1px 纸边）', s0.steps.every(b => b.edgeStroke === 'rgb(244, 241, 234)' && b.edgeStrokeW === '3.5px'), JSON.stringify(s0.steps.map(b => [b.edgeStroke, b.edgeStrokeW])));
check('② 方向键块面箭头 64px、热区 68×68（手机点得到）', s0.steps.every(b => Math.abs(b.w - 68) < 0.5 && Math.abs(b.h - 68) < 0.5 && Math.abs(b.iconW - 64) < 0.5 && Math.abs(b.iconH - 64) < 0.5), JSON.stringify(s0.steps.map(b => [b.w, b.h, b.iconW])));
check('③ 旁白锚点 left 50% / bottom 10%（800/90）', s0.narrAnchor && Math.abs(parseFloat(s0.narrAnchor.left) - 800) < 1 && Math.abs(parseFloat(s0.narrAnchor.bottom) - 90) < 1, JSON.stringify(s0.narrAnchor));
check('② 方向键中心 y 与旁白中心 y 差 ≤2px（同在 y=810 水平线）', s0.narrAnchor && s0.steps.every(b => Math.abs(b.cy - (900 - parseFloat(s0.narrAnchor.bottom))) <= 2), JSON.stringify(s0.steps.map(b => +b.cy.toFixed(1))));
check('⑪ 任务签首拍主副行逐字（left 4%/top 4% 锚点＝64/36、朱印「卷」、pointer-events none）',
  s0.mission && s0.mission.text === MISSION_TEXT[0] && s0.mission.subText === MISSION_SUB[0] && s0.mission.seal === '卷'
  && Math.abs(parseFloat(s0.mission.anchorLeft) - 64) < 1 && Math.abs(parseFloat(s0.mission.anchorTop) - 36) < 1
  && s0.mission.pe === 'none', JSON.stringify({ text: s0.mission?.text, sub: s0.mission?.subText }));
check('⑪ 任务签宣纸片：纸底 #E8D8B8 α0.97＋1px rgba(120,100,70,.35) 暗纸边、无圆角',
  s0.mission && s0.mission.paperBg === 'rgba(232, 216, 184, 0.97)' && s0.mission.paperBorder === 'rgba(120, 100, 70, 0.35)'
  && s0.mission.paperBorderW === '1px' && s0.mission.radius === '0px',
  `${s0.mission?.paperBg}/${s0.mission?.paperBorder}/${s0.mission?.radius}`);
check('⑪ 任务签纤维噪点：feTurbulence baseFrequency 0.9、整层 opacity 0.05',
  s0.mission && s0.mission.grainFreq === '0.9' && s0.mission.grainOpacity === '0.05',
  `${s0.mission?.grainFreq}/${s0.mission?.grainOpacity}`);
check('⑪ 任务签四角角花：4 枚、横 24–34/竖 18–26 四角各异、2px #3A3227 α0.6、末端 5px 回勾',
  s0.mission && s0.mission.corners.length === 4
  && s0.mission.corners.every(c => c.h >= 24 && c.h <= 34 && c.v >= 18 && c.v <= 26 && c.hooks
    && c.stroke === 'rgb(58, 50, 39)' && c.strokeW === '2px' && c.strokeOp === '0.6')
  && new Set(s0.mission.corners.map(c => `${c.h}x${c.v}`)).size === 4,
  JSON.stringify(s0.mission?.corners.map(c => `${c.h}x${c.v}`)));
check('⑪ 任务签朱印 20×20/13px、主行 21px/1.5px #33302B、副行 14px/1px #2F2A22（主行下 4px）',
  s0.mission && s0.mission.sealW === '20px' && s0.mission.sealH === '20px' && s0.mission.sealFont === '13px'
  && s0.mission.lineSize === '21px' && s0.mission.lineSpacing === '1.5px' && s0.mission.lineColor === 'rgb(51, 48, 43)'
  && s0.mission.subSize === '14px' && s0.mission.subSpacing === '1px' && s0.mission.subColor === 'rgb(47, 42, 34)'
  && s0.mission.subGap === '4px',
  `${s0.mission?.sealW}/${s0.mission?.lineSize}/${s0.mission?.subSize}/${s0.mission?.subGap}`);
check('⑫ 星芒指示件首帧已挂载（卷轴还在画外 ladyX<=SCROLL_ENTER_X）、right 9%/top 50%、pointer-events none',
  s0.gold && Math.abs(parseFloat(s0.gold.anchorRight) - 144) < 1 && Math.abs(parseFloat(s0.gold.anchorTop) - 450) < 1
  && s0.gold.pe === 'none', `${s0.gold?.anchorRight}/${s0.gold?.anchorTop}`);
check('⑫ 星芒＝SVG path（119×136 画布、显示高 72px 宽约 63px、折角带弧度、菱形环 evenodd 镂空）',
  s0.gold && s0.gold.arcTag === 'path' && s0.gold.ringTag === 'path' && s0.gold.viewBox === '0 0 119 136'
  && Math.abs(s0.gold.h - 72) < 1 && Math.abs(s0.gold.w - 63) < 1.5
  && s0.gold.arcCurved && s0.gold.ringRule === 'evenodd',
  `${s0.gold?.viewBox} h=${s0.gold?.h.toFixed(1)} w=${s0.gold?.w.toFixed(1)}`);
check('⑫ 星芒填充亮金 #F0D49A＋#8C7A46 1px 描边＋柔光 drop-shadow',
  s0.gold && s0.gold.arcFill === 'rgb(240, 212, 154)' && s0.gold.arcStroke === 'rgb(140, 122, 70)'
  && s0.gold.arcStrokeW === '1px' && s0.gold.ringFill === 'rgb(240, 212, 154)' && s0.gold.glow.includes('drop-shadow'),
  `${s0.gold?.arcFill}/${s0.gold?.arcStroke}`);
check('⑬ 喇叭热区 44×44、无背景/无边框/无圆角',
  s0.audio && Math.abs(s0.audio.w - 44) < 0.5 && Math.abs(s0.audio.h - 44) < 0.5
  && s0.audio.bg === 'rgba(0, 0, 0, 0)' && s0.audio.border === '0px' && s0.audio.radius === '0px',
  `${s0.audio?.w}×${s0.audio?.h} bg=${s0.audio?.bg}`);
check('⑬ 喇叭图标 34px、体实心 #F0D49A＋#8C7A46 1px 描边、声波 #8C7A46 1.6px',
  s0.audio && Math.abs(s0.audio.iconW - 34) < 0.5 && Math.abs(s0.audio.iconH - 34) < 0.5
  && s0.audio.bodyFill === 'rgb(240, 212, 154)' && s0.audio.bodyStroke === 'rgb(140, 122, 70)' && s0.audio.bodyStrokeW === '1px'
  && s0.audio.waveStroke === 'rgb(140, 122, 70)' && s0.audio.waveStrokeW === '1.6px',
  `${s0.audio?.iconW}/${s0.audio?.bodyFill}/${s0.audio?.waveStrokeW}`);
check('⑫ .st-scroll 轮廓光 filter 含 drop-shadow', s0.scrollFilter.includes('drop-shadow'), s0.scrollFilter);
check('宣纸底 #F4F1EA', s0.paper === 'rgb(244, 241, 234)', s0.paper);
check('提示深褐字 #33302B', s0.ink === 'rgb(51, 48, 43)', s0.ink);
check('宋体/衬线', /SimSun|Songti|serif/i.test(s0.font), s0.font);
check('三轨同值构造（bg轨①／wall+卷轴轨②／仕女补偿轨③）', s0.tripleTrack);
check('层级冻结：bg 轨 z1 ＜ isolation 包裹层 z2；包裹内人物轨 z10 → 墙轨 z50（墙压人物、卷轴随墙轨可见）',
  s0.z.join(',') === '1,50,10' && s0.iso.isolation === 'isolate' && s0.iso.z === '2' && s0.iso.figBeforeWall,
  `z=${s0.z.join(',')} iso=${s0.iso.isolation}/${s0.iso.z} figBeforeWall=${s0.iso.figBeforeWall}`);
check('wall 对齐 bg（同原点同高、宽比 2512/5010）',
  s0.bgBox.width > 1000 && s0.wallBox.width > 500
  && Math.abs(s0.bgBox.x - s0.wallBox.x) < 0.5 && Math.abs(s0.bgBox.height - s0.wallBox.height) < 0.5
  && Math.abs(s0.wallBox.width - s0.bgBox.width * WALL_RATIO) < 1,
  `bg=${s0.bgBox.width.toFixed(0)} wall=${s0.wallBox.width.toFixed(0)}`);
const sc0 = s0.stage.width / 1600;
check('16:9 舞台居中零变形（任意视口）',
  Math.abs(s0.stage.width / s0.stage.height - 16 / 9) < 0.01
  && Math.abs(s0.stage.x - (s0.vw - s0.stage.width) / 2) < 2
  && Math.abs(s0.stage.y - (s0.vh - s0.stage.height) / 2) < 2,
  `stage=${s0.stage.width.toFixed(0)}×${s0.stage.height.toFixed(0)} @${s0.vw}×${s0.vh}`);
check('摄像机初始 x=0（bg 最左回廊边缘入画）', Math.abs(await trackX()) < 0.5, (await trackX()).toFixed(1));
check('仕女初始 left=舞台28%（高台）', Math.abs(s0.fig.x - s0.stage.x - FIG_LEFT_PX * sc0) < 3, (s0.fig.x - s0.stage.x).toFixed(1));
check('仕女初始 bottom=舞台31%（高台）', Math.abs(s0.stage.y + s0.stage.height - s0.fig.y - s0.fig.h - FIG_BOTTOM_PX * sc0) < 3, (s0.stage.y + s0.stage.height - s0.fig.y - s0.fig.h).toFixed(1));
check('仕女 height=舞台28% 且立绘比例不变形', Math.abs(s0.fig.h - 252 * sc0) < 3 && Math.abs(s0.fig.w / s0.fig.h - 432 / 577) < 0.02, `${s0.fig.h.toFixed(1)} ratio=${(s0.fig.w / s0.fig.h).toFixed(3)}`);
check('初始站立图 lady.png', s0.ladySrc === '/assets/walk/lady-walk-0.webp', s0.ladySrc);
check('卷轴死绑墙轨②（z35 压墙可见）', s0.scrollInWall);
check('卷轴初始 opacity=1（段③背景左退时滑入画面）', s0.scrollOp === 1, String(s0.scrollOp));
check(`卷轴坐标=终点锁世界 ${SCROLL_WORLD} / bottom 157.5`, Math.abs(parseFloat(s0.scrollLeft) - SCROLL_WORLD) < 2 && Math.abs(parseFloat(s0.scrollBottom) - SCROLL_BOTTOM_PX) < 2, `${s0.scrollLeft} / ${s0.scrollBottom}`);
check('bg 画宽 > 视口（横版长图）', s0.bgBox.width > s0.vw, `${s0.bgBox.width.toFixed(0)} > ${s0.vw}`);
await sleep(900);
await shot('story-1-walk-start');

// —— ⑬ 喇叭交互：点击静音（0.55 透明＋斜杠）→ 截图 story-14 → 再点恢复（.click() 不触发 pointerdown，不会误走）——
await evaluate(() => { document.querySelector('.wg-audio-toggle').click(); return true; });
await sleep(450);
const audioMutedState = await evaluate(() => {
  const b = document.querySelector('.wg-audio-toggle');
  const cs = e => getComputedStyle(e);
  return {
    cls: b.classList.contains('is-muted'),
    pressed: b.getAttribute('aria-pressed'),
    opacity: +cs(b).opacity,
    slash: +cs(document.querySelector('.wg-audio-slash')).opacity,
    wave: +cs(document.querySelector('.wg-audio-wave')).opacity,
  };
});
check('⑬ 点击静音：is-muted、opacity 0.55、斜杠现/声波隐、aria-pressed 同步',
  audioMutedState.cls && audioMutedState.pressed === 'true' && Math.abs(audioMutedState.opacity - 0.55) < 0.02
  && audioMutedState.slash > 0.9 && audioMutedState.wave < 0.1, JSON.stringify(audioMutedState));
await shot('story-14-audio');
await evaluate(() => { document.querySelector('.wg-audio-toggle').click(); return true; });
await sleep(450);
const audioBack = await evaluate(() => {
  const b = document.querySelector('.wg-audio-toggle');
  return { cls: b.classList.contains('is-muted'), opacity: +getComputedStyle(b).opacity, slash: +getComputedStyle(document.querySelector('.wg-audio-slash')).opacity };
});
check('⑬ 再点恢复：非静音、opacity 1、斜杠隐', !audioBack.cls && audioBack.opacity > 0.98 && audioBack.slash < 0.1, JSON.stringify(audioBack));

// —— 阶段二：鼠标长按路径：按住行走、松开即停、mouseleave 防卡死（死区 350px≈2.5s，长按需越过死区才见轨道动）——
await startSampler(); // 首段长按覆盖 平走+下台阶+入平地，供折线形状断言
await evaluate(() => document.querySelector('.st-stage').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
await sleep(1000);
const dz = await geo();
check('死区内背景不动、人在屏幕上真走', dz.figX > 50 && Math.abs(dz.track + Math.max(0, dz.figX - CAM_DEAD)) < 0.6 && (dz.figX >= CAM_DEAD || Math.abs(dz.track) < 0.5), `track=${dz.track.toFixed(1)} figX=${dz.figX.toFixed(1)}`);
await sleep(2000);
const m1 = await geo();
const mSamples = await readSamples();
check('鼠标长按越死区后轨道左移', m1.track < -20, m1.track.toFixed(1));
check('折线含下台阶段（0<y<108）', mSamples.some(s => s.y > 1 && s.y < 107));
await evaluate(() => window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })));
await sleep(300);
const m2 = await trackX();
await sleep(300);
const m2b = await trackX();
check('松开鼠标即停', Math.abs(m2b - m2) < 0.5, `${m2.toFixed(1)} → ${m2b.toFixed(1)}`);
await evaluate(() => document.querySelector('.st-stage').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
await sleep(300);
await evaluate(() => document.querySelector('.st-stage').dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })));
await sleep(300);
const m3 = await trackX();
await sleep(300);
const m4 = await trackX();
check('鼠标移出窗口即停（防卡死）', Math.abs(m4 - m3) < 0.5, `${m3.toFixed(1)} → ${m4.toFixed(1)}`);

// —— 阶段三：右方向键：弧长绝对匀速、折线三段、1:1 摄像机、跑步机停驻、微动 ——
await startSampler();
await key('keydown', 'ArrowRight');
await sleep(3200); // 覆盖平走＋下台阶＋平地三段
const rSamples = await readSamples();
const rStats = speedStats(rSamples);
check('右行弧长绝对匀速（斜率≈TOTAL/9，线性残差<4px）', Math.abs(rStats.mean - SPEED) < 4 && rStats.drift < 4, `speed=${rStats.mean.toFixed(1)} 残差=${rStats.drift.toFixed(2)}px 理论=${SPEED.toFixed(1)}`);
check('阶段三已入平地（采样 y 恒 +108）', rSamples.filter(s => s.x > KNEE2_X + 10).every(s => Math.abs(s.y - 108) < 0.6) && rSamples.some(s => s.x > KNEE2_X + 10));
const k1 = await geo();
check('摄像机死区跟随（track=-max(0,figX-350)）', Math.abs(k1.track + Math.max(0, k1.figX - CAM_DEAD)) < 0.6, `${k1.track.toFixed(1)} = -max(0,${k1.figX.toFixed(1)}-350)`);
check('仕女屏幕横坐标=舞台左+(448+min(figX,350))×scale（死区后锁画面正中）', Math.abs(k1.ladyLeft - (k1.stageX + (FIG_LEFT_PX + Math.min(k1.figX, CAM_DEAD)) * k1.scale)) < 3, k1.ladyLeft.toFixed(1));
check('仕女全程不出屏（屏幕右缘<舞台右缘）', await evaluate(() => {
  const f = document.querySelector('.st-figure').getBoundingClientRect();
  const s = document.querySelector('.st-stage').getBoundingClientRect();
  return f.right <= s.right + 1;
}));
const fa = await frameAttr(); await sleep(320); const fb = await frameAttr(); await sleep(320); const fc = await frameAttr();
check('行走帧在切换（data-frame）', new Set([fa, fb, fc]).size >= 2, `${fa}/${fb}/${fc}`);
await key('keyup', 'ArrowRight');
await sleep(300);
const kA = await trackX();
await sleep(300);
const kB = await trackX();
check('松开按键即停（tween 中断无回弹）', Math.abs(kB - kA) < 0.5, `${kA.toFixed(1)} → ${kB.toFixed(1)}`);
await sleep(300);
const fd = await frameAttr(); await sleep(320); const fe = await frameAttr();
check('松手停帧且不归零', fd === fe, `${fd}/${fe}`);
await shot('story-2-walking');

// —— 阶段三b：行走中 resize：不脱节、不出屏 ——
await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
await key('keydown', 'ArrowRight');
await sleep(700);
const rz = await geo();
check('resize 后 16:9 不变形且死区绑定不破', Math.abs(rz.stageW / rz.stageH - 16 / 9) < 0.01 && Math.abs(rz.track + Math.max(0, rz.figX - CAM_DEAD)) < 0.6 && Math.abs(rz.ladyLeft - (rz.stageX + (FIG_LEFT_PX + Math.min(rz.figX, CAM_DEAD)) * rz.scale)) < 3, `stage=${rz.stageW.toFixed(0)}×${rz.stageH.toFixed(0)} left=${rz.ladyLeft.toFixed(1)}`);
await key('keyup', 'ArrowRight');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await sleep(400);

// —— 阶段四：左行转身、同速反向、退回高台钳制 ——
const beforeLeft = await trackX();
await startSampler();
await key('keydown', 'ArrowLeft');
await sleep(1500);
const lSamples = await readSamples();
const lStats = speedStats(lSamples.map(s => ({ ...s })));
const l1 = await geo();
check('左行立绘水平翻转 scaleX=-1', Math.abs(l1.flip + 1) < 0.05, l1.flip.toFixed(2));
check('左行轨道右移（反向跟随）', l1.track > beforeLeft + 80, `${beforeLeft.toFixed(1)} → ${l1.track.toFixed(1)}`);
check('左行同速（≈右行恒速）', Math.abs(Math.abs(lStats.mean) - SPEED) < 4, `left=${Math.abs(lStats.mean).toFixed(1)}`);
await shot('story-3-left-turn');
check('左行退回初始高台（s 钳制 0；死区下须等 figX 归零而非 track）', await waitFor(() => {
  const m = getComputedStyle(document.querySelector('.st-figure')).transform.match(/matrix\(([^)]+)\)/);
  return (m ? +m[1].split(',')[4] : 0) < 0.5;
}, 25000));
await key('keyup', 'ArrowLeft');
await sleep(400);
const back = await geo();
check('回到高台仕女 left=舞台28%', Math.abs(back.ladyLeft - (back.stageX + FIG_LEFT_PX * back.scale)) < 3, back.ladyLeft.toFixed(1));
check('回到高台折线 y 归零', Math.abs(back.figY) < 0.5, back.figY.toFixed(1));
await key('keydown', 'ArrowLeft');
await sleep(800);
const clamp = await trackX();
await key('keyup', 'ArrowLeft');
check('高台处继续左行不再移动', Math.abs(clamp) < 0.5, clamp.toFixed(1));
await key('keydown', 'ArrowRight');
await sleep(600);
const turn = await geo();
check('再右行朝向回正 scaleX=1', turn.flip > 0.9, turn.flip.toFixed(2));
await key('keyup', 'ArrowRight');
await sleep(300);

// —— 阶段五：走到路点3终点 → picking 状态机启动、控制权锁定 ——
await key('keydown', 'ArrowRight');
check('行至终点进入 picking', await waitFor(() => document.querySelector('.st')?.dataset.phase === 'picking', 15000));
await key('keyup', 'ArrowRight');
const pick = await evaluate(() => {
  const q = s => document.querySelector(s);
  const cs = e => getComputedStyle(e);
  const fig = q('.st-figure').getBoundingClientRect();
  const lady = q('.st-lady').getBoundingClientRect();
  const scroll = q('.st-scroll').getBoundingClientRect();
  return {
    src: q('.st-lady').getAttribute('src'),
    figBottom: cs(q('.st-figure')).bottom,
    zFig: +cs(q('.st-figure-track')).zIndex,
    zWall: +cs(q('.st-wall')).zIndex,
    zWallTrack: +cs(q('.st-wall-track')).zIndex,
    zScroll: +cs(q('.st-scroll')).zIndex,
    figRight: fig.right,
    stageRight: q('.st-stage').getBoundingClientRect().right,
    scrollLeft: scroll.x,
    ladyRight: lady.x + lady.width,
    ladyLeft: lady.x,
    track: (() => { const m = cs(q('.st-track')).transform.match(/matrix\(([^)]+)\)/); return m ? +m[1].split(',')[4] : 0; })(),
  };
});
check('picking 换弯腰图 lady-pick.png', pick.src === '/assets/lady-pick.png', pick.src);
check('层级冻结 picking：墙轨 z50 压人物轨 z10（isolation 包裹层排层，卷轴随墙轨全程可见）',
  pick.zFig === 10 && pick.zWallTrack === 50 && pick.zFig < pick.zWallTrack,
  `figTrack z${pick.zFig} < wallTrack z${pick.zWallTrack}`);
check('墙轨内卷轴 z35 压墙 z30（不被红墙盖住）', pick.zScroll === 35 && pick.zWall === 30, `scroll z${pick.zScroll} > wall z${pick.zWall}`);
check('换图 bottom 基准不变（舞台本地31%=279px）', Math.abs(parseFloat(pick.figBottom) - FIG_BOTTOM_PX) < 0.5, pick.figBottom);
check(`轨道停于死区终点 ${CAM_END}px（${X_END}−${CAM_DEAD}）`, Math.abs(pick.track - CAM_END) < 1, pick.track.toFixed(1));
check('终点仕女不出屏（右缘966<1600）', pick.figRight <= pick.stageRight + 1, `${pick.figRight.toFixed(0)} <= ${pick.stageRight.toFixed(0)}`);
await sleep(600);
const pickOp = await evaluate(() => +getComputedStyle(document.querySelector('.st-scroll')).opacity);
check('picking 卷轴保持显示 opacity=1（不消失）', pickOp > 0.9, pickOp.toFixed(2));
const pickGeo = await evaluate(() => {
  const lady = document.querySelector('.st-lady').getBoundingClientRect();
  const scroll = document.querySelector('.st-scroll').getBoundingClientRect();
  const stage = document.querySelector('.st-stage').getBoundingClientRect();
  return { scrollLeft: scroll.x, scrollRight: scroll.right, stageRight: stage.right, ladyRight: lady.x + lady.width, ladyLeft: lady.x };
});
check('卷轴停于仕女右手边（紧贴不远离）', pickGeo.scrollLeft > pickGeo.ladyLeft + 40 && pickGeo.scrollLeft < pickGeo.ladyRight + 60, `scroll=${pickGeo.scrollLeft.toFixed(0)} ladyRight=${pickGeo.ladyRight.toFixed(0)}`);
check('终点卷轴完整在屏（死区终点锁）', pickGeo.scrollRight <= pickGeo.stageRight + 1, `${pickGeo.scrollRight.toFixed(0)} <= ${pickGeo.stageRight.toFixed(0)}`);
const lockTrack = await trackX();
await key('keydown', 'ArrowRight');
await sleep(500);
const lockedX = await trackX();
await key('keyup', 'ArrowRight');
check('picking 锁定后按键不再位移', Math.abs(lockedX - lockTrack) < 0.5, lockedX.toFixed(1));
await shot('story-4-picking');

// —— 阶段六：1.5s → reading（卷轴被拾起隐藏）→ 1.5s → finished 遮罩 ——
check('1.5s 后进入 reading', await waitFor(() => document.querySelector('.st')?.dataset.phase === 'reading', 4000));
await sleep(600);
const read = await evaluate(() => {
  const q = s => document.querySelector(s);
  return {
    src: q('.st-lady').getAttribute('src'),
    scrollOp: +getComputedStyle(q('.st-scroll')).opacity,
    figBottom: getComputedStyle(q('.st-figure')).bottom,
  };
});
check('reading 换捧读图 lady-read.png', read.src === '/assets/lady-read.png', read.src);
check('reading 卷轴隐藏（被拾起）', read.scrollOp < 0.1, read.scrollOp.toFixed(2));
check('捧读 bottom 基准不变（零跳动）', Math.abs(parseFloat(read.figBottom) - FIG_BOTTOM_PX) < 0.5, read.figBottom);
await shot('story-5-reading');

check('再 1.5s 后进入 finished', await waitFor(() => document.querySelector('.st')?.dataset.phase === 'finished', 4000));
check('宣纸遮罩挂载', await waitFor(() => !!document.querySelector('.st-veil'), 4000));
const earlyVeil = await evaluate(() => +getComputedStyle(document.querySelector('.st-veil')).opacity);
check('遮罩 1.5s 淡入进行中（早帧 opacity<1）', earlyVeil < 1, earlyVeil.toFixed(2));
await sleep(1700);
const veilOp2 = await evaluate(() => +getComputedStyle(document.querySelector('.st-veil')).opacity);
check('遮罩淡入落定 opacity=1', Math.abs(veilOp2 - 1) < 0.01, veilOp2.toFixed(2));
check('提示已卸载（首次输入后 0.8s 退场，不再回来）', await evaluate(() => !document.querySelector('.st-hint') && !document.querySelector('.st-hint-text')));

// —— 阶段七：遮罩题辞/按钮铁律 → 交棒长卷 ——
const s3 = await evaluate(() => {
  const q = s => document.querySelector(s);
  const cs = e => getComputedStyle(e);
  return {
    title: q('.st-veil-title')?.textContent ?? '',
    btn: q('.st-veil-btn')?.textContent ?? '',
    veilBg: cs(q('.st-veil')).backgroundColor,
    radius: cs(q('.st-veil-btn')).borderRadius,
    shadow: cs(q('.st-veil-btn')).boxShadow,
    zVeil: cs(q('.st-veil')).zIndex,
  };
});
check('⑧ 题辞逐字「开卷有声」', s3.title === '开卷有声', s3.title);
check('⑧ 按钮逐字「一窥究竟」', s3.btn === '一窥究竟', s3.btn);
check('遮罩宣纸色', s3.veilBg === 'rgb(244, 241, 234)', s3.veilBg);
check('遮罩顶层 z50', s3.zVeil === '50', s3.zVeil);
check('圆角 ≤4px', parseFloat(s3.radius) <= 4, s3.radius);
check('无厚重阴影', s3.shadow === 'none', s3.shadow);
await shot('story-6-veil');

await evaluate(() => { document.querySelector('.st-veil-btn').click(); return true; });
check('点击展开交棒 selector（.ps 挂载）', await waitFor(() => !!document.querySelector('.ps')));
check('story 已退场', await waitFor(() => !document.querySelector('.st')));
await sleep(1800);
await shot('story-7-selector');

// —— 重入局 helper：reload → 点开场 → .sl 文字过场回车翻屏 → story 挂载 ＋ bg 解码就绪 ——
const enterStory = async (tag) => {
  await send('Page.reload');
  await waitFor(() => document.readyState === 'complete');
  await waitFor(() => !!document.querySelector('.lp'));
  await evaluate(() => document.querySelector('.lp').click());
  for (let i = 0; i < 60; i++) {
    if (await evaluate(() => !!document.querySelector('.st-stage'))) break;
    await evaluate(() => { if (document.querySelector('.sl')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' })); return true; });
    await sleep(300);
  }
  check(`${tag}：story 挂载`, await waitFor(() => !!document.querySelector('.st-stage')));
  check(`${tag}：bg/wall/仕女 解码＋布局就绪`, await waitFor(() => {
    const b = document.querySelector('.st-bg');
    const w = document.querySelector('.st-wall');
    const l = document.querySelector('.st-lady');
    return !!b && !!w && !!l && b.naturalWidth > 0 && w.naturalWidth > 0 && l.naturalWidth > 0
      && b.getBoundingClientRect().width > 1000 && w.getBoundingClientRect().width > 500 && l.getBoundingClientRect().width > 40;
  }, 20000));
};

// —— 阶段七b（Run A · 全新局）：首帧提示截图 → ④ 首键提示退场 → ⑤ 单程旁白序列 → ③ 单行/几何 → ⑦ reading 清空 ——
await enterStory('Run A 重入局');
await sleep(900);             // 等入场 FADE 0.7s 落定，截图不吃半透明
await shot('story-9-hint');   // 首帧：任务签（left 4%/top 4%）＋提示（left 58%）
// ⑫ 星芒指示件：挂载后延迟 1.5s、0.8s 淡入 → 等落定再截
check('⑫ 星芒指示件延迟淡入落定（opacity→1）', await waitFor(() => {
  const g = document.querySelector('.st-gold');
  return g && +getComputedStyle(g).opacity > 0.9;
}, 4000));
await shot('story-12-mission-star');   // 任务签宣纸片＋角花（左上）＋星芒指示件（右缘 right 9%/top 50%）
await shot('story-13-steps');          // 左下/右下块面箭头键（中心 (48,810)/(1552,810)、热区 68×68）
// ④ 首次按键后提示 0.8s easeInOut 淡出并卸载
await key('keydown', 'ArrowRight');
await sleep(250);
const hintMid = await evaluate(() => { const h = document.querySelector('.st-hint'); return h ? +getComputedStyle(h).opacity : -1; });
check('④ 首次按键后提示 opacity→0 进行中（早帧 <1）', hintMid >= 0 && hintMid < 1, hintMid.toFixed(2));
await key('keyup', 'ArrowRight');
check('④ 提示 0.8s 内淡出完毕并卸载', await waitFor(() => !document.querySelector('.st-hint'), 1200));
await sleep(400);
// ⑤ 按住右方向键走满全程，页内 100ms 采样旁白文本/行高/字号
await evaluate(() => {
  window.__narr = [];
  clearInterval(window.__narrSampler);
  window.__narrSampler = setInterval(() => {
    const el = document.querySelector('.st-narr-text');
    window.__narr.push({ text: el ? el.textContent : '', h: el ? el.offsetHeight : 0, size: el ? getComputedStyle(el).fontSize : '' });
  }, 100);
  return true;
});
await key('keydown', 'ArrowRight');
check('旁白「松风」上场（行走中段抓拍点）', await waitFor(() => (document.querySelector('.st-narr-text')?.textContent ?? '') === '风过松枝，满树针叶齐响，侧耳细听或许还有鸟啼。', 15000));
await sleep(500);             // 等旁白 0.4s 淡入落定再抓拍
await shot('story-10-narration');   // 旁白在底部居中（left 50%/bottom 10%）
check('⑪ 任务签越过 SCROLL_ENTER_X 换第二拍「二 · 前方有光」', await waitFor(() => (document.querySelector('.st-mission-line')?.textContent ?? '') === '二 · 前方有光', 15000));  // 文案字面量入页内闭包（MISSION_TEXT 是 Node 侧常量）
check('⑪ 第二拍副行逐字「前方亮着什么，走近些」', await waitFor(() => (document.querySelector('.st-mission-sub')?.textContent ?? '') === '前方亮着什么，走近些', 2000));
check('⑫ 星芒指示件越过 SCROLL_ENTER_X 后 0.8s 淡出卸载', await waitFor(() => !document.querySelector('.st-gold'), 1500));
await shot('story-15-mission-second');   // 任务签第二拍「二 · 前方有光／前方亮着什么，走近些」
check('Run A 单程行至 picking', await waitFor(() => document.querySelector('.st')?.dataset.phase === 'picking', 20000));
check('⑪ picking 后任务签 0.8s 淡出卸载', await waitFor(() => !document.querySelector('.st-mission'), 1500));
await key('keyup', 'ArrowRight');
check('Run A 行至 reading', await waitFor(() => document.querySelector('.st')?.dataset.phase === 'reading', 8000));
check('⑦ 进入 reading 旁白即清空（picking 期间「近卷」仍可读完）', await waitFor(() => !document.querySelector('.st-narr-text'), 2000));
check('Run A 行至 finished', await waitFor(() => document.querySelector('.st')?.dataset.phase === 'finished', 8000));
const narrSamples = await evaluate(() => { clearInterval(window.__narrSampler); return window.__narr; });
const narrSeq = [];
for (const s of narrSamples) if (s.text && narrSeq[narrSeq.length - 1] !== s.text) narrSeq.push(s.text);
check('⑤ 单程旁白序列＝下台阶→松风→落花→近卷（4 句逐字）',
  narrSeq.join('|') === [NARR_TEXT.stair, NARR_TEXT.pine, NARR_TEXT.petal, NARR_TEXT.scroll].join('|'),
  narrSeq.join(' / '));
check('⑤ 「竹帘」单程不出现（R2 跳过，设计意图非 bug）', !narrSamples.some(s => s.text === NARR_TEXT.blind));
const narrHeights = [...new Set(narrSamples.filter(s => s.h > 0).map(s => s.h))];
check('③ 旁白单行（offsetHeight 不随文案长度变化）', narrHeights.length === 1, narrHeights.join(','));
const narrFontSizes = [...new Set(narrSamples.filter(s => s.size).map(s => s.size))];
check('旁白桌面字号 21px/字距 1px', narrFontSizes.join(',') === '21px', narrFontSizes.join(','));
check('⑦ finished 阶段旁白为空（绝不与终幕标题同屏）', await evaluate(() => !document.querySelector('.st-narr-text')));
await sleep(1700);
await shot('story-11-veil');   // 新遮罩「开卷有声」＋「一窥究竟」

// —— 阶段七c（Run B · 全新局）：⑥ 一次性句不再现（R4）／复写句 6s 冷却（R3）、冷却过后重出 ——
await enterStory('Run B 重入局');
await key('keydown', 'ArrowRight');   // 首键兼提示退场（R6 解除）
check('「下台阶」首次触发（x≥SEG1+SEG2_X 踏板落地）', await waitFor(() => (document.querySelector('.st-narr-text')?.textContent ?? '') === '好奇心驱使着你迈步，门扉后究竟有什么？', 8000));
check('「松风」首次触发（右向跨 33% 阈值，冷却起点 t1）', await waitFor(() => (document.querySelector('.st-narr-text')?.textContent ?? '') === '风过松枝，满树针叶齐响，侧耳细听或许还有鸟啼。', 12000));
const t1 = Date.now();
await key('keyup', 'ArrowRight');
await sleep(Math.max(0, 2000 - (Date.now() - t1)));   // 避开 R2 的 1.6s 遮蔽区再重跨
await key('keydown', 'ArrowLeft');
await waitFor(() => {
  const m = getComputedStyle(document.querySelector('.st-figure')).transform.match(/matrix\(([^)]+)\)/);
  return (m ? +m[1].split(',')[4] : 0) < 700;
}, 6000);
await key('keyup', 'ArrowLeft');
await sleep(200);
await key('keydown', 'ArrowRight');
await waitFor(() => {
  const m = getComputedStyle(document.querySelector('.st-figure')).transform.match(/matrix\(([^)]+)\)/);
  return (m ? +m[1].split(',')[4] : 0) > 760;
}, 6000);
await key('keyup', 'ArrowRight');
check('⑥ R3 冷却：6s 内双向跨阈值不重发（「松风」生命周期自然落幕、无后继句）',
  await waitFor(() => !document.querySelector('.st-narr-text'), 6000));
// 冷却已过（≥6s）：左行重跨 33% → 「松风」重出；继续左行（距新句<1.6s 的回跨被 R2 丢弃）至 x<235
await sleep(Math.max(0, 6300 - (Date.now() - t1)));
await key('keydown', 'ArrowLeft');
check('⑥ 冷却过后复写句重出（「松风」再触发）', await waitFor(() => (document.querySelector('.st-narr-text')?.textContent ?? '') === '风过松枝，满树针叶齐响，侧耳细听或许还有鸟啼。', 12000));
check('回走越过踏板阈值（x<235）', await waitFor(() => {
  const m = getComputedStyle(document.querySelector('.st-figure')).transform.match(/matrix\(([^)]+)\)/);
  return (m ? +m[1].split(',')[4] : 0) < 235;
}, 15000));
await key('keyup', 'ArrowLeft');
await sleep(300);
// 再右行重跨 x≥240：一次性句「下台阶」不应再现（R4）
await key('keydown', 'ArrowRight');
await waitFor(() => {
  const m = getComputedStyle(document.querySelector('.st-figure')).transform.match(/matrix\(([^)]+)\)/);
  return (m ? +m[1].split(',')[4] : 0) > 400;
}, 12000);
await key('keyup', 'ArrowRight');
await sleep(300);
check('⑥ 一次性句「下台阶」重复跨阈值不再现（R4）', await evaluate(() => !(document.querySelector('.st-narr-text')?.textContent ?? '').includes('好奇心')));

// —— 阶段八：移动端 390×844：方向键触控、⑨ 无溢出/16px/热区 ≥48 中心在画幅内、长按即走松手即停、剧情不出屏 ——
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await enterStory('移动端重入局');
const mob = await evaluate(() => {
  const btns = [...document.querySelectorAll('.st-step')];
  const stage = document.querySelector('.st-stage').getBoundingClientRect();
  const inStage = r => r.left >= stage.left - 1 && r.right <= stage.right + 1 && r.top >= stage.top - 1 && r.bottom <= stage.bottom + 1;
  const centerInStage = r => { const cx = r.x + r.width / 2, cy = r.y + r.height / 2; return cx >= stage.left - 1 && cx <= stage.right + 1 && cy >= stage.top - 1 && cy <= stage.bottom + 1; };
  const hint = document.querySelector('.st-hint-text');
  return {
    count: btns.length,
    visible: btns.every(b => b.getBoundingClientRect().width > 0),
    btnsIn: btns.every(b => centerInStage(b.getBoundingClientRect())),
    btns48: btns.every(b => b.getBoundingClientRect().width >= 48 && b.getBoundingClientRect().height >= 48),
    hintIn: hint ? inStage(hint.getBoundingClientRect()) : false,
    hintSize: hint ? getComputedStyle(hint).fontSize : '',
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  };
});
check('⑨ 移动端方向键可见、热区 ≥48×48、中心在画幅内（百分比位置不变，热区允许出血）', mob.count === 2 && mob.visible && mob.btnsIn && mob.btns48);
check('⑨ 移动端提示 16px 且在画幅内', mob.hintIn && mob.hintSize === '16px', mob.hintSize);
check('⑨ 移动端无横向溢出', mob.overflow <= 0, `overflow=${mob.overflow}`);
await evaluate(() => document.querySelectorAll('.st-step')[1].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
await sleep(3200); // 死区 350px≈1.6s，长按须越过死区轨道才动；此刻「下台阶」旁白在场
const mobWalk = await trackX();
check('移动端长按 → 右行（越死区）', mobWalk < -50, mobWalk.toFixed(1));
const mobNarr = await evaluate(() => {
  const el = document.querySelector('.st-narr-text');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const stage = document.querySelector('.st-stage').getBoundingClientRect();
  return { size: getComputedStyle(el).fontSize, in: r.left >= stage.left - 1 && r.right <= stage.right + 1 && r.top >= stage.top - 1 && r.bottom <= stage.bottom + 1 };
});
check('⑨ 移动端旁白 16px 且在画幅内', mobNarr && mobNarr.size === '16px' && mobNarr.in, JSON.stringify(mobNarr));
await evaluate(() => window.dispatchEvent(new PointerEvent('pointerup')));
await sleep(400);
const mob1 = await trackX();
await sleep(600);
const mob2 = await trackX();
check('移动端松手即停', Math.abs(mob2 - mob1) < 0.5, `${mob1.toFixed(1)} → ${mob2.toFixed(1)}`);
await evaluate(() => document.querySelectorAll('.st-step')[1].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
check('移动端行至 picking', await waitFor(() => document.querySelector('.st')?.dataset.phase === 'picking', 15000));
await evaluate(() => window.dispatchEvent(new PointerEvent('pointerup')));
await sleep(700);
const mobStory = await evaluate(() => {
  const s = document.querySelector('.st-scroll').getBoundingClientRect();
  const l = document.querySelector('.st-lady').getBoundingClientRect();
  const st = document.querySelector('.st-stage').getBoundingClientRect();
  return { scrollIn: s.left >= 0 && s.right <= window.innerWidth, ladyIn: l.left >= 0 && l.right <= window.innerWidth, aspect: st.width / st.height };
});
check('移动端卷轴/仕女不出屏', mobStory.scrollIn && mobStory.ladyIn, JSON.stringify(mobStory));
check('移动端舞台仍 16:9', Math.abs(mobStory.aspect - 16 / 9) < 0.01, mobStory.aspect.toFixed(3));
await shot('story-8-mobile');

// —— 阶段八b：移动端走完状态机全程：finished 遮罩按钮按屏幕像素可点 → 交棒长卷 ——
check('移动端行至 finished', await waitFor(() => document.querySelector('.st')?.dataset.phase === 'finished', 6000));
check('移动端遮罩挂载', await waitFor(() => !!document.querySelector('.st-veil-btn'), 4000));
await sleep(1600);
const veilBtnBox = await evaluate(() => {
  const b = document.querySelector('.st-veil-btn').getBoundingClientRect();
  return { w: b.width, h: b.height, in: b.left >= 0 && b.right <= window.innerWidth && b.top >= 0 && b.bottom <= window.innerHeight };
});
check('移动端遮罩按钮屏幕像素可点且不出屏', veilBtnBox.w > 80 && veilBtnBox.h > 30 && veilBtnBox.in, JSON.stringify(veilBtnBox));
await evaluate(() => { document.querySelector('.st-veil-btn').click(); return true; });
check('移动端点击展开交棒 selector', await waitFor(() => !!document.querySelector('.ps'), 6000));

check('⑩ 全程无未捕获异常', pageErrors.length === 0, pageErrors.join('|'));
check('⑩ 全程 0 控制台错误', consoleErrors.length === 0, consoleErrors.join('|'));
check('⑩ 全程 0 个 404（网络响应 ≥400）', netErrors.length === 0, netErrors.join('|'));

console.log(`\nstory-check: ${pass} pass / ${fail} fail`);
ws.close();
browser.kill();
process.exit(fail ? 1 : 0);