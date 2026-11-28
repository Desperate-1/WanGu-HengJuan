// 圆盘视觉与交互校验（Edge 无头 + CDP）：npm run dev 起本地页后执行
//   node dev/visual-check.mjs [url]
// 校验重点：圆盘 85vh 与左藏 3/5、三层比例（100/80/35）与层级 z-index、
// 标签沿轨道公转（滚轮只挪标签、三层圆盘静止）、滚轮停止 200ms 后落定选中最近的一枚、
// 点击停靠与越界停止、主题色（--theme-color）同落轨道细线／朝代题签／返字印，以及中/右列排版。
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const URL_ = process.argv[2] ?? 'http://localhost:5173/';
// 导航一律自动带 ?guide=off 绕过新手引导；已有 query 时保留其余参数、不覆盖既有 guide
const withGuideOff = u => { const url = new URL(u); if (!url.searchParams.has('guide')) url.searchParams.set('guide', 'off'); return url.toString(); };
const NAV_URL = withGuideOff(URL_);
const PORT = 9333;
const SHOT_DIR = 'dev/screenshots';

const sleep = ms => new Promise(r => setTimeout(r, ms));
// 主题色在页面里是 CSS 变量，落到 computed 上已是 rgb()——按数据层那个 hex 复算，才能断言「同源」而不是「都是颜色」
const hexToRgb = hex => {
  const h = String(hex).replace('#', '');
  return `rgb(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)})`;
};

