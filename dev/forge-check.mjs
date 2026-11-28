// 第十二卷 · 制器尚象验收（puppeteer-core + 本机 Chrome/Edge，仿 phase-restore-check.mjs）：
//   node dev/forge-check.mjs [url]     # 缺省自起 Vite 5199 + 本地后端 8000
// 断言：末页入口纸签（无框、26–28px 大字/细金线/毛边朱印/小字）→ 造物（空白净纸、形材纹 19 枚、
// 释义三行淡入、素面无纹样带、下一步灰→金）→ 题跋（来源/器名/落款草稿三行、三框自动错峰渐显、
// 灰金判定、隐藏/显示标注、落印锁稿）→ 落印后（款印/归卷/重新生成/合卷→旧卷终页；重新生成后
// 左下回「上一页」、合卷收起）→ 阅卷第 12 格三态（未定灰雾不可点/草稿可点/落印缩略图可点，不计入已阅）
// → 刷新持久化 → 390×844 竖版零横向溢出 → 全程零 pageerror/console error/HTTP≥400。
// 日志落 dev/logs/forge-check.log；截图落 dev/screenshots/forge-*.png。
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const URL_ = process.argv[2] ?? 'http://localhost:5199/';
// 导航一律自动带 ?guide=off 绕过新手引导；已有 query 时保留其余参数、不覆盖既有 guide
const withGuideOff = u => { const url = new URL(u); if (!url.searchParams.has('guide')) url.searchParams.set('guide', 'off'); return url.toString(); };
const NAV_URL = withGuideOff(URL_);
const SELF_START = !process.argv[2];
const SHOT_DIR = resolve(ROOT, 'dev/screenshots');
const LOG_PATH = resolve(ROOT, 'dev/logs/forge-check.log');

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

if (SELF_START) {
  if (!(await waitHttp('http://127.0.0.1:8000/functions/v1/app/health', 1))) {
    children.push(spawn(process.execPath, [resolve(ROOT, 'dev/local-server.mjs')], { cwd: ROOT, stdio: 'ignore' }));
    await waitHttp('http://127.0.0.1:8000/__inspect');
  }
  if (!(await waitHttp(URL_, 1))) {
    children.push(spawn(process.execPath, [resolve(ROOT, 'node_modules/vite/bin/vite.js'), '--port', '5199', '--strictPort'], { cwd: ROOT, stdio: 'ignore' }));
    if (!(await waitHttp(URL_))) throw new Error(`Vite 未能在 ${URL_} 就绪`);
  }
}

const browser = await puppeteer.launch({
  executablePath, headless: true,
  args: ['--no-first-run', '--disable-gpu', `--user-data-dir=${tmpdir()}/wg-forge-check`],
});

