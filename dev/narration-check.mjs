// 文字过场校验（第二十七轮 · puppeteer-core + 本机 Chrome/Edge）：
//   node dev/narration-check.mjs            # 自起 Vite（5199）与 local-server（8000 空闲时），跑完自清
//   node dev/narration-check.mjs <url>      # 或指向已起的 npm run dev
// 15 项断言：宣纸底/逐字节奏/点击补全/翻屏/空格回车等效/连点锁/墨点呼吸与闲置/收尾三段/
// 交棒 story 无纯白闪/4 次点击走完/390×844 版面/reduced-motion/文案逐字/零错误零 404/test+build。
// 日志落 dev/logs/narration-check.log；截图落 dev/screenshots/prologue-*.png。
import puppeteer from 'puppeteer-core';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SELF_HOST = !process.argv[2];
const PORT = 5199;
const URL_ = process.argv[2] ?? `http://localhost:${PORT}/`;
const SHOT_DIR = resolve(ROOT, 'dev/screenshots');
const LOG_PATH = resolve(ROOT, 'dev/logs/narration-check.log');

// 与组件逐字同源（含《万古恒卷》与全部全角标点）
const SCREENS = [
  ['一个再寻常不过的午后，你在网页《万古恒卷》里随意浏览着。'],
  ['突然，画面闪烁。', '你下意识眨了下眼，再睁开，脚下已不是地板，你也不再是平常的你。'],
  ['面前是一座安静的、如画的庭院。', '青石铺地，白墙围出几进院落，屋檐下挂着半卷的竹帘。', '你回头看了一眼，身后没有门，也没有来时的屏幕。'],
  ['而不远处的廊门后，似乎有别样的光亮。', '不去看看吗？'],
];

const sleep = ms => new Promise(r => setTimeout(r, ms));
const logLines = [];
const say = s => { console.log(s); logLines.push(s); };
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); say(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      ${detail}`); };

// —— PNG 平均亮度（纯 node:zlib 解 8bit RGB/RGBA 非隔行，采样 1/16 像素）——
function pngMeanLuma(buf) {
  let pos = 8, w = 0, h = 0, depth = 0, color = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; color = data[9]; }
    if (type === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  if (depth !== 8 || (color !== 2 && color !== 6)) throw new Error(`PNG 格式不支持 depth=${depth} color=${color}`);
  const bpp = color === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  let rp = 0;
  for (let y = 0; y < h; y++) {
    const filter = raw[rp++];
    const row = raw.subarray(rp, rp + stride); rp += stride;
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : null;
    const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev ? prev[x] : 0;
      const c = prev && x >= bpp ? prev[x - bpp] : 0;
      let v = row[x];
      if (filter === 1) v = (v + a) & 255;
      else if (filter === 2) v = (v + b) & 255;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      cur[x] = v;
    }
  }
  let sum = 0, n = 0;
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
    const i = y * stride + x * bpp;
    sum += (0.2126 * out[i] + 0.7152 * out[i + 1] + 0.0722 * out[i + 2]) / 255; n++;
  }
  return sum / n;
}

// —— 起服务（自托管模式）——
const children = [];
async function waitHttp(url, tries = 80) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return true; } catch { /* 未就绪 */ }
    await sleep(500);
  }
  return false;
}
if (SELF_HOST) {
  const vite = spawn(process.execPath, [resolve(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
  children.push(vite);
  if (!(await waitHttp(URL_))) { vite.kill(); throw new Error(`Vite 未能在 ${URL_} 就绪`); }
  // 后端代理目标：8000 已被占用（用户已起）则直接复用，否则自起一份
  if (!(await waitHttp('http://127.0.0.1:8000/functions/v1/app/api/health', 1))) {
    const backend = spawn(process.execPath, [resolve(ROOT, 'dev/local-server.mjs')], { cwd: ROOT, stdio: 'ignore' });
    children.push(backend);
    await waitHttp('http://127.0.0.1:8000/functions/v1/app/api/health', 20);
  }
}

const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA ?? ''}/Google/Chrome/Application/chrome.exe`,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];
const executablePath = BROWSERS.find(p => p && existsSync(p));
if (!executablePath) throw new Error('未找到本机 Chrome/Edge');

mkdirSync(SHOT_DIR, { recursive: true });
mkdirSync(dirname(LOG_PATH), { recursive: true });

