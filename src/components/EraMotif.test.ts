import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import EraMotif, { hasEraMotif } from './EraMotif';

const render = (eraId: string) => renderToStaticMarkup(createElement(EraMotif, { eraId }));
const MOTIFS = ['xia', 'shang', 'zhou'] as const;
const OTHERS = ['qin', 'han', 'sui', 'tang', 'song', 'yuan', 'ming', 'qing', '', 'unknown'];

type El = { tag: string; attrs: Record<string, string> };

const elements = (html: string): El[] =>
  [...html.matchAll(/<(polygon|path|rect|circle)\b([^>]*?)\/?>/g)].map((m) => {
    const attrs: Record<string, string> = {};
    for (const a of m[2].matchAll(/([\w-]+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    return { tag: m[1], attrs };
  });

const nums = (s: string): number[] => (s.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

const polyPts = (el: El): Array<[number, number]> =>
  el.attrs.points.trim().split(/\s+/).map((p) => p.split(',').map(Number) as [number, number]);

const absPathPts = (d: string): Array<[number, number]> =>
  [...d.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

const fullOpacity = (els: El[]) => els.filter((e) => e.attrs.opacity === undefined);
const soft = (els: El[]) => els.filter((e) => e.attrs.opacity === '0.45');

const minY = (e: El): number => {
  if (e.tag === 'polygon') return Math.min(...polyPts(e).map(([, y]) => y));
  if (e.tag === 'rect') return Number(e.attrs.y);
  if (e.tag === 'circle') return Number(e.attrs.cy) - Number(e.attrs.r);
  return Math.min(...absPathPts(e.attrs.d).map(([, y]) => y));
};

const hasBleed = (e: El): boolean => {
  if (e.tag === 'polygon')
    return polyPts(e).some(([x, y]) => x < 0 || x > 300 || y < 0 || y > 300);
  if (e.tag === 'rect') {
    const x = Number(e.attrs.x);
    const y = Number(e.attrs.y);
    return (
      x < 0 ||
      y < 0 ||
      x + Number(e.attrs.width) > 300 ||
      y + Number(e.attrs.height) > 300
    );
  }
  if (e.tag === 'circle') {
    const cx = Number(e.attrs.cx);
    const cy = Number(e.attrs.cy);
    const r = Number(e.attrs.r);
    return cx - r < 0 || cy - r < 0 || cx + r > 300 || cy + r > 300;
  }
  return absPathPts(e.attrs.d).some(([x, y]) => x < 0 || x > 300 || y < 0 || y > 300);
};

describe('EraMotif 卡面 v3（基元构成＋剪影线索 夏商周）', () => {
  it.each(MOTIFS)('%s 渲染统一 viewBox 300×300 的单枚 SVG（图文咬合、底部对齐 slice）', (id) => {
    const html = render(id);
    expect(html).toContain('viewBox="0 0 300 300"');
    expect(html).toContain('preserveAspectRatio="xMidYMax slice"');
    expect(html).toContain('fill="currentColor"');
    expect(html.match(/<svg/g)).toHaveLength(1);
  });

  it.each(MOTIFS)('%s 纯平涂硬边：无描边/渐变/滤镜/纹理，fill 仅 currentColor 或纸色', (id) => {
    const html = render(id);
    expect(html).not.toContain('stroke');
    expect(html).not.toContain('gradient');
    expect(html).not.toContain('filter');
    expect(html).not.toContain('url(');
    expect(html).not.toContain('pattern');
    expect(html).not.toContain('blur');
    for (const e of elements(html)) {
      const f = e.attrs.fill;
      if (f !== undefined) expect(['currentColor', 'var(--paper)']).toContain(f);
    }
  });

  it.each(MOTIFS)('%s 色阶只有两档：柔档全为 0.45，100% 档不写 opacity', (id) => {
    const els = elements(render(id));
    const ops = els.map((e) => e.attrs.opacity).filter((o) => o !== undefined);
    expect(ops.length).toBeGreaterThan(0);
    for (const o of ops) expect(o).toBe('0.45');
    expect(fullOpacity(els).length).toBeGreaterThan(0);
  });

  it.each(MOTIFS)('%s 只产出六种基元的图元标签（svg/g/polygon/path/rect/circle）', (id) => {
    const tags = new Set([...render(id).matchAll(/<([a-zA-Z]+)\b/g)].map((m) => m[1]));
    for (const t of tags) expect(['svg', 'g', 'polygon', 'path', 'rect', 'circle']).toContain(t);
  });

  it.each(MOTIFS)('%s 至少一处出血：形体越出 0..300 viewBox 被 .ps-art 裁掉', (id) => {
    const els = elements(render(id));
    expect(els.filter(hasBleed).length).toBeGreaterThan(0);
  });

  it.each(MOTIFS)('%s 保留视差分层 class（ps-art-far/near）供悬停微移', (id) => {
    const html = render(id);
    expect(html).toContain('class="ps-art-far"');
    expect(html).toContain('class="ps-art-near"');
    expect(html).not.toContain('ps-art-mid');
  });

  it('夏：向上兜大兜为 8 顶点 100% 多边形，两端与底缘出血', () => {
    const els = elements(render('xia'));
    const bowl = fullOpacity(els).find((e) => e.tag === 'polygon' && polyPts(e).length === 8);
    expect(bowl).toBeDefined();
    const pts = polyPts(bowl!);
    expect(Math.min(...pts.map(([x]) => x))).toBeLessThan(0);
    expect(Math.max(...pts.map(([x]) => x))).toBeGreaterThan(300);
    expect(Math.max(...pts.map(([, y]) => y))).toBeGreaterThan(300);
  });

  it('夏：100% 档形体一律不进入 y<50 字与日期落点区', () => {
    for (const e of fullOpacity(elements(render('xia')))) {
      expect(minY(e)).toBeGreaterThanOrEqual(50);
    }
  });

  it('夏：柔档 evenodd 圆环套住「夏」字，是唯一气口', () => {
    const els = elements(render('xia'));
    const ring = soft(els).find((e) => e.tag === 'path' && e.attrs['fill-rule'] === 'evenodd');
    expect(ring).toBeDefined();
    expect(ring!.attrs.d).toMatch(/^M84\.8,20 /);
    expect(ring!.attrs.d).toContain('130.5');
    expect(minY(ring!)).toBeLessThan(50);
  });

  it('夏：三足剪影 ×3（鼎足线索），柱宽 18、顶 y=236、底出画', () => {
    const legs = fullOpacity(elements(render('xia'))).filter((e) => e.tag === 'rect');
    expect(legs).toHaveLength(3);
    for (const l of legs) {
      expect(l.attrs.y).toBe('236');
      expect(l.attrs.width).toBe('18');
      expect(Number(l.attrs.y) + Number(l.attrs.height)).toBe(300);
    }
    expect(legs.map((l) => Number(l.attrs.x) + 9)).toEqual([96, 150, 204]);
  });

  it('夏：细斜笔势为 45% 档 4 顶点窄带，穿过兜内', () => {
    const thin = soft(elements(render('xia'))).find((e) => e.tag === 'polygon');
    expect(thin).toBeDefined();
    const pts = polyPts(thin!);
    expect(pts).toHaveLength(4);
    expect(Math.min(...pts.map(([x]) => x))).toBeCloseTo(52.3, 0);
    expect(Math.max(...pts.map(([x]) => x))).toBeCloseTo(232.3, 0);
  });

  it('商：中轴放射扇 100% 档、半径 168，原件＋镜像共两份', () => {
    const fans = fullOpacity(elements(render('shang'))).filter(
      (e) => e.tag === 'path' && e.attrs.d.includes('A168,168'),
    );
    expect(fans).toHaveLength(2);
    expect(fans[0].attrs.d).toBe('M150,150 L-7.9,92.5 A168,168 0 0 1 307.9,92.5 Z');
  });

  it('商：只用一次 mirror（沿 x=150 镜像）', () => {
    const html = render('shang');
    expect([...html.matchAll(/translate\(300,0\) scale\(-1,1\)/g)]).toHaveLength(1);
    expect(render('xia')).not.toContain('scale(-1,1)');
    expect(render('zhou')).not.toContain('scale(-1,1)');
  });

  it('商：两枚眼为纸色负形（var(--paper) 实心圆 r=26），绘制序在扇形之上', () => {
    const html = render('shang');
    const eyes = elements(html).filter((e) => e.tag === 'circle' && e.attrs.fill === 'var(--paper)');
    expect(eyes).toHaveLength(2);
    expect(eyes.map((e) => e.attrs.cx)).toEqual(['112', '188']);
    for (const e of eyes) {
      expect(e.attrs.cy).toBe('120');
      expect(e.attrs.r).toBe('26');
    }
    expect(html.indexOf('var(--paper)')).toBeGreaterThan(html.indexOf('A168,168'));
  });

  it('商：地脚锯齿 45% 档，齿宽 32、齿尖 268、齿根 302 出下缘', () => {
    const zz = soft(elements(render('shang'))).find((e) => e.tag === 'polygon');
    expect(zz).toBeDefined();
    const pts = polyPts(zz!);
    expect(new Set(pts.map(([, y]) => y))).toEqual(new Set([268, 302]));
    expect(Math.min(...pts.map(([x]) => x))).toBeLessThan(0);
    expect(Math.max(...pts.map(([x]) => x))).toBeGreaterThan(300);
  });

  it('商：编钟架两柱 100% 档（剪影线索），柱宽 14、自 180 直落画底', () => {
    const cols = fullOpacity(elements(render('shang'))).filter((e) => e.tag === 'rect');
    expect(cols).toHaveLength(2);
    expect(cols.map((c) => Number(c.attrs.x) + 7)).toEqual([64, 236]);
    for (const c of cols) {
      expect(c.attrs.width).toBe('14');
      expect(c.attrs.y).toBe('180');
      expect(Number(c.attrs.y) + Number(c.attrs.height)).toBe(300);
    }
  });

  it('周：横扫带 100% 档（46→14 收锋），两端出左右边且不进落字区', () => {
    const band = fullOpacity(elements(render('zhou'))).find(
      (e) => e.tag === 'polygon' && polyPts(e).length === 4 && minY(e) < 200,
    );
    expect(band).toBeDefined();
    const pts = polyPts(band!);
    expect(Math.min(...pts.map(([x]) => x))).toBeLessThan(0);
    expect(Math.max(...pts.map(([x]) => x))).toBeGreaterThan(300);
    expect(minY(band!)).toBeGreaterThanOrEqual(50);
  });

  it('周：缓坡扇 45% 档，圆心 (150,300) 半径 220，两侧出左右边', () => {
    const fan = soft(elements(render('zhou'))).find(
      (e) => e.tag === 'path' && e.attrs.d.includes('A220,220'),
    );
    expect(fan).toBeDefined();
    expect(fan!.attrs.d).toMatch(/^M150,300 /);
    expect(fan!.attrs.d).toContain('-56.7');
    expect(fan!.attrs.d).toContain('356.7');
  });

  it('周：城阙群 ×3（梯形檐＋矩形柱），底边 y=300、檐宽 44/52/38', () => {
    const els = elements(render('zhou'));
    const cols = fullOpacity(els).filter((e) => e.tag === 'rect');
    expect(cols).toHaveLength(3);
    expect(cols.map((c) => Number(c.attrs.y))).toEqual([246, 228, 256]);
    for (const c of cols) expect(Number(c.attrs.y) + Number(c.attrs.height)).toBe(300);
    const eaves = fullOpacity(els).filter(
      (e) => e.tag === 'polygon' && polyPts(e).length === 4 && minY(e) >= 200,
    );
    expect(eaves).toHaveLength(3);
    const eaveSpans = eaves.map((e) => {
      const xs = polyPts(e).map(([x]) => x);
      return Math.max(...xs) - Math.min(...xs);
    });
    expect(eaveSpans.sort((a, b) => a - b)).toEqual([38, 44, 52]);
  });

  it('周：车轮环 45% 档 evenodd，圆心 (44,262)、线宽 7', () => {
    const wheel = soft(elements(render('zhou'))).find(
      (e) => e.tag === 'path' && e.attrs['fill-rule'] === 'evenodd',
    );
    expect(wheel).toBeDefined();
    expect(wheel!.attrs.d).toMatch(/^M10\.5,262 /);
    expect(wheel!.attrs.d).toContain('67');
    expect(wheel!.attrs.d).toContain('53');
  });

  it('周：车辕细带 45% 档斜势，不与 podium 檐线共线', () => {
    const shaft = soft(elements(render('zhou'))).find((e) => e.tag === 'polygon');
    expect(shaft).toBeDefined();
    const pts = polyPts(shaft!);
    const ys = pts.map(([, y]) => y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(3);
    expect(Math.max(...pts.map(([x]) => x))).toBeCloseTo(238.3, 0);
  });

  it('周：100% 档形体一律不进入 y<50 字与日期落点区', () => {
    for (const e of fullOpacity(elements(render('zhou')))) {
      expect(minY(e)).toBeGreaterThanOrEqual(50);
    }
  });

  it.each(OTHERS)('其余朝代/未知 id「%s」返回 null', (id) => {
    expect(render(id)).toBe('');
  });

  it('hasEraMotif 只认 xia/shang/zhou', () => {
    for (const id of MOTIFS) expect(hasEraMotif(id)).toBe(true);
    for (const id of OTHERS) expect(hasEraMotif(id)).toBe(false);
  });
});