function watchErrors(page, bag) {
  page.on('pageerror', e => bag.pageErrors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') bag.consoleErrors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) bag.httpErrors.push(`${r.status()} ${r.url()}`); });
}

// 走完开场进长卷（同 phase-restore-check.mjs：story 需按住 ArrowRight）
async function walkToSelector(page, timeout = 90000) {
  const t0 = Date.now();
  let holding = false;
  const letGo = async () => { if (holding) { await page.keyboard.up('ArrowRight'); holding = false; } };
  while (Date.now() - t0 < timeout) {
    const st = await page.evaluate(() => ({
      lp: !!document.querySelector('.lp'),
      ps: !!document.querySelector('.ps'),
      st: !!document.querySelector('.st'),
      veilBtn: !!document.querySelector('.st-veil-btn'),
    }));
    if (st.ps) { await letGo(); await sleep(1400); return true; }
    if (st.veilBtn) { await letGo(); await page.click('.st-veil-btn'); }
    else if (st.st) { if (!holding) { await page.keyboard.down('ArrowRight'); holding = true; } }
    else { await letGo(); await page.keyboard.press('Space'); }
    await sleep(400);
  }
  await letGo();
  return false;
}

const phaseOf = page => page.$eval('.ps', el => Number(el.dataset.phase));
async function gotoPhase(page, target) {
  let cur = await phaseOf(page);
  while (cur !== target) {
    await page.click(cur < target ? '.ps [data-nav="next"]' : '.ps [data-nav="prev"]');
    await sleep(900);
    cur = await phaseOf(page);
  }
  await sleep(700);
}
const overflow = page => page.evaluate(() => ({
  sw: document.documentElement.scrollWidth, iw: window.innerWidth,
  sh: document.documentElement.scrollHeight, ih: window.innerHeight,
}));
const shot = (page, name) => page.screenshot({ path: resolve(SHOT_DIR, `forge-${name}.png`) });

try {
  const page = await browser.newPage();
  const bag = { pageErrors: [], consoleErrors: [], httpErrors: [] };
  watchErrors(page, bag);
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(NAV_URL, { waitUntil: 'networkidle2' });
  // 清场：第十二卷存档、长卷已阅、页码全部归零，保证断言确定性
  await page.evaluate(() => {
    localStorage.removeItem('wg-forge-v1');
    localStorage.removeItem('wg-scroll-visited');
    localStorage.removeItem('wg-phase-index');
  });
  await page.reload({ waitUntil: 'networkidle2' });

  check('0 开场走完进入长卷', await walkToSelector(page), 'walkToSelector');
  await gotoPhase(page, 4);

  // —— A 入口纸签 ——
  const entry = await page.evaluate(() => {
    const forge = document.querySelector('.ps [data-nav="forge"]');
    const next = document.querySelector('.ps [data-nav="next"]');
    const main = forge?.querySelector('.ps-forge-main');
    const sub = forge?.querySelector('.ps-forge-sub');
    const seal = forge?.querySelector('.ps-forge-seal');
    const navPrev = document.querySelector('.ps [data-nav="prev"]');
    return {
      hasForge: !!forge, hasNext: !!next,
      mainText: main?.textContent ?? '', subText: sub?.textContent ?? '', sealText: seal?.textContent ?? '',
      sealIsSvg: seal?.tagName.toLowerCase() === 'svg',
      forgeSize: main ? parseFloat(getComputedStyle(main).fontSize) : 0,
      navSize: navPrev ? parseFloat(getComputedStyle(navPrev).fontSize) : 0,
      tagBorder: getComputedStyle(forge?.querySelector('.ps-forge-tag') ?? document.body).borderTopWidth,
      aria: forge?.getAttribute('aria-label') ?? '',
    };
  });
  check('A1 末页右下为「落笔第十二卷」（无旧 next 按钮）', entry.hasForge && !entry.hasNext && entry.mainText === '落笔第十二卷', JSON.stringify(entry));
  check('A2 纸签要素齐：无框/26–28px 大字/SVG 毛边造印/小字', entry.sealText === '造' && entry.sealIsSvg && entry.subText === '以十一朝为材'
    && entry.forgeSize > entry.navSize && entry.forgeSize >= 26 && entry.forgeSize <= 28 && entry.tagBorder === '0px',
    `seal=${entry.sealText}(svg=${entry.sealIsSvg}) sub=${entry.subText} size ${entry.forgeSize}>${entry.navSize} border=${entry.tagBorder}`);
  await shot(page, 'a-entry');

  // —— B 造物 ——
  await page.click('.ps [data-nav="forge"]');
  await page.waitForSelector('.fg', { timeout: 10000 });
  await sleep(900);
  const craft0 = await page.evaluate(() => ({
    vesselPaths: document.querySelectorAll('.fg-art-wrap svg g path').length,
    nextDisabled: document.querySelector('.fg-btn--right')?.disabled,
    nextText: document.querySelector('.fg-btn--right')?.textContent.trim(),
    leftText: document.querySelector('.fg-btn--left')?.textContent.trim(),
    chips: document.querySelectorAll('.fg-chip').length,
    rows: [...document.querySelectorAll('.fg-row-label')].map(e => e.textContent),
    title: document.querySelector('.fg-title')?.textContent.trim(),
    titleSize: parseFloat(getComputedStyle(document.querySelector('.fg-title')).fontSize),
    subtitle: document.querySelector('.fg-subtitle')?.textContent.trim(),
    glossTexts: document.querySelectorAll('.fg-gloss-text').length,
    glossLineH: [...document.querySelectorAll('.fg-gloss-line')].map(e => Math.round(e.getBoundingClientRect().height)),
    shift: getComputedStyle(document.querySelector('.fg-right-inner')).marginLeft,
    combine: !!document.querySelector('.fg-combine'),
  }));
  check('B1 造物初始：净纸、19 枚（形6材6纹7）、释义全空但预留行高、标题＋副标、右栏左移48px、下一步灰禁、无合卷',
    craft0.vesselPaths === 0 && craft0.chips === 19 && craft0.rows.join('') === '形材纹'
    && craft0.title === '制器尚象' && craft0.titleSize >= 30 && craft0.titleSize <= 32
    && craft0.subtitle === '亲手制作一件属于你的器物'
    && craft0.glossTexts === 0 && craft0.glossLineH.every(h => h >= 50)
    && craft0.shift === '-48px' && craft0.nextDisabled && craft0.leftText === '上一页' && !craft0.combine,
    JSON.stringify(craft0));

  await page.click('.fg-chip[aria-label="形：长信灯"]');
  await sleep(700);
  const gloss1 = await page.evaluate(() => ({
    texts: [...document.querySelectorAll('.fg-gloss-text')].map(e => e.textContent),
    marks: document.querySelectorAll('.fg-gloss-mark').length,
  }));
  check('B1b 选一样只出一行释义（带朱点＋空心圈），余两行仍空', gloss1.texts.length === 1 && gloss1.texts[0].includes('长信宫灯') && gloss1.marks === 1, JSON.stringify(gloss1));
  await page.click('.fg-chip[aria-label="材：青铜"]');
  await sleep(600);
  await page.click('.fg-chip[aria-label="纹：云雷"]');
  await sleep(800);
  const craft1 = await page.evaluate(() => {
    const btn = document.querySelector('.fg-btn--right');
    return {
      vesselPaths: document.querySelectorAll('.fg-art-wrap svg path').length,
      bands: document.querySelectorAll('.fg-art g[opacity="0.5"] > g').length,
      ready: btn?.dataset.ready === '1', disabled: btn?.disabled,
      color: btn ? getComputedStyle(btn).color : '',
      artLabel: document.querySelector('.fg-art')?.getAttribute('aria-label') ?? '',
      glossTexts: document.querySelectorAll('.fg-gloss-text').length,
    };
  });
  check('B2 选形立即成形、云雷纹样带落槽、三样齐后下一步灰变低饱和金、释义三行齐',
    craft1.vesselPaths > 8 && craft1.bands >= 1 && craft1.ready && !craft1.disabled
    && craft1.color === 'rgb(197, 160, 89)' && craft1.artLabel.includes('长信灯') && craft1.glossTexts === 3,
    JSON.stringify(craft1));
  await shot(page, 'b-craft');

  // 素面特例：无纹样带
  await page.click('.fg-chip[aria-label="纹：素面"]');
  await sleep(700);
  const plainBands = await page.evaluate(() => document.querySelectorAll('.fg-art g[opacity="0.5"] > g').length);
  await page.click('.fg-chip[aria-label="纹：云雷"]');
  await sleep(700);
  const backBands = await page.evaluate(() => document.querySelectorAll('.fg-art g[opacity="0.5"] > g').length);
  check('B3 素面＝器身无纹样带，换回云雷恢复', plainBands === 0 && backBands >= 1, JSON.stringify({ plainBands, backBands }));

  // —— C 题跋 ——
  await page.click('.fg-btn--right');
  await sleep(1500); // 三框错峰渐显最长 0.25*2+0.45≈0.95s，留余量
  const colo0 = await page.evaluate(() => ({
    heads: [...document.querySelectorAll('.fg-tiga-head')].map(e => e.textContent),
    inputs: [...document.querySelectorAll('.fg-tiga-field input')].map(i => i.value),
    dots: document.querySelectorAll('.fg-annot-dot').length,
    dotIsButton: [...document.querySelectorAll('.fg-annot-dot')].some(e => e.tagName === 'BUTTON'),
    boxes: document.querySelectorAll('.fg-annot-box').length,
    polylines: document.querySelectorAll('.fg-annot-lines polyline').length,
    toggle: document.querySelector('.fg-annot-toggle')?.textContent.trim(),
    sealBtn: document.querySelector('.fg-btn--right')?.textContent.trim(),
    leftBtn: document.querySelector('.fg-btn--left')?.textContent.trim(),
    combine: !!document.querySelector('.fg-combine'),
    cap: document.querySelector('.fg-colophon-cap')?.textContent.trim(),
  }));
  check('C1 首进生成草稿三行（来源/器名/落款），来源＝材取→形摹→纹拟',
    colo0.heads.join('') === '来源器名落款' && colo0.inputs.length === 3
    && colo0.inputs[0] === '材取商·青铜爵（未阅），形摹汉·长信宫灯（未阅），纹拟商·后母戊鼎（未阅）'
    && colo0.inputs[1] === '青铜·云雷·长信灯' && colo0.inputs[2] === '丙午冬，阅卷人记' && colo0.cap === '卷尾题跋',
    JSON.stringify(colo0.inputs));
  check('C2 进题跋三框自动渐显：三点（非按钮）三框三折线、右上「隐藏标注」、右下「落印」、左下「上一页」、无合卷',
    colo0.dots === 3 && !colo0.dotIsButton && colo0.boxes === 3 && colo0.polylines === 3
    && colo0.toggle === '隐藏标注' && colo0.sealBtn === '落印' && colo0.leftBtn === '上一页' && !colo0.combine,
    JSON.stringify(colo0));

  const colo1 = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.fg-annot-box')];
    const line = document.querySelector('.fg-annot-lines polyline');
    const box = boxes[0];
    return {
      texts: boxes.map(b => b.querySelector('.fg-annot-src')?.textContent ?? ''),
      srcColor: box ? getComputedStyle(box.querySelector('.fg-annot-src')).color : '',
      bg: box ? getComputedStyle(box).backgroundColor : '',
      border: box ? getComputedStyle(box).borderTopWidth : '',
      radius: box ? getComputedStyle(box).borderTopLeftRadius : '',
      shadow: box ? getComputedStyle(box).boxShadow : '',
      lineStroke: line ? line.getAttribute('stroke') : '',
      notes: document.querySelectorAll('.fg-annot-note').length,
    };
  });
  check('C3 框未阅灰 #8C8A82、无底色/1px 淡墨边/0 圆角/无阴影、折线同灰', colo1.srcColor === 'rgb(140, 138, 130)' && colo1.bg === 'rgba(0, 0, 0, 0)' && colo1.border === '1px' && colo1.radius === '0px' && colo1.shadow === 'none' && colo1.lineStroke === '#8C8A82', JSON.stringify(colo1));
  check('C4 框内来源含（未阅）＋短注三条', colo1.texts.every(t => t.includes('（未阅）')) && colo1.notes === 3, JSON.stringify(colo1.texts));

  // 已阅判定：把商汉写入 visited，重进题跋看淡金
  await page.evaluate(() => localStorage.setItem('wg-scroll-visited', JSON.stringify({ shang: '2026-11-24T00:00:00.000Z', han: '2026-11-24T00:00:00.000Z' })));
  await page.reload({ waitUntil: 'networkidle2' });
  await walkToSelector(page);
  await gotoPhase(page, 4);
  await page.click('.ps [data-nav="forge"]');
  await page.waitForSelector('.fg', { timeout: 10000 });
  await sleep(900);
  // 存档里 sealed 尚空、choices 齐 → 入口落造物；点下一步回题跋验金
  await page.click('.fg-btn--right');
  await sleep(1400);
  const colo2 = await page.evaluate(() => {
    const box = document.querySelector('.fg-annot-box--shape'); // 形=长信灯 → 汉·长信宫灯 已阅
    const src = box?.querySelector('.fg-annot-src');
    const line = document.querySelector('.fg-annot-lines polyline');
    return { text: src?.textContent ?? '', color: src ? getComputedStyle(src).color : '', stroke: line?.getAttribute('stroke') ?? '' };
  });
  check('C5 已阅出处淡金 #C5A059、无（未阅）尾缀', colo2.color === 'rgb(197, 160, 89)' && colo2.text.includes('汉·长信宫灯') && !colo2.text.includes('未阅') && colo2.stroke === '#C5A059', JSON.stringify(colo2));

  // 隐藏/显示标注
  await page.click('.fg-annot-toggle');
  await sleep(300);
  const hid = await page.evaluate(() => ({ dots: document.querySelectorAll('.fg-annot-dot').length, boxes: document.querySelectorAll('.fg-annot-box').length, toggle: document.querySelector('.fg-annot-toggle')?.textContent.trim() }));
  await page.click('.fg-annot-toggle');
  await sleep(1400);
  const shown = await page.evaluate(() => ({ dots: document.querySelectorAll('.fg-annot-dot').length, boxes: document.querySelectorAll('.fg-annot-box').length }));
  check('C6 隐藏标注收起全部点/框，显示恢复三框自动渐显', hid.dots === 0 && hid.boxes === 0 && hid.toggle === '显示标注' && shown.dots === 3 && shown.boxes === 3, JSON.stringify({ hid, shown }));

  // 空行禁落印
  await page.evaluate(() => {
    const input = document.querySelectorAll('.fg-tiga-field input')[1];
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, '   ');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(300);
  const emptyOff = await page.evaluate(() => document.querySelector('.fg-btn--right').disabled);
  await page.evaluate(() => {
    const input = document.querySelectorAll('.fg-tiga-field input')[1];
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, '青铜·云雷·长信灯');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(300);
  const emptyOn = await page.evaluate(() => ({ dis: document.querySelector('.fg-btn--right').disabled, ready: document.querySelector('.fg-btn--right').dataset.ready === '1' }));
  check('C7 三行有一行为空即禁落印，补齐恢复', emptyOff === true && emptyOn.dis === false && emptyOn.ready === true, JSON.stringify({ emptyOff, emptyOn }));

  // 上一页回造物：三样保留、草稿清空；再下一步重新生成
  await page.click('.fg-btn--left');
  await sleep(800);
  const backCraft = await page.evaluate(() => ({
    on: document.querySelectorAll('.fg-chip[data-on]').length,
    draft: JSON.parse(localStorage.getItem('wg-forge-v1') ?? '{}').draft ?? null,
  }));
  await page.click('.fg-btn--right');
  await sleep(800);
  const reDraft = await page.evaluate(() => [...document.querySelectorAll('.fg-tiga-field input')].map(i => i.value));
  check('C8 题跋上一页回造物：三样保留、草稿清空；下一步重新生成', backCraft.on === 3 && backCraft.draft === null && reDraft[1] === '青铜·云雷·长信灯', JSON.stringify({ backCraft, reDraft }));

  // —— D 落印 ——
  await page.click('.fg-btn--right');
  await sleep(1100);
  const sealed = await page.evaluate(() => {
    const rec = JSON.parse(localStorage.getItem('wg-forge-v1') ?? '{}');
    const sealTexts = [...document.querySelectorAll('.fg-seal text')].map(t => t.textContent).join('');
    return {
      locked: document.querySelectorAll('.fg-tiga-line--locked').length,
      inputs: document.querySelectorAll('.fg-tiga-field input').length,
      sealTexts,
      left: document.querySelector('.fg-btn--left')?.textContent.trim(),
      right: document.querySelector('.fg-btn--right')?.textContent.trim(),
      combine: document.querySelector('.fg-combine')?.textContent.trim() ?? null,
      recName: rec.sealed?.name, recSeal: rec.sealed?.seal, hasDraft: rec.draft ?? null, createdAt: !!rec.createdAt,
    };
  });
  check('D1 落印：锁稿只读、图样右下两字竖排款印「长信」', sealed.locked === 3 && sealed.inputs === 0 && sealed.sealTexts === '长信', JSON.stringify(sealed));
  check('D2 落印后四隅：左下归卷、右下重新生成、屏右下合卷＋细金线', sealed.left === '归卷' && sealed.right === '重新生成' && sealed.combine === '合卷', JSON.stringify(sealed));
  check('D3 存档 sealed/name/seal/createdAt 齐', sealed.recName === '青铜·云雷·长信灯' && sealed.recSeal === '长信' && sealed.hasDraft === null && sealed.createdAt, JSON.stringify(sealed));
  await shot(page, 'd-sealed');

  // —— E 重新生成 / 合卷 / 归卷 ——
  await page.click('.fg-btn--right'); // 重新生成 → 回造物再编辑
  await sleep(1100);
  const regen = await page.evaluate(() => ({
    on: document.querySelectorAll('.fg-chip[data-on]').length,
    left: document.querySelector('.fg-btn--left')?.textContent.trim(),
    combine: !!document.querySelector('.fg-combine'),
    recSealed: !!JSON.parse(localStorage.getItem('wg-forge-v1') ?? '{}').sealed,
  }));
  check('E1 重新生成回造物：三样保留、旧版存档仍在；未锁稿左下「上一页」、合卷收起（状态修复）',
    regen.on === 3 && regen.left === '上一页' && !regen.combine && regen.recSealed, JSON.stringify(regen));
  await page.click('.fg-btn--right'); // 下一步 → 题跋新草稿（仍非锁稿）
  await sleep(900);
  const reColo = await page.evaluate(() => ({
    inputs: document.querySelectorAll('.fg-tiga-field input').length,
    left: document.querySelector('.fg-btn--left')?.textContent.trim(),
    combine: !!document.querySelector('.fg-combine'),
  }));
  check('E1b 新草稿题跋仍可改：左下「上一页」、无合卷', reColo.inputs === 3 && reColo.left === '上一页' && !reColo.combine, JSON.stringify(reColo));
  await page.click('.fg-btn--right'); // 再落印 → 锁稿，合卷出现
  await sleep(1100);
  await page.click('.fg-combine'); // 合卷 → 旧 FuturePage
  await page.waitForSelector('.fp', { timeout: 10000 });
  await sleep(900);
  const fp = await page.evaluate(() => ({ title: document.querySelector('.fp-title')?.textContent.trim(), back: !!document.querySelector('.fp-back') }));
  check('E2 合卷进入旧卷终页（内容不动）', fp.title === '卷终' && fp.back, JSON.stringify(fp));
  await page.click('.fp-back'); // 归卷回长卷
  await page.waitForSelector('.ps', { timeout: 10000 });
  await sleep(900);
  const backPhase = await phaseOf(page);
  check('E3 卷终归卷回明清页', backPhase === 4, `phase=${backPhase}`);

  // —— F 阅卷第 12 格 ——
  await page.click('.ps-open');
  await page.waitForSelector('.sp', { timeout: 10000 });
  await sleep(900);
  const cell1 = await page.evaluate(() => {
    const cell = document.querySelector('.sp-forge-cell');
    const r11 = document.querySelector('.sp-cell:not(.sp-forge-cell)')?.getBoundingClientRect();
    const r12 = cell?.getBoundingClientRect();
    return {
      state: cell?.dataset.forge, disabled: cell?.disabled,
      thumb: !!cell?.querySelector('.sp-forge-thumb .fg-art'),
      seal: [...(cell?.querySelectorAll('.fg-seal text') ?? [])].map(t => t.textContent).join(''),
      count: document.querySelector('.sp-count')?.textContent.trim(),
      sameW: r11 && r12 ? Math.abs(r11.width - r12.width) < 1 : false,
      sameH: r11 && r12 ? Math.abs(r11.height - r12.height) < 1 : false,
      hasLine: !!document.querySelector('.sp-forge') && getComputedStyle(document.querySelector('.sp-forge'), '::before').height === '1px',
      below: r11 && r12 ? r12.top > r11.bottom : false,
    };
  });
  check('F1 第 12 格已落印态：缩略图＋两字款印、与 11 格同大、在金线之下', cell1.state === 'sealed' && cell1.thumb && cell1.seal === '长信' && cell1.sameW && cell1.sameH && cell1.below && cell1.hasLine, JSON.stringify(cell1));
  const band1 = await page.evaluate(() => {
    const band = document.querySelector('.sp-band');
    const forge = document.querySelector('.sp-forge');
    const cell = document.querySelector('.sp-forge-cell');
    const line = getComputedStyle(forge, '::before');
    const b = band.getBoundingClientRect(), f = forge.getBoundingClientRect(), c = cell.getBoundingClientRect();
    const cellsBottom = Math.max(...[...document.querySelectorAll('.sp-cell:not(.sp-forge-cell)')].map(e => e.getBoundingClientRect().bottom));
    return {
      bandW: Math.round(b.width), forgeW: Math.round(f.width), lineW: Math.round(parseFloat(line.width)),
      cellCenter: Math.round(c.left + c.width / 2), bandCenter: Math.round(b.left + b.width / 2),
      gap: Math.round(c.top - cellsBottom),
    };
  });
  check('F1b 金线与横带同宽、第 12 格居横带正中、与 11 格间距 56–72px',
    Math.abs(band1.lineW - band1.forgeW) < 2 && Math.abs(band1.forgeW - band1.bandW) < 2
    && Math.abs(band1.cellCenter - band1.bandCenter) < 2 && band1.gap >= 56 && band1.gap <= 72,
    JSON.stringify(band1));
  check('F2 不计入已阅（长卷只阅商汉两朝 → 二/十一）', cell1.count === '已阅 二 / 十一', cell1.count);
  await shot(page, 'f-scroll-sealed');

  await page.click('.sp-forge-cell');
  await page.waitForSelector('.fg', { timeout: 10000 });
  await sleep(900);
  const jump = await page.evaluate(() => ({
    locked: document.querySelectorAll('.fg-tiga-line--locked').length,
    right: document.querySelector('.fg-btn--right')?.textContent.trim(),
  }));
  check('F3 点第 12 格回题跋页（只读、可重新生成）', jump.locked === 3 && jump.right === '重新生成', JSON.stringify(jump));
  await page.click('.fg-btn--left'); // 归卷
  await page.waitForSelector('.ps', { timeout: 10000 });
  await sleep(800);

  // 草稿态：只留 choices（新模型 pattern 字段）
  await page.evaluate(() => localStorage.setItem('wg-forge-v1', JSON.stringify({ choices: { shape: 'ding', material: null, pattern: null }, draft: null, sealed: null, createdAt: '2026-11-24T00:00:00.000Z' })));
  await page.click('.ps-open');
  await page.waitForSelector('.sp', { timeout: 10000 });
  await sleep(700);
  const cell2 = await page.evaluate(() => {
    const cell = document.querySelector('.sp-forge-cell');
    return { state: cell?.dataset.forge, disabled: cell?.disabled, undone: cell?.querySelector('.sp-forge-undone')?.textContent.trim(), fog: !!cell?.querySelector('.sp-forge-fog') };
  });
  await page.click('.sp-forge-cell');
  await page.waitForSelector('.fg', { timeout: 10000 });
  await sleep(800);
  const cell2jump = await page.evaluate(() => ({ craft: !!document.querySelector('.fg-rows'), on: document.querySelectorAll('.fg-chip[data-on]').length }));
  check('F4 草稿态：视觉仍「未定」、可点回造物且旧选择保留', cell2.state === 'draft' && !cell2.disabled && cell2.undone === '未定' && cell2.fog && cell2jump.craft && cell2jump.on === 1, JSON.stringify({ cell2, cell2jump }));
  await page.click('.fg-btn--left');
  await page.waitForSelector('.ps', { timeout: 10000 });
  await sleep(800);

  // 未开始态
  await page.evaluate(() => localStorage.removeItem('wg-forge-v1'));
  await page.click('.ps-open');
  await page.waitForSelector('.sp', { timeout: 10000 });
  await sleep(700);
  const cell3 = await page.evaluate(() => {
    const cell = document.querySelector('.sp-forge-cell');
    return { state: cell?.dataset.forge, disabled: cell?.disabled, undone: cell?.querySelector('.sp-forge-undone')?.textContent.trim() };
  });
  check('F5 未开始态：「未定」朱印＋灰雾、不可点', cell3.state === 'none' && cell3.disabled === true && cell3.undone === '未定', JSON.stringify(cell3));

  // —— G 持久化：落印后刷新不丢 ——
  await page.evaluate(() => localStorage.setItem('wg-forge-v1', JSON.stringify({
    choices: { shape: 'deng', material: 'qingtong', pattern: 'yunlei' },
    draft: null,
    sealed: {
      name: '青铜·云雷·长信灯',
      tiga: ['材取商·青铜爵，形摹汉·长信宫灯，纹拟商·后母戊鼎', '青铜·云雷·长信灯', '丙午冬，阅卷人记'],
      seal: '长信', sealedAt: '2026-11-24T00:00:00.000Z',
    },
    createdAt: '2026-11-24T00:00:00.000Z',
  })));
  await page.reload({ waitUntil: 'networkidle2' });
  await walkToSelector(page);
  await gotoPhase(page, 4);
  await page.click('.ps [data-nav="forge"]');
  await page.waitForSelector('.fg', { timeout: 10000 });
  await sleep(1000);
  const persist = await page.evaluate(() => ({
    locked: document.querySelectorAll('.fg-tiga-line--locked').length,
    seal: [...document.querySelectorAll('.fg-seal text')].map(t => t.textContent).join(''),
    combine: !!document.querySelector('.fg-combine'),
  }));
  check('G1 刷新后落印状态不丢：直接回只读题跋＋款印＋合卷', persist.locked === 3 && persist.seal === '长信' && persist.combine, JSON.stringify(persist));
  await shot(page, 'g-persist');

  // —— H 桌面回归：前 11 朝流程不回归（进周展馆再返；商汉已写入 visited，用未阅的周验 flash） ——
  await page.click('.fg-btn--left'); // 归卷
  await page.waitForSelector('.ps', { timeout: 10000 });
  await sleep(800);
  await gotoPhase(page, 0);
  await page.click('.ps [data-era-id="zhou"]');
  await page.waitForSelector('.wg-app', { timeout: 15000 });
  await sleep(800);
  await page.click('.wg-back');
  await page.waitForSelector('.ps', { timeout: 15000 });
  await sleep(800);
  const reg = await page.evaluate(() => ({ phase: Number(document.querySelector('.ps')?.dataset.phase), flash: document.querySelector('.ps [data-era-id="zhou"]')?.dataset.flash ?? null }));
  check('H1 前 11 朝流程回归：进周展馆→返→停夏商周页＋淡亮', reg.phase === 0 && reg.flash === '1', JSON.stringify(reg));

  check('I1 桌面全程零 pageerror/console error/HTTP≥400', bag.pageErrors.length === 0 && bag.consoleErrors.length === 0 && bag.httpErrors.length === 0,
    JSON.stringify({ pageErrors: bag.pageErrors, consoleErrors: bag.consoleErrors, httpErrors: bag.httpErrors }));

  // —— J 手机 390×844 ——
  await page.close();
  const m = await browser.newPage();
  const mbag = { pageErrors: [], consoleErrors: [], httpErrors: [] };
  watchErrors(m, mbag);
  await m.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await m.goto(NAV_URL, { waitUntil: 'networkidle2' });
  await m.evaluate(() => {
    localStorage.removeItem('wg-forge-v1');
    localStorage.removeItem('wg-phase-index');
  });
  await m.reload({ waitUntil: 'networkidle2' });
  check('J0 手机开场走完进入长卷', await walkToSelector(m), 'walkToSelector');
  await gotoPhase(m, 4);
  let ov = await overflow(m);
  check('J1 末页 390×844 无横向溢出', ov.sw <= ov.iw, JSON.stringify(ov));
  await m.click('.ps [data-nav="forge"]');
  await m.waitForSelector('.fg', { timeout: 10000 });
  await sleep(1000);
  const mLayout = await m.evaluate(() => {
    const l = document.querySelector('.fg-left').getBoundingClientRect();
    const r = document.querySelector('.fg-right').getBoundingClientRect();
    return { vertical: l.top < r.top && Math.abs(l.left - r.left) < 2, lw: l.width, rw: r.width };
  });
  ov = await overflow(m);
  check('J2 手机纸竖版：图样在上、选项在下、零横向溢出', mLayout.vertical && ov.sw <= ov.iw, JSON.stringify({ mLayout, ov }));
  await m.click('.fg-chip[aria-label="形：三足鼎"]');
  await sleep(500);
  await m.click('.fg-chip[aria-label="材：金"]');
  await sleep(500);
  await m.click('.fg-chip[aria-label="纹：缠枝"]');
  await sleep(600);
  const chipDiag = await m.evaluate(() => {
    const sel = ['形：三足鼎', '材：金', '纹：缠枝'];
    const hits = sel.map((a) => {
      const el = document.querySelector(`.fg-chip[aria-label="${a}"]`);
      if (!el) return { a, found: false };
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { a, found: true, on: el.dataset.on === '1', rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], topTag: top?.tagName };
    });
    return {
      hits,
      onCount: document.querySelectorAll('.fg-chip[data-on]').length,
      nextDisabled: document.querySelector('.fg-btn--right')?.disabled,
      nextText: document.querySelector('.fg-btn--right')?.textContent.trim(),
      geo: {
        arts: [...document.querySelectorAll('.fg-art')].map(s => { const r = s.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), Math.round(r.left), Math.round(r.right)]; }),
        left: (() => { const r = document.querySelector('.fg-left').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; })(),
      },
    };
  });
  ov = await overflow(m);
  const artFits = chipDiag.geo.arts.every(([, b]) => b <= chipDiag.geo.left[1] + 1);
  check('J3 手机选料三栏可点、仍零横向溢出、图样不溢出图样区', ov.sw <= ov.iw && chipDiag.onCount === 3 && chipDiag.nextDisabled === false && artFits, JSON.stringify({ ov, chipDiag }));
  await m.click('.fg-btn--right'); // 下一步
  await sleep(1200);
  const mColo = await m.evaluate(() => ({ inputs: document.querySelectorAll('.fg-tiga-field input').length, name: document.querySelectorAll('.fg-tiga-field input')[1]?.value }));
  await m.click('.fg-btn--right'); // 落印
  await sleep(1100);
  const mSeal = await m.evaluate(() => ({
    locked: document.querySelectorAll('.fg-tiga-line--locked').length,
    seal: [...document.querySelectorAll('.fg-seal text')].map(t => t.textContent).join(''),
    combine: !!document.querySelector('.fg-combine'),
  }));
  ov = await overflow(m);
  check('J4 手机走完整流程：草稿→落印「三足」→合卷出现、零横向溢出', mColo.inputs === 3 && mColo.name === '金·缠枝·三足鼎' && mSeal.locked === 3 && mSeal.seal === '三足' && mSeal.combine && ov.sw <= ov.iw, JSON.stringify({ mColo, mSeal, ov }));
  await shot(m, 'j-mobile-sealed');

  // 手机阅卷页
  await m.click('.fg-btn--left'); // 归卷
  await m.waitForSelector('.ps', { timeout: 10000 });
  await sleep(800);
  await m.click('.ps-open');
  await m.waitForSelector('.sp', { timeout: 10000 });
  await sleep(900);
  const mScroll = await m.evaluate(() => ({
    state: document.querySelector('.sp-forge-cell')?.dataset.forge,
    thumb: !!document.querySelector('.sp-forge-thumb .fg-art'),
  }));
  ov = await overflow(m);
  check('J5 手机阅卷页：第 12 格缩略图可见、文档零横向溢出（长卷自身内滚不计）', mScroll.state === 'sealed' && mScroll.thumb && ov.sw <= ov.iw, JSON.stringify({ mScroll, ov }));
  await shot(m, 'j-mobile-scroll');

  check('J6 手机全程零 pageerror/console error/HTTP≥400', mbag.pageErrors.length === 0 && mbag.consoleErrors.length === 0 && mbag.httpErrors.length === 0,
    JSON.stringify({ pageErrors: mbag.pageErrors, consoleErrors: mbag.consoleErrors, httpErrors: mbag.httpErrors }));

  const failed = results.filter(r => !r.ok);
  say(`\n══ ${results.length - failed.length}/${results.length} PASS ══`);
  writeFileSync(LOG_PATH, logLines.join('\n'), 'utf8');
  await browser.close();
  for (const c of children) c.kill();
  process.exit(failed.length ? 1 : 0);
} catch (err) {
  say(`\nEXCEPTION: ${err?.stack ?? err}`);
  writeFileSync(LOG_PATH, logLines.join('\n'), 'utf8');
  await browser.close().catch(() => {});
  for (const c of children) c.kill();
  process.exit(2);
}