const browser = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${tmpdir()}/wg-visual-check`,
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
const evaluate = async fn => {
  const r = await send('Runtime.evaluate', { expression: `(${fn})()`, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  if (!r.result || !r.result.result) throw new Error('CDP 返回异常：' + JSON.stringify(r).slice(0, 400));
  if (r.result.result.value === undefined) throw new Error('求值结果为空：' + JSON.stringify(r).slice(0, 800));
  return r.result.result.value;
};
const geometry = () => evaluate(() => {
  const q = s => document.querySelector(s);
  const box = e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }; };
  const cs = e => getComputedStyle(e);
  const matAngle = el => {
    const m = cs(el).transform.match(/matrix\(([-\d.e]+), ([-\d.e]+)/);
    return m ? Math.atan2(+m[2], +m[1]) * 180 / Math.PI : 0;
  };
  const orb = box(q('.wg-orb'));
  const card = q('.wg-card');
  const dl = card && card.querySelector('dl');
  const h2 = card && card.querySelector('h2');
  const dd = card && card.querySelector('dd');
  const dt = card && card.querySelector('dt');
  const nar = q('.wg-narrative');
  const narStrong = nar && nar.querySelector('strong');
  // 主题色三处落点：轨道层细线 / 中列朝代题签 / 左下角「返」字印，必须同源（都吃 --theme-color）
  const themeVar = cs(q('.wg-app')).getPropertyValue('--theme-color').trim();
  const activeDot = q('.alb-dot.is-active');
  return {
    vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
    theme: {
      cssVar: themeVar,
      dataTheme: q('.wg-app').dataset.theme ?? null,
      eraId: q('.wg-app').dataset.era ?? null,
      orbitBorder: cs(q('.alb-orbit')).borderTopColor,
      eraName: cs(q('.wg-era-name')).color,
      back: cs(q('.wg-back')).color,
      activeDotRing: activeDot ? cs(activeDot).boxShadow : null,
    },
    orb,
    orbTransform: cs(q('.wg-orb')).transform,
    visibleRatio: (orb.x + orb.w) / orb.w,
    layers: {
      orbit: { ratio: box(q('.alb-orbit')).w / orb.w, transform: cs(q('.alb-orbit')).transform, border: `${cs(q('.alb-orbit')).borderTopWidth} ${cs(q('.alb-orbit')).borderTopStyle} ${cs(q('.alb-orbit')).borderTopColor}`, bg: cs(q('.alb-orbit')).backgroundColor },
      pattern: { ratio: box(q('.alb-pattern')).w / orb.w, transform: cs(q('.alb-pattern')).transform, border: `${cs(q('.alb-pattern')).borderTopWidth} ${cs(q('.alb-pattern')).borderTopStyle} ${cs(q('.alb-pattern')).borderTopColor}` },
      core: { ratio: box(q('.alb-core')).w / orb.w, transform: cs(q('.alb-core')).transform, bg: cs(q('.alb-core')).backgroundColor },
      leadCount: document.querySelectorAll('.alb-lead').length,
    },
    z: { left: cs(q('.wg-left')).zIndex, mid: cs(q('.wg-mid')).zIndex },
    mid: {
      filter: cs(q('.wg-mid')).filter, opacity: cs(q('.wg-mid')).opacity,
      x: box(q('.wg-mid')).x, hasCard: !!card,
      cardBorder: card ? cs(card).borderTopWidth : null,
      narBorder: nar ? `${cs(nar).borderLeftWidth} ${cs(nar).borderTopWidth}` : null,
      narBefore: nar ? cs(nar, '::before').content : null,
      // 遍历中列所有节点：实线/虚线边框、可见伪元素带框，一律记名
      bordered: [...q('.wg-mid').querySelectorAll('*')].flatMap(el => {
        const sides = ['Top', 'Right', 'Bottom', 'Left'];
        const hasBorder = c => sides.some(s => parseFloat(c[`border${s}Width`]) > 0 && c[`border${s}Style`] !== 'none');
        const own = hasBorder(cs(el)) || cs(el).outlineStyle !== 'none';
        const pseudo = ['::before', '::after'].filter(p => {
          const pc = cs(el, p);
          return pc.content !== 'none' && pc.content !== 'normal' && hasBorder(pc);
        });
        return own || pseudo.length ? [`${el.tagName.toLowerCase()}.${el.className || '-'}${pseudo.join('')}`] : [];
      }),
      h2: h2 ? { size: cs(h2).fontSize, ls: cs(h2).letterSpacing, mb: cs(h2).marginBottom, border: cs(h2).borderBottomWidth, font: cs(h2).fontFamily } : null,
      title: h2 ? h2.textContent : null,
      strong: narStrong ? { size: cs(narStrong).fontSize, color: cs(narStrong).color } : null,
      strongText: narStrong ? narStrong.textContent : null,
      narText: nar ? nar.querySelector('p')?.textContent ?? null : null,
      eraName: q('.wg-era-name')?.textContent ?? null,
      eraTime: q('.wg-era-time')?.textContent ?? null,
      dt: dt ? { size: cs(dt).fontSize, lh: cs(dt).lineHeight } : null,
      dd: dd ? { size: cs(dd).fontSize, lh: cs(dd).lineHeight } : null,
      gap: dl ? cs(dl).columnGap : null,
      cols: dl ? cs(dl).gridTemplateColumns.split(' ').length : null,
    },
    right: (() => { const rr = q('.wg-right'); return { bg: cs(rr).backgroundColor, shadow: cs(rr).boxShadow, border: cs(rr).borderTopWidth }; })(),
    dots: [...document.querySelectorAll('.alb-dot')].map(dot => {
      const d = box(dot);
      const spoke = dot.parentElement;
      // 净朝向 = 公转臂角 + 标签反向自转角，应为 0（文字正立）
      const upright = Math.abs(matAngle(spoke) + matAngle(dot)) < 0.6;
      const topEl = document.elementFromPoint(d.cx, d.cy);
      return {
        text: dot.textContent, aria: dot.getAttribute('aria-label'), active: dot.classList.contains('is-active'), rect: d, upright,
        visible: !spoke.classList.contains('is-hidden'),
        // 命中的是否就是标签本身（排查公转臂整块方框互相遮挡）；hitBy 记下真正接住那一枪的是谁
        hitSelf: topEl === dot,
        hitBy: topEl ? `${topEl.tagName.toLowerCase()}.${topEl.getAttribute('class') ?? '-'}` : 'null',
        angleFromThreeOClock: Math.atan2(d.cy - orb.cy, d.cx - orb.cx) * 180 / Math.PI,
        distFromCenter: Math.hypot(d.cx - orb.cx, d.cy - orb.cy) / orb.w,
        fullyOnScreen: d.x >= 0 && d.x + d.w <= innerWidth,
      };
    }),
  };
});
const clickDot = async index => {
  const g = await geometry();
  const d = g.dots[index].rect;
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x: d.cx, y: d.cy, button: 'left', clickCount: 1, buttons: type === 'mousePressed' ? 1 : 0 });
  }
};
const wheel = async deltaY => {
  const g = await geometry();
  const d = g.dots[0].rect;
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: d.cx, y: d.cy, deltaX: 0, deltaY });
};

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
const nav = await send('Page.navigate', { url: NAV_URL });
if (nav.result?.errorText) throw new Error(`页面加载失败：${nav.result.errorText}（${URL_}）`);
// 展馆页现由三段把关：开场帘幕（landing）→ 剧情过场（story）→ 朝代立体书（selector）→ 展馆（viewer），逐段点进去再等圆盘挂载
for (let i = 0; i < 60; i++) {
  if (await evaluate(() => !!document.querySelector('.wg-orb'))) break;
  await evaluate(() => {
    document.querySelector('.lp')?.click();
    // 文字过场（.sl）夹在开场与剧情之间：回车翻屏直到交棒 story
    if (document.querySelector('.sl')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' }));
    // 剧情过场：按住右方向键死区跟随推进（人锁画面正中、背景左退），遮罩按钮出现即点，交棒长卷
    if (document.querySelector('.st')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    document.querySelector('.st-veil-btn')?.click();
    // 立体书重构后卷上没有「入卷」印了：建筑大纸片整块即入口。纸片按 z 升序排 DOM，
    // 第一枚是商而非夏——显式点夏，与下方 XIA 对照表同口径
    document.querySelector('.ps-piece--building[data-era-id="xia"]')?.click();
    return true;
  });
  await sleep(400);
}
if (!await evaluate(() => !!document.querySelector('.wg-orb'))) throw new Error(`未渲染出 .wg-orb（开场页 / 朝代立体书未能进入），请确认 dev 地址：${URL_}`);
await sleep(1600);

const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });

const base = await geometry();
check('圆盘 85vh 正圆', Math.abs(base.orb.w - 0.85 * base.vh) < 1 && Math.abs(base.orb.w - base.orb.h) < 1, `w=${base.orb.w.toFixed(1)} h=${base.orb.h.toFixed(1)} (85vh=${(0.85 * base.vh).toFixed(1)})`);
check('默认向左藏 3/5（露出 40%）', Math.abs(base.visibleRatio - 0.4) < 0.02, `露出比例=${base.visibleRatio.toFixed(3)} transform=${base.orbTransform}`);
check('第一层 轨道层 100% + 1px 主题色细线 + 透明底', base.layers.orbit.ratio > 0.99 && `1px solid ${base.theme.orbitBorder}` === base.layers.orbit.border && /^rgb\(/.test(base.theme.orbitBorder) && base.layers.orbit.bg === 'rgba(0, 0, 0, 0)', JSON.stringify(base.layers.orbit));
check('主题色单源：--theme-color ＝ data-theme ＝ 轨道细线', base.theme.dataTheme.toUpperCase() === base.theme.cssVar.toUpperCase() && base.theme.orbitBorder === hexToRgb(base.theme.dataTheme), `${base.theme.eraId} var=${base.theme.cssVar} 线=${base.theme.orbitBorder}`);
check('主题色落到三处：轨道线／朝代题签／返字印同源', base.theme.eraName === base.theme.orbitBorder && base.theme.back === base.theme.orbitBorder, `题签=${base.theme.eraName} 印=${base.theme.back}`);
check('选中标签的细环也吃主题色', (base.theme.activeDotRing ?? '').includes(base.theme.orbitBorder), base.theme.activeDotRing);
check('第二层 纹样层 80% + 深色环形边框占位', Math.abs(base.layers.pattern.ratio - 0.8) < 0.01 && /rgb\(51, 48, 43\)/.test(base.layers.pattern.border), JSON.stringify(base.layers.pattern));
check('第三层 中心图片层 35%', Math.abs(base.layers.core.ratio - 0.35) < 0.01, JSON.stringify(base.layers.core));
check('指针线已删除', base.layers.leadCount === 0, `.alb-lead 数量=${base.layers.leadCount}`);
// 公转臂是旋转方块，外接尺寸会撑高文档；.wg-app 以整屏 padding box 裁切后不应出现文档滚动条
check('无文档滚动条（旋转臂外接框被裁切，可见内容不裁）', base.scrollH <= base.vh + 1 && base.scrollW <= base.vw + 1 && base.orb.y >= 0 && base.orb.y + base.orb.h <= base.vh, `文档=${base.scrollW}×${base.scrollH} 视口=${base.vw}×${base.vh} 圆盘 y=${base.orb.y.toFixed(1)}..${(base.orb.y + base.orb.h).toFixed(1)}`);
check('左列 z-index 50 / 中列 z-index 10', base.z.left === '50' && base.z.mid === '10', `left=${base.z.left} mid=${base.z.mid}`);
check('标签全落在右半圆且完整可见', base.dots.every(d => Math.abs(d.angleFromThreeOClock) <= 72 && d.fullyOnScreen), base.dots.map(d => `${d.text}:${d.angleFromThreeOClock.toFixed(1)}° onScreen=${d.fullyOnScreen}`).join(' | '));
check('标签骑在轨道细线上（半径≈50%）', base.dots.every(d => Math.abs(d.distFromCenter - 0.5) < 0.02), base.dots.map(d => `${d.text}:r=${d.distFromCenter.toFixed(3)}`).join(' | '));
check('标签文字正立（臂角与自旋抵消）', base.dots.every(d => d.upright), base.dots.map(d => `${d.text}:${d.upright}`).join(' | '));
check('每枚标签均可直接命中（无公转臂遮挡）', base.dots.every(d => d.hitSelf), base.dots.map(d => `${d.text}:hit=${d.hitSelf}`).join(' | '));

// 数据闭环：圆盘上这四枚＝当前朝代（夏）的 data.artifacts，中列三段文案与之一一同源
const XIA = ['乳钉纹铜爵', '绿松石龙形器', '白陶鬶', '牙璋'];
check('圆盘 items＝当前朝代的 4 件器物（逐枚 aria-label 取自 ERA_DATA）', base.dots.length === XIA.length && base.dots.every((d, i) => d.aria === XIA[i]), base.dots.map(d => d.aria).join(' | '));
check('题签＝朝代名与年代', base.mid.eraName === '夏' && base.mid.eraTime === '约前2070 — 前1600', `${base.mid.eraName} ${base.mid.eraTime}`);
check('卷首语＝该朝 desc，大标题＝分组名与跨度', base.mid.narText === '王朝初立：陶与铜之间，礼有了形状。' && base.mid.strongText === '夏商周 · 约前2070 — 前256', `${base.mid.strongText} ／ ${base.mid.narText}`);
check('展签卡题＝当前器物全称', base.mid.title === XIA[0], `卡题=${base.mid.title}`);

// 滚轮：标签角度改变，但三层圆盘 transform/位置恒定
const beforeWheel = await geometry();
await wheel(300);
await sleep(700);
const afterWheel = await geometry();
const moved = Math.abs(afterWheel.dots[0].angleFromThreeOClock - beforeWheel.dots[0].angleFromThreeOClock) > 8;
const discStatic = ['orbit', 'pattern', 'core'].every(k => beforeWheel.layers[k].transform === afterWheel.layers[k].transform && Math.abs(beforeWheel.layers[k].ratio - afterWheel.layers[k].ratio) < 0.001);
const orbStatic = beforeWheel.orbTransform === afterWheel.orbTransform;
check('滚轮改变标签角度（卫星式滑动）', moved, `首标签 ${beforeWheel.dots[0].angleFromThreeOClock.toFixed(1)}° → ${afterWheel.dots[0].angleFromThreeOClock.toFixed(1)}°`);
check('滚轮时三层圆盘静止不转', discStatic && orbStatic, `orbit/pattern/core transform=${afterWheel.layers.orbit.transform}/${afterWheel.layers.pattern.transform}/${afterWheel.layers.core.transform} orb=${afterWheel.orbTransform}`);

// 滚轮停止 200ms 后落定：三角函数算出的最近那一枚被选中，并被推到 0° 锚点
const wheelPicked = afterWheel.dots.find(d => d.active);
const wheelPickedIndex = afterWheel.dots.indexOf(wheelPicked);
check('滚轮停止后自动选中最近的一枚（onSelect 由落定定时器触发）', !!wheelPicked && afterWheel.dots.filter(d => d.active).length === 1 && afterWheel.dots.findIndex(d => d.active) !== beforeWheel.dots.findIndex(d => d.active), `选中前下标=${beforeWheel.dots.findIndex(d => d.active)} → 后=${wheelPickedIndex}「${wheelPicked?.text}」`);
check('自动选中即停靠正右并同步换卡', !!wheelPicked && Math.abs(wheelPicked.angleFromThreeOClock) < 1 && (afterWheel.mid.title ?? '').startsWith(wheelPicked.text ?? '\u0000'), `${wheelPicked?.text} 角度=${wheelPicked?.angleFromThreeOClock.toFixed(2)}° 卡题=${afterWheel.mid.title}`);
for (let i = 0; i < 12; i++) await wheel(300);
await sleep(900);
const clamped = await geometry();
check('滚轮越界停止（标签不出右半圆）', clamped.dots.every(d => Math.abs(d.angleFromThreeOClock) <= 72 && d.fullyOnScreen), clamped.dots.map(d => `${d.text}:${d.angleFromThreeOClock.toFixed(1)}° onScreen=${d.fullyOnScreen}`).join(' | '));
for (let i = 0; i < 16; i++) await wheel(-300);
await sleep(900);
const clampedUp = await geometry();
check('反向滚轮同样越界停止', clampedUp.dots.every(d => Math.abs(d.angleFromThreeOClock) <= 72 && d.fullyOnScreen) && Math.abs(clampedUp.dots[0].angleFromThreeOClock) < 1, `首标签角度=${clampedUp.dots[0].angleFromThreeOClock.toFixed(2)}°`);

// 点击互斥：选中态唯一、停靠 3 点钟、卡题同步
for (let i = 0; i < base.dots.length; i++) {
  await clickDot(i);
  await sleep(700);
  const g = await geometry();
  const picked = g.dots[i];
  check(`点击第 ${i + 1} 枚（${picked.text}）切换成功`, picked.active && g.dots.filter(d => d.active).length === 1 && (g.mid.title ?? '').startsWith(picked.text), `active=${picked.active} 选中共${g.dots.filter(d => d.active).length}枚 卡题=${g.mid.title}`);
  check(`第 ${i + 1} 枚停靠正右（3 点钟）`, Math.abs(picked.angleFromThreeOClock) < 3, `角度=${picked.angleFromThreeOClock.toFixed(2)}°`);
}

// 滚动中途（各臂角度交错、inset:0 方框互相重叠）再点击：验证遮挡问题在任何角度都不复现
await wheel(300);
await sleep(700);
const midScroll = await geometry();
const t = midScroll.dots.findIndex(d => d.visible && !d.active);
await clickDot(t);
await sleep(800);
const g3 = await geometry();
check('滚动中途点击仍切换并停靠（臂交错无遮挡）', t >= 0 && g3.dots[t].active && g3.dots.filter(d => d.active).length === 1 && Math.abs(g3.dots[t].angleFromThreeOClock) < 3 && g3.dots.every(d => !d.visible || d.hitSelf), `第${t + 1}枚 角度=${g3.dots[t].angleFromThreeOClock.toFixed(2)}° 选中共${g3.dots.filter(d => d.active).length}枚 可命中=${g3.dots.filter(d => d.hitSelf).length}/${g3.dots.filter(d => d.visible).length} 被挡=${g3.dots.filter(d => d.visible && !d.hitSelf).map(d => `${d.text}@(${d.rect.cx.toFixed(0)},${d.rect.cy.toFixed(0)})→${d.hitBy}`).join(' ')}`);

// 中列排版 / 右列去底板
const g2 = await geometry();
check('中列无透明度无虚化', g2.mid.filter === 'none' && g2.mid.opacity === '1', `filter=${g2.mid.filter} opacity=${g2.mid.opacity}`);
check('文字区无任何边框（遍历全节点，虚线/实线/伪元素全删）', g2.mid.bordered.length === 0 && g2.mid.cardBorder === '0px' && g2.mid.h2.border === '0px' && g2.mid.narBorder === '0px 0px' && ['none', 'normal'].includes(g2.mid.narBefore), `残留=${g2.mid.bordered.length ? g2.mid.bordered.join(', ') : '无'} card=${g2.mid.cardBorder} h2=${g2.mid.h2.border} narrative=${g2.mid.narBorder} ::before=${g2.mid.narBefore}`);
check('大标题 36px / 字距 4px / 思印宋 / 下边距加大', g2.mid.h2.size === '36px' && g2.mid.h2.ls === '4px' && /SiyinSong/.test(g2.mid.h2.font) && parseFloat(g2.mid.h2.mb) >= 28, JSON.stringify(g2.mid.h2));
check('顶部小字 16px 且色阶调浅', g2.mid.strong.size === '16px' && g2.mid.strong.color === 'rgb(110, 103, 92)', JSON.stringify(g2.mid.strong));
check('属性内容 16px / 行高 2.0 / 列间留白', g2.mid.dt.size === '16px' && g2.mid.dd.size === '16px' && g2.mid.dt.lh === '32px' && g2.mid.dd.lh === '32px' && g2.mid.cols === 2 && parseFloat(g2.mid.gap) >= 32, `dt/dd=${g2.mid.dt.size} lh=${g2.mid.dt.lh} cols=${g2.mid.cols} gap=${g2.mid.gap}`);
check('右列底板透明、无边框无投影', g2.right.bg === 'rgba(0, 0, 0, 0)' && g2.right.shadow === 'none' && g2.right.border === '0px', JSON.stringify(g2.right));

mkdirSync(SHOT_DIR, { recursive: true });
const shot = async name => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${SHOT_DIR}/${name}.png`, Buffer.from(r.result.data, 'base64'));
};
await shot('check-default');
await clickDot(1);
await sleep(800);
await shot('check-click-second');

