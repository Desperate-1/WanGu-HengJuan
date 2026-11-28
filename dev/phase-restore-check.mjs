// 返回页码修复校验（第二十八轮 · puppeteer-core + 本机 Chrome/Edge）：
//   node dev/phase-restore-check.mjs                 # 指向已起的 npm run dev（默认 5173）
//   node dev/phase-restore-check.mjs <url> [baseUrl] # baseUrl 为修复前基线（布局对比用，可省）
// 断言：秦汉/夏商周/宋元返回原页、造物返回明清页、刷新回夏商周（页码不持久化，wg-phase-index 恒 null）、
// 首页 prev 隐藏/末页按钮文案/键盘翻页、脏值 99/abc 不再被读取、淡亮自灭、hover 金描边不变、
// 零 pageerror/console error、390×844 无横向溢出、FPS 对比、五页纸片几何与基线逐值相等。
// 日志落 dev/logs/phase-restore-check.log；截图落 dev/screenshots/phase-restore-*.png。
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const URL_ = process.argv[2] ?? 'http://localhost:5173/';
// 导航一律自动带 ?guide=off 绕过新手引导；已有 query 时保留其余参数、不覆盖既有 guide
const withGuideOff = u => { const url = new URL(u); if (!url.searchParams.has('guide')) url.searchParams.set('guide', 'off'); return url.toString(); };
const NAV_URL = withGuideOff(URL_);
const BASE_URL = process.argv[3] ?? '';
const BASE_ROOT = resolve(ROOT, '../wg-phase-baseline');
const SHOT_DIR = resolve(ROOT, 'dev/screenshots');
const LOG_PATH = resolve(ROOT, 'dev/logs/phase-restore-check.log');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const logLines = [];
const say = s => { console.log(s); logLines.push(s); };
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); say(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      ${detail}`); };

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

const children = [];
async function waitHttp(url, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return true; } catch { /* 未就绪 */ }
    await sleep(500);
  }
  return false;
}

// 基线服务：修复前提交的 worktree（node_modules  junction 到主仓），自起 Vite 5198
if (BASE_URL && BASE_URL.includes(':5198') && existsSync(BASE_ROOT)) {
  if (!(await waitHttp(BASE_URL, 1))) {
    const vite = spawn(process.execPath, [resolve(ROOT, 'node_modules/vite/bin/vite.js'), '--port', '5198', '--strictPort'], { cwd: BASE_ROOT, stdio: 'ignore' });
    children.push(vite);
    if (!(await waitHttp(BASE_URL))) { vite.kill(); throw new Error(`基线 Vite 未能在 ${BASE_URL} 就绪`); }
  }
}

const browser = await puppeteer.launch({
  executablePath, headless: true,
  args: ['--no-first-run', '--disable-gpu', `--user-data-dir=${tmpdir()}/wg-phase-restore-check`],
});

function watchErrors(page, bag) {
  page.on('pageerror', e => bag.pageErrors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') bag.consoleErrors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) bag.httpErrors.push(`${r.status()} ${r.url()}`); });
}

// 走完开场：首页空格→四屏过场空格补全/推进→story 按住 → 走到边界→点「展开画卷」→长卷
// （story 的 keyup 会 stopWalk，必须 keyboard.down 按住而非 press 即按即松）
async function walkToSelector(page, timeout = 60000) {
  const t0 = Date.now();
  let sawLanding = false;
  let holding = false;
  const letGo = async () => { if (holding) { await page.keyboard.up('ArrowRight'); holding = false; } };
  while (Date.now() - t0 < timeout) {
    const st = await page.evaluate(() => ({
      lp: !!document.querySelector('.lp'),
      ps: !!document.querySelector('.ps'),
      st: !!document.querySelector('.st'),
      veilBtn: !!document.querySelector('.st-veil-btn'),
    }));
    if (st.lp) sawLanding = true;
    if (st.ps) { await letGo(); await sleep(1600); return { ok: true, sawLanding }; }
    if (st.veilBtn) { await letGo(); await page.click('.st-veil-btn'); }
    else if (st.st) { if (!holding) { await page.keyboard.down('ArrowRight'); holding = true; } }
    else { await letGo(); await page.keyboard.press('Space'); }
    await sleep(400);
  }
  await letGo();
  return { ok: false, sawLanding };
}

const phaseOf = page => page.$eval('.ps', el => Number(el.dataset.phase));
async function gotoPhase(page, target) {
  let cur = await phaseOf(page);
  while (cur !== target) {
    const dir = target > cur ? 'next' : 'prev';
    await page.click(`.ps [data-nav="${dir}"]`);
    await sleep(1000);
    cur = await phaseOf(page);
  }
  await sleep(900);
}
async function enterEra(page, eraId) {
  await page.click(`.ps [data-era-id="${eraId}"]`);
  await page.waitForSelector('.wg-app', { timeout: 15000 });
  await sleep(400);
}
async function backToSelector(page) {
  await page.click('.wg-back');
  await page.waitForSelector('.ps', { timeout: 15000 });
}
const flashInfo = (page, eraId) => page.evaluate(id => {
  const el = document.querySelector(`.ps [data-era-id="${id}"]`);
  if (!el) return null;
  const after = getComputedStyle(el, '::after');
  return { flash: el.dataset.flash ?? null, animationName: after.animationName, opacity: after.opacity };
}, eraId);
const slotGeometry = page => page.evaluate(() =>
  [...document.querySelectorAll('.ps-slot')].map(s => {
    const r = s.getBoundingClientRect();
    return { type: s.dataset.type, z: s.dataset.z, era: s.querySelector('[data-era-id]')?.dataset.eraId ?? null,
      left: +r.left.toFixed(1), top: +r.top.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
      transform: getComputedStyle(s).transform };
  }));
const fpsSample = page => page.evaluate(() => new Promise(res => {
  let n = 0; const t0 = performance.now();
  const loop = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(loop); else res(+(n / 2).toFixed(1)); };
  requestAnimationFrame(loop);
}));

try {
  // —— 主应用 ——
  const page = await browser.newPage();
  const bag = { pageErrors: [], consoleErrors: [], httpErrors: [] };
  watchErrors(page, bag);
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(NAV_URL, { waitUntil: 'networkidle2' });
  await page.evaluate(() => localStorage.removeItem('wg-phase-index'));
  await page.reload({ waitUntil: 'networkidle2' });

  const walk0 = await walkToSelector(page);
  check('开场走完进入长卷', walk0.ok, `sawLanding=${walk0.sawLanding} phase=${await phaseOf(page).catch(() => '?')}`);

  // 3) 秦汉 → 秦 → 返 → 秦汉页，且秦纸片淡亮
  await gotoPhase(page, 1);
  await enterEra(page, 'qin');
  await backToSelector(page);
  const p1 = await phaseOf(page);
  const fq = await flashInfo(page, 'qin');
  check('3 秦汉页进秦返回停在秦汉页＋淡亮标记', p1 === 1 && fq?.flash === '1' && fq?.animationName === 'ps-flash-ring',
    `data-phase=${p1} flash=${JSON.stringify(fq)}`);
  await sleep(1600);
  const fq2 = await flashInfo(page, 'qin');
  check('12a 淡亮 1.2s 后自灭（opacity 归 0）', fq2?.opacity === '0', `after 1.6s ::after opacity=${fq2?.opacity}`);

  // 4) 夏商周 → 周 → 返 → 第 1 页
  await gotoPhase(page, 0);
  await enterEra(page, 'zhou');
  await backToSelector(page);
  const p0 = await phaseOf(page);
  check('4 夏商周页进周返回回第 1 页', p0 === 0, `data-phase=${p0}`);

  // 5) 宋元 → 元 → 返 → 宋元页
  await gotoPhase(page, 3);
  await enterEra(page, 'yuan');
  await backToSelector(page);
  const p3 = await phaseOf(page);
  check('5 宋元页进元返回回宋元页', p3 === 3, `data-phase=${p3}`);

  // 6) 明清 → 落笔第十二卷（forge）→ 纸内左下返回 → 明清页（无淡亮）
  await gotoPhase(page, 4);
  await page.evaluate(() => localStorage.removeItem('wg-forge-v1'));
  const forgeText = await page.$eval('.ps [data-nav="forge"]', el => el.textContent.trim());
  await page.click('.ps [data-nav="forge"]');
  await page.waitForSelector('.fg', { timeout: 15000 });
  await page.click('.fg-btn--left'); // 未落印 →「上一页」回长卷；已落印 →「归卷」同样回长卷
  await page.waitForSelector('.ps', { timeout: 15000 });
  const p4 = await phaseOf(page);
  const anyFlash = await page.evaluate(() => !!document.querySelector('.ps [data-flash]'));
  check('6 明清页进第十二卷返回回明清页（无淡亮）', p4 === 4 && !anyFlash && forgeText.includes('落笔第十二卷'),
    `data-phase=${p4} anyFlash=${anyFlash} forgeText="${forgeText}"`);

  // 7) 刷新：stage 不持久化（仍从首页开场），页码也不持久化——走回长卷必是第 1 页（夏商周）
  //    首页根类名为 `lp` 或 `lp lp--painted`；全局静音按钮也是 #root 子元素，须直选 .lp 而非 firstElementChild
  await page.reload({ waitUntil: 'networkidle2' });
  const rootAfterReload = await page.evaluate(() => document.querySelector('#root > .lp')?.className ?? '(none)');
  const walk7 = await walkToSelector(page);
  const p7 = await phaseOf(page);
  const storedAfter = await page.evaluate(() => localStorage.getItem('wg-phase-index'));
  check('7 刷新仍从首页开场且走回长卷回夏商周（页码不持久化）', rootAfterReload.split(' ')[0] === 'lp' && walk7.ok && p7 === 0 && storedAfter === null,
    `rootAfterReload=${rootAfterReload} stored=${storedAfter} phase=${p7}`);

  // 8) 第 1 页 prev 隐藏；←→ 键盘翻页
  await gotoPhase(page, 0);
  const prevHidden = await page.evaluate(() => !document.querySelector('.ps [data-nav="prev"]'));
  await page.focus('.ps');
  await page.keyboard.press('ArrowRight');
  await sleep(1000);
  const kRight = await phaseOf(page);
  await page.keyboard.press('ArrowLeft');
  await sleep(1000);
  const kLeft = await phaseOf(page);
  check('8 首页 prev 隐藏＋键盘 ←→ 翻页', prevHidden && kRight === 1 && kLeft === 0,
    `prevHidden=${prevHidden} ArrowRight→${kRight} ArrowLeft→${kLeft}`);

  // 12b) hover 金色描边与改动前一致（drop-shadow 0 0 15px rgba(212,175,55,.4)）
  await page.hover('.ps [data-era-id="xia"]');
  await sleep(450);
  const hoverFilter = await page.$eval('.ps [data-era-id="xia"]', el => getComputedStyle(el).filter);
  await page.mouse.move(5, 5);
  await sleep(450);
  const idleFilter = await page.$eval('.ps [data-era-id="xia"]', el => getComputedStyle(el).filter);
  check('12b hover 金描边不变、离开后回落', hoverFilter.includes('rgba(212, 175, 55, 0.4)') && !idleFilter.includes('rgba(212, 175, 55, 0.4)'),
    `hover=${hoverFilter.slice(0, 120)}…`);

  // 9) 旧键残留脏值 99 / abc：不再被读取，刷新走回长卷仍是第 1 页
  for (const dirty of ['99', 'abc']) {
    await page.evaluate(v => localStorage.setItem('wg-phase-index', v), dirty);
    await page.reload({ waitUntil: 'networkidle2' });
    const w = await walkToSelector(page);
    const p = await phaseOf(page);
    check(`9 旧键脏值 "${dirty}" 不再被读取，仍回第 1 页`, w.ok && p === 0, `phase=${p}`);
    await page.evaluate(() => localStorage.removeItem('wg-phase-index'));
  }

  // 10) FPS（静置采样，与基线同口径对比）
  const fpsFixed = await fpsSample(page);

  // 11) 390×844 无横向溢出＋五页几何采集＋截图
  await page.setViewport({ width: 390, height: 844 });
  await sleep(800);
  const geoFixed = [];
  let overflowMax = 0;
  for (let p = 0; p < 5; p++) {
    await gotoPhase(page, p);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    overflowMax = Math.max(overflowMax, ov);
    geoFixed.push(await slotGeometry(page));
  }
  await page.screenshot({ path: resolve(SHOT_DIR, 'phase-restore-mobile.png') });
  check('11a 390×844 五页均无横向溢出', overflowMax <= 0, `max(scrollWidth-innerWidth)=${overflowMax}px`);
  await page.setViewport({ width: 1440, height: 900 });
  await gotoPhase(page, 1);
  await page.screenshot({ path: resolve(SHOT_DIR, 'phase-restore-desktop.png') });

  // 13) 基线对比：五页纸片几何逐值相等＋FPS 同口径
  if (BASE_URL) {
    const bpage = await browser.newPage();
    const bbag = { pageErrors: [], consoleErrors: [], httpErrors: [] };
    watchErrors(bpage, bbag);
    await bpage.setViewport({ width: 390, height: 844 });
    await bpage.goto(BASE_URL, { waitUntil: 'networkidle2' });
    const bw = await walkToSelector(bpage);
    const geoBase = [];
    if (bw.ok) for (let p = 0; p < 5; p++) { await gotoPhase(bpage, p); geoBase.push(await slotGeometry(bpage)); }
    await bpage.screenshot({ path: resolve(SHOT_DIR, 'phase-restore-baseline-mobile.png') });
    const fpsBase = await fpsSample(bpage);
    const geoEqual = JSON.stringify(geoFixed) === JSON.stringify(geoBase);
    check('11b 五页纸片几何与修复前基线逐值相等', bw.ok && geoEqual,
      `slots=${geoFixed.flat().length} equal=${geoEqual} fps fixed=${fpsFixed} baseline=${fpsBase}`);
    check('10b FPS 无明显下降（对比基线）', fpsFixed >= fpsBase * 0.8, `fixed=${fpsFixed}fps baseline=${fpsBase}fps`);
    check('10c 基线侧零运行时错误', bbag.pageErrors.length === 0 && bbag.consoleErrors.length === 0,
      `pageErrors=${bbag.pageErrors.length} consoleErrors=${bbag.consoleErrors.length}`);
    await bpage.close();
  } else {
    say(`INFO  未提供基线 URL，跳过几何/FPS 对比；fixed fps=${fpsFixed}`);
  }

  check('10a 主应用零 pageerror / console error / HTTP≥400',
    bag.pageErrors.length === 0 && bag.consoleErrors.length === 0 && bag.httpErrors.length === 0,
    `pageErrors=${JSON.stringify(bag.pageErrors)} consoleErrors=${JSON.stringify(bag.consoleErrors)} http=${JSON.stringify(bag.httpErrors)}`);

  await page.close();
} finally {
  await browser.close();
  for (const c of children) c.kill();
  const passed = results.filter(r => r.ok).length;
  say(`\n${passed}/${results.length} PASS`);
  writeFileSync(LOG_PATH, logLines.join('\n') + '\n');
}
process.exit(results.every(r => r.ok) ? 0 : 1);