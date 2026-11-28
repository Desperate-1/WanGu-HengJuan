// 朝代背景「搬进页面看效果」的实拍校验（不改源码，只在浏览器里临时注入一段 background 样式）：
//   node dev/dynasty-bg-check.mjs                 # 自起 Vite(5199) 与 local-server(8000 空闲时)，跑完自清
//   node dev/dynasty-bg-check.mjs <url>           # 指向已起的 npm run dev
//
// 做的事：对 5 个朝代各走一遍 开场帘幕 → 文字过场 → 剧情过场 → 朝代立体书 → 展馆，
// 再对 4 档色调（原图/暖纹/陈纸/旧绢）各截一张，落 assets/dynasty-bg/preview/page-<era>--<level>.jpg。
// 注入的一条样式：.wg-app[data-wg-bg] 的背景图 + cover + 居中；图走 data URI（预览小图），
// 不动任何组件、CSS 文件，也不碰构建产物。
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SELF_HOST = !process.argv[2];
const PORT = 5199;
const URL_ = process.argv[2] ?? `http://localhost:${PORT}/`;
const PKG = resolve(ROOT, 'assets/dynasty-bg');
const SHOT_DIR = resolve(PKG, 'preview');
const LOG_PATH = resolve(PKG, 'preview/dynasty-bg-check.log');
const SRC_DIR = resolve(PKG, 'preview/small');

// [朝代 id, 立体书页码, 文件名键, 中文名]
const ERAS = [
  ['xia', 0, 'xia-shang-zhou', '夏商周'], ['qin', 1, 'qin-han', '秦汉'], ['sui', 2, 'sui-tang', '隋唐'],
  ['song', 3, 'song-yuan', '宋元'], ['ming', 4, 'ming-qing', '明清'],
];
const LEVELS = JSON.parse(readFileSync(resolve(PKG, 'toned/ladder.json'), 'utf8')).map(x => x.id);

const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = [];
const say = s => { console.log(s); log.push(s); };

const dataUri = (key, level) =>
  `data:image/jpeg;base64,${readFileSync(resolve(SRC_DIR, `${key}--${level}.jpg`)).toString('base64')}`;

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

const browser = await puppeteer.launch({
  executablePath, headless: true,
  args: ['--no-first-run', '--disable-gpu', `--user-data-dir=${tmpdir()}/wg-dynasty-bg`],
});

const pageErrors = [], http404 = [];
let shots = 0;
try {
  const page = await browser.newPage();
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));
  page.on('response', r => { if (r.status() === 404) http404.push(r.url()); });
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  for (const [era, phase, key, cn] of ERAS) {
    // 页码不再持久化：每次从开场走到长卷（第 1 页），再点 next 翻到目标阶段（照 phase-restore-check 的 gotoPhase 写法）
    await page.goto(URL_, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.lp', { timeout: 15000 });

    const trace = [];
    for (let i = 0; i < 60; i++) {
      if (await page.evaluate(() => !!document.querySelector('.ps'))) break;
      trace.push(await page.evaluate(() => ({
        lp: !!document.querySelector('.lp'), sl: !!document.querySelector('.sl'), st: !!document.querySelector('.st'),
        veil: !!document.querySelector('.st-veil-btn'), ps: !!document.querySelector('.ps'),
        pieces: document.querySelectorAll('.ps-piece--building').length,
        body: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 40),
      })));
      await page.evaluate(() => {
        document.querySelector('.lp')?.click();
        if (document.querySelector('.sl')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' }));
        if (document.querySelector('.st')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
        document.querySelector('.st-veil-btn')?.click();
      });
      await sleep(400);
    }
    if (!await page.evaluate(() => !!document.querySelector('.ps'))) {
      throw new Error(`${cn}：没能进入长卷（.ps 未渲染）；最后三帧 ${JSON.stringify(trace.slice(-3))}`);
    }
    let cur = await page.evaluate(() => Number(document.querySelector('.ps').dataset.phase));
    while (cur !== phase) {
      await page.click(`.ps [data-nav="${phase > cur ? 'next' : 'prev'}"]`);
      await sleep(1000);
      cur = await page.evaluate(() => Number(document.querySelector('.ps').dataset.phase));
    }
    await sleep(900);
    for (let i = 0; i < 30; i++) {
      if (await page.evaluate(() => !!document.querySelector('.wg-orb'))) break;
      await page.evaluate((want) => {
        document.querySelector(`.ps-piece--building[data-era-id="${want}"]`)?.click();
      }, era);
      await sleep(400);
    }
    if (!await page.evaluate(() => !!document.querySelector('.wg-orb'))) {
      throw new Error(`${cn}：没能进入展馆（.wg-orb 未渲染）`);
    }
    await sleep(1400);
    const eraName = await page.evaluate(() => document.querySelector('.wg-era-name')?.textContent ?? '?');

    // 四档图一次性注入（data URI），之后只切 data-wg-bg 属性换图，避免反复改样式表
    await page.evaluate((uris) => {
      let el = document.getElementById('wg-dynasty-bg');
      if (!el) { el = document.createElement('style'); el.id = 'wg-dynasty-bg'; document.head.appendChild(el); }
      el.textContent = Object.entries(uris).map(([lvl, uri]) =>
        `.wg-app[data-wg-bg="${lvl}"]{background-image:url("${uri}");background-size:cover;background-position:center;background-repeat:no-repeat;}`,
      ).join('\n');
      document.querySelector('.wg-app').dataset.wgBg = Object.keys(uris)[0];
    }, Object.fromEntries(LEVELS.map(l => [l, dataUri(key, l)])));

    for (const level of LEVELS) {
      await page.evaluate((lvl) => { document.querySelector('.wg-app').dataset.wgBg = lvl; }, level);
      await sleep(450);
      const file = resolve(SHOT_DIR, `page-${era}--${level}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
      shots++;
    }
    // 一张 1920×1080 的推荐档实拍，用来看 16:9 裁切后的构图
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    await page.evaluate((lvl) => { document.querySelector('.wg-app').dataset.wgBg = lvl; }, LEVELS[2]);
    await sleep(700);
    await page.screenshot({ path: resolve(SHOT_DIR, `page-${era}--${LEVELS[2]}-1920.jpg`), type: 'jpeg', quality: 88 });
    shots++;
    // 竖屏 390×844：cover 会把画面横向裁到只剩中缝，用来验证「留白」是否真的留住了。
    // 只改宽高（不传 isMobile/hasTouch——那会让 puppeteer 重载页面，直接掉回开场页）。
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
    await sleep(600);
    await page.screenshot({ path: resolve(SHOT_DIR, `page-${era}--${LEVELS[2]}-390.jpg`), type: 'jpeg', quality: 88 });
    shots++;
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    say(`${cn} ${eraName}：已出图（4 档 + 1920 版）`);
  }
} finally {
  await browser.close();
  for (const c of children) c.kill();
  const ok = pageErrors.length === 0 && http404.length === 0;
  say(`\n截图 ${shots} 张 → ${SHOT_DIR}`);
  say(`控制台未捕获错误 ${pageErrors.length} 条${pageErrors.length ? '：' + pageErrors.join(' | ') : ''}`);
  say(`资源 404 ${http404.length} 条${http404.length ? '：' + http404.join(' | ') : ''}`);
  say(ok ? '结论：页面渲染通过（无报错、无 404）' : '结论：有报错/404，需排查');
  writeFileSync(LOG_PATH, log.join('\n') + '\n', 'utf8');
  if (!ok) process.exitCode = 1;
}