const browser = await puppeteer.launch({
  executablePath, headless: true,
  args: ['--no-first-run', '--disable-gpu', `--user-data-dir=${tmpdir()}/wg-narration-check`],
});

const pageErrors = [], consoleErrors = [], http404 = [], mingRequests = [], overflow = [];
const textsDesktop = [], textsMobile = [];

try {
  const page = await browser.newPage();
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
  page.on('response', r => { if (r.status() === 404) http404.push(r.url()); });
  page.on('request', r => { if (r.url().includes('wangu-ming')) mingRequests.push(r.url()); });
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  const shot = async name => { await page.screenshot({ path: resolve(SHOT_DIR, `${name}.png`) }); };
  const snap = () => page.evaluate(() => {
    const sl = document.querySelector('.sl');
    const lines = document.querySelector('.sl-lines');
    const tip = document.querySelector('.sl-tip');
    const st = document.querySelector('.st');
    const cs = e => getComputedStyle(e);
    const r = e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom }; };
    const s = {
      vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth,
      hasSl: !!sl, hasSt: !!st,
      stOpacity: st ? +cs(st).opacity : 0,
    };
    if (sl) {
      s.phase = sl.dataset.phase; s.screen = sl.dataset.screen;
      s.shown = +sl.dataset.shown; s.total = +sl.dataset.total;
      s.bg = cs(sl).backgroundColor;
      s.linesOpacity = lines ? +cs(lines).opacity : null;
      s.texts = [...document.querySelectorAll('.sl-line')].map(l => l.textContent);
    }
    if (tip) { s.tipOpacity = +cs(tip).opacity; s.tipAnim = cs(tip).animationDuration; s.tipRect = r(tip); s.tipIdle = tip.classList.contains('is-idle'); }
    return s;
  });
  const track = s => { if (s.sw !== undefined) overflow.push({ sw: s.sw, vw: s.vw }); return s; };
  const waitSl = async (timeout = 6000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) { const s = track(await snap()); if (s.hasSl) return s; await sleep(40); }
    throw new Error('.sl 未出现');
  };
  const waitPhase = async (phase, screen, timeout = 15000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const s = track(await snap());
      if (s.hasSl && s.phase === phase && (screen === undefined || s.screen === String(screen))) return s;
      await sleep(60);
    }
    throw new Error(`等待 phase=${phase} screen=${screen} 超时`);
  };
  const enterPrologue = async () => {
    await page.goto(URL_, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.lp', { timeout: 20000 });
    await sleep(1200); // 字体 swap 与首帧稳定
    const tClick = Date.now();
    await page.mouse.click(720, 450);
    const s = await waitSl();
    return { tClick, mountDelay: Date.now() - tClick, s };
  };

  // ══ Run A：主交互链（1440×900）══
  const { tClick, mountDelay, s: s0 } = await enterPrologue();
  let firstCharDelay = -1;
  for (let i = 0; i < 60; i++) { const s = track(await snap()); if (s.shown >= 1) { firstCharDelay = Date.now() - tClick; break; } await sleep(30); }
  check('01 点首页后 ≈1s 出现 .sl 宣纸底 #F4F1EA，首字 ≤1.8s',
    mountDelay >= 300 && mountDelay <= 1800 && s0.bg === 'rgb(244, 241, 234)' && firstCharDelay > 0 && firstCharDelay <= 1800,
    `.sl 挂载=${mountDelay}ms bg=${s0.bg} 首字=${firstCharDelay}ms（验收≈1550ms≤1800ms）`);

  const tMount = tClick + mountDelay;
  await sleep(Math.max(0, tMount + 1500 - Date.now()));
  const s15 = track(await snap());
  check('02 1.5s 时 typing 且 0<shown<total（逐字出字）',
    s15.phase === 'typing' && s15.shown > 0 && s15.shown < s15.total,
    `phase=${s15.phase} shown=${s15.shown}/${s15.total}`);
  await shot('prologue-1-typing');

  await page.mouse.click(720, 450);
  await sleep(60);
  const sFill = track(await snap());
  check('03 打字中点击一次 → 下一帧补全整屏转 holding 不换屏',
    sFill.shown === sFill.total && sFill.phase === 'holding' && sFill.screen === '0',
    `shown=${sFill.shown}/${sFill.total} phase=${sFill.phase} screen=${sFill.screen}`);

  await page.mouse.click(720, 450);
  await sleep(300);
  const sAdv = track(await snap());
  check('04 再点一次 → 300ms 后翻到第 2 屏且 shown 回小值',
    sAdv.screen === '1' && sAdv.shown >= 1 && sAdv.shown <= 4 && sAdv.phase === 'typing',
    `screen=${sAdv.screen} shown=${sAdv.shown}/${sAdv.total} phase=${sAdv.phase}`);

  // 空格：补全 + 翻屏（第 2 屏 → 第 3 屏）
  await page.keyboard.press('Space');
  await sleep(60);
  const sSp1 = track(await snap());
  await page.keyboard.press('Space');
  await sleep(300);
  const sSp2 = track(await snap());
  const spaceOk = sSp1.shown === sSp1.total && sSp1.phase === 'holding' && sSp1.screen === '1' && sSp2.screen === '2';

  // 连点锁：第 3 屏打字中同步连发 3 次 pointerdown——补全→翻屏→锁，净进 1 屏
  await page.evaluate(() => {
    const el = document.querySelector('.sl');
    for (let i = 0; i < 3; i++) el.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true, cancelable: true }));
  });
  await sleep(400);
  const sLock = track(await snap());
  check('06 打字中连点 3 次只前进 1 屏（advancing 锁生效）',
    sLock.screen === '3' && sLock.phase === 'typing' && sLock.shown < sLock.total,
    `screen=${sLock.screen} phase=${sLock.phase} shown=${sLock.shown}/${sLock.total}`);

  // 回车：第 4 屏补全（等效推进）
  await page.keyboard.press('Enter');
  await sleep(60);
  const sEn = track(await snap());
  const enterOk = sEn.shown === sEn.total && sEn.phase === 'holding' && sEn.screen === '3';
  check('05 空格、回车各测一次等效推进', spaceOk && enterOk,
    `空格：补全=${sSp1.shown}/${sSp1.total}→screen=${sSp2.screen}；回车：补全=${sEn.shown}/${sEn.total} phase=${sEn.phase}`);

  // 墨点：holding 后 400ms 浮出；闲置 8s 呼吸变慢
  await sleep(400);
  const sDot = track(await snap());
  await shot('prologue-2-dot');
  await sleep(8000);
  const sIdle = track(await snap());
  check('07 第 4 屏全显 400ms 后墨点 opacity>0.3，8s 后呼吸 4.8s',
    sDot.tipOpacity > 0.3 && sIdle.tipIdle && sIdle.tipAnim === '4.8s',
    `dot@400ms=${sDot.tipOpacity} idle=${sIdle.tipIdle} animation-duration=${sIdle.tipAnim}`);
  await shot('prologue-3-last');

  // 收尾：页内 40ms 采样器记录散字/空纸/交棒时间线；外部 8 帧亮度采样
  await page.evaluate(() => {
    window.__rec = [];
    const t0 = performance.now();
    window.__recTimer = setInterval(() => {
      const sl = document.querySelector('.sl'), lines = document.querySelector('.sl-lines'), st = document.querySelector('.st');
      window.__rec.push({
        t: performance.now() - t0, sl: !!sl,
        lo: lines ? +getComputedStyle(lines).opacity : null,
        st: !!st, sw: document.documentElement.scrollWidth, vw: innerWidth,
      });
    }, 40);
  });
  await page.mouse.click(720, 450);
  const lumas = [];
  for (let i = 0; i < 8; i++) {
    const buf = await page.screenshot({ encoding: 'binary' });
    lumas.push(pngMeanLuma(Buffer.from(buf)));
    await sleep(180);
  }
  let handed = null;
  for (let i = 0; i < 60; i++) { handed = track(await snap()); if (handed.hasSt && !handed.hasSl) break; await sleep(80); }
  const rec = await page.evaluate(() => { clearInterval(window.__recTimer); return window.__rec; });
  rec.forEach(r => overflow.push({ sw: r.sw, vw: r.vw }));
  const fadeSamples = rec.filter(r => r.lo !== null && r.lo < 0.05);
  const blankSamples = fadeSamples.filter(r => r.sl);
  const fadeT = fadeSamples.length ? fadeSamples[0].t : Infinity;
  const blankWin = blankSamples.length ? blankSamples[blankSamples.length - 1].t - blankSamples[0].t : 0;
  check('08 末屏点完 600ms 内文字散尽，随后 ≥400ms 空纸静置',
    fadeT <= 600 && blankWin >= 400,
    `散字=${fadeT.toFixed(0)}ms（≤600）空纸窗=${blankWin.toFixed(0)}ms（≥400）`);
  await sleep(900); // story 0.7s 淡入落定
  await shot('prologue-4-into-story');
  const sStory = track(await snap());
  check('09 .st 接管 .sl 卸载，8 帧亮度无纯白（>0.99）',
    sStory.hasSt && !sStory.hasSl && lumas.every(l => l <= 0.99),
    `st=${sStory.hasSt} sl=${sStory.hasSl} 亮度=${lumas.map(l => l.toFixed(3)).join('/')}`);

  // ══ Run B：4 次点击走完（每屏等自然 holding 再点）══
  await page.goto(URL_, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.lp', { timeout: 20000 });
  await sleep(1000);
  await page.mouse.click(720, 450);
  await waitSl();
  let clicks = 0;
  for (let si = 0; si < 4; si++) {
    const h = await waitPhase('holding', si);
    textsDesktop[si] = h.texts;
    await page.mouse.click(720, 450);
    clicks++;
  }
  let doneB = null;
  for (let i = 0; i < 60; i++) { doneB = track(await snap()); if (doneB.hasSt && !doneB.hasSl) break; await sleep(100); }
  const overflowOk = overflow.every(o => o.sw <= o.vw + 1);
  check('10 全程 4 次点击走完，任意时刻无横向溢出',
    clicks === 4 && doneB.hasSt && !doneB.hasSl && overflowOk,
    `点击=${clicks} st=${doneB.hasSt} 溢出采样=${overflow.length} 次 max(sw-vw)=${Math.max(...overflow.map(o => o.sw - o.vw))}`);

  // ══ Run C：390×844 逐屏版面 ══
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(URL_, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.lp', { timeout: 20000 });
  await sleep(1000);
  await page.mouse.click(195, 420);
  await waitSl();
  const mobileProblems = [];
  for (let si = 0; si < 4; si++) {
    await waitPhase('typing', si);
    await sleep(700); // 出字中（版面与全显一致：字符全量在 DOM）
    await page.mouse.click(195, 420); // 补全
    await sleep(120);
    const m = await page.evaluate(() => {
      const lines = document.querySelector('.sl-lines');
      const ls = [...document.querySelectorAll('.sl-line')];
      const tip = document.querySelector('.sl-tip');
      const r = lines.getBoundingClientRect(), tr = tip.getBoundingClientRect();
      return {
        vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth,
        size: parseFloat(getComputedStyle(lines).fontSize),
        bottom: r.bottom, csw: lines.scrollWidth,
        ls: ls.map(l => ({ sw: l.scrollWidth, right: l.getBoundingClientRect().right })),
        tip: { x: tr.x, y: tr.y, right: tr.right, bottom: tr.bottom },
        texts: ls.map(l => l.textContent),
      };
    });
    overflow.push({ sw: m.sw, vw: m.vw });
    textsMobile[si] = m.texts;
    if (m.size < 17) mobileProblems.push(`屏${si + 1} 字号${m.size}<17`);
    if (m.csw > m.vw + 1 || m.ls.some(l => l.sw > m.vw + 1 || l.right > m.vw + 1)) mobileProblems.push(`屏${si + 1} 行溢出`);
    if (m.tip.x < 0 || m.tip.y < 0 || m.tip.right > m.vw || m.tip.bottom > m.vh) mobileProblems.push(`屏${si + 1} 墨点出视口`);
    if (si === 2 && m.bottom > 0.72 * m.vh + 1) mobileProblems.push(`三行屏底=${m.bottom.toFixed(0)} 压过 72vh=${(0.72 * m.vh).toFixed(0)}`);
    if (si === 2) await shot('prologue-5-mobile');
    await page.mouse.click(195, 420); // 翻屏 / 末屏收尾
    await sleep(320);
  }
  let doneC = null;
  for (let i = 0; i < 50; i++) { doneC = track(await snap()); if (doneC.hasSt && !doneC.hasSl) break; await sleep(100); }
  check('11 390×844 四屏：行不溢出/字号≥17px/墨点在视口/三行屏不压 72vh',
    mobileProblems.length === 0 && doneC.hasSt,
    mobileProblems.length ? mobileProblems.join('；') : `四屏全过，末屏交棒 st=${doneC.hasSt}`);

  // ══ Run D：prefers-reduced-motion ══
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.goto(URL_, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.lp', { timeout: 20000 });
  await sleep(800);
  await page.mouse.click(720, 450);
  await waitSl();
  await sleep(120);
  const sR1 = track(await snap());
  await sleep(300);
  const sR2 = track(await snap());
  check('12 reduced-motion：进入即整屏显示，无逐字',
    sR1.shown === sR1.total && sR1.phase === 'holding' && sR2.shown === sR2.total,
    `shown=${sR1.shown}/${sR1.total} phase=${sR1.phase}（300ms 后不变=${sR2.shown === sR2.total}）`);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);

  // ══ 文案与资源 ══
  const eq = a => JSON.stringify(a) === JSON.stringify(SCREENS);
  const noHuijuan = ![...textsDesktop, ...textsMobile].flat().join('').includes('绘卷');
  check('13 四屏文案逐字相等（桌面+移动端，含《万古恒卷》全角标点，无「绘卷」）',
    eq(textsDesktop) && eq(textsMobile) && noHuijuan,
    `桌面=${eq(textsDesktop)} 移动=${eq(textsMobile)} 无绘卷=${noHuijuan}`);
  check('14 零未捕获错误/零控制台错误/零 404/明朝体注释不产生请求',
    pageErrors.length === 0 && consoleErrors.length === 0 && http404.length === 0 && mingRequests.length === 0,
    `pageerror=${pageErrors.length} console=${consoleErrors.length} 404=${http404.length}${http404.length ? '（' + http404.join(',').slice(0, 160) + '）' : ''} ming 请求=${mingRequests.length}`);
} catch (err) {
  check('RUN 脚本执行异常', false, String(err).slice(0, 400));
} finally {
  await browser.close().catch(() => {});
}

// ══ 15：npm test / npm run build（警告类型与既有基线比对）══
const stripAnsi = s => s.replace(/\x1b\[[0-9;]*m/g, '');
const warnTypes = text => new Set(stripAnsi(text).split('\n')
  .filter(l => /warning|(!)/i.test(l))
  .map(l => l.replace(/\(node:\d+\)/g, '').replace(/[\d.,]+/g, '#').trim().slice(0, 80))
  .filter(Boolean));
const baseline = {
  test: existsSync(resolve(ROOT, 'dev/logs/test.log')) ? warnTypes(readFileSync(resolve(ROOT, 'dev/logs/test.log'), 'utf8')) : new Set(),
  build: existsSync(resolve(ROOT, 'dev/logs/build.log')) ? warnTypes(readFileSync(resolve(ROOT, 'dev/logs/build.log'), 'utf8')) : new Set(),
};
const run = (cmd, logName) => {
  const r = spawnSync(cmd, { cwd: ROOT, shell: true, encoding: 'utf8', timeout: 240000 });
  const out = (r.stdout ?? '') + (r.stderr ?? '');
  writeFileSync(resolve(ROOT, `dev/logs/${logName}`), out);
  const fresh = [...warnTypes(out)].filter(w => !baseline[logName.replace('.log', '')].has(w));
  return { ok: r.status === 0, fresh, tail: stripAnsi(out).trim().split('\n').slice(-3).join(' | ').slice(0, 200) };
};
const t = run('npm test', 'test.log');
const b = run('npm run build', 'build.log');
check('15 npm test 与 npm run build 通过且无新增警告类型',
  t.ok && b.ok && t.fresh.length === 0 && b.fresh.length === 0,
  `test=${t.ok ? 'OK' : 'FAIL'} build=${b.ok ? 'OK' : 'FAIL'} 新警告 test=[${t.fresh.join(';')}] build=[${b.fresh.join(';')}]`);

const failed = results.filter(r => !r.ok);
say(`\n${results.length - failed.length}/${results.length} passed`);
say(`截图：prologue-1-typing / 2-dot / 3-last / 4-into-story / 5-mobile → dev/screenshots/`);
writeFileSync(LOG_PATH, logLines.join('\n') + '\n');
children.forEach(c => {
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(c.pid), '/T', '/F'], { stdio: 'ignore' });
  else c.kill();
});
process.exit(failed.length ? 1 : 0);