// 悬停态：圆盘只平移不出血更多，宽高恒定
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 200, y: 450, buttons: 0 });
await sleep(900);
const hovered = await geometry();
check('移入左列仅平移（露出 54%，宽高不变）', Math.abs(hovered.visibleRatio - 0.54) < 0.02 && Math.abs(hovered.orb.w - base.orb.w) < 1, `露出=${hovered.visibleRatio.toFixed(3)} w=${hovered.orb.w.toFixed(1)} 中列左缘=${hovered.mid.x.toFixed(1)}`);
await shot('check-hover');

// 窄屏：圆盘收回列内完整展示，标签仍在右半圆且不横向溢出
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await sleep(900);
const narrow = await geometry();
check('窄屏圆盘完整可见且无横向溢出', narrow.orb.x >= -0.5 && narrow.orb.x + narrow.orb.w <= narrow.vw + 0.5 && narrow.scrollW <= narrow.vw + 1, `x=${narrow.orb.x.toFixed(1)} w=${narrow.orb.w.toFixed(1)} vw=${narrow.vw} scrollW=${narrow.scrollW}`);
check('窄屏标签仍在右半圆可见区', narrow.dots.every(d => Math.abs(d.angleFromThreeOClock) <= 72 && d.fullyOnScreen), narrow.dots.map(d => `${d.text}:${d.angleFromThreeOClock.toFixed(1)}° onScreen=${d.fullyOnScreen}`).join(' | '));
await shot('check-mobile');

const failed = results.filter(r => !r.ok);
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}\n      ${r.detail}`);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
ws.close();
browser.kill();
process.exit(failed.length ? 1 : 0);
