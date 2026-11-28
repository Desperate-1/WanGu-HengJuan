import { describe, it, expect, afterEach, vi } from 'vitest';
import { readVisitedEras, saveVisitedEras } from './uiState';
import { ERA_ORDER } from '../data/eras';

const makeStorage = (initial: Record<string, string> = {}) => {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
    clear: () => map.clear(),
  };
};

// 已阅朝代持久化：合法 JSON 原样读回，脏值/抛错一律回落空表，绝不把异常漏进玩法。
describe('uiState 已阅朝代持久化', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('合法 JSON 读回原值，saveVisitedEras 写入后可再读', () => {
    vi.stubGlobal('localStorage', makeStorage());
    const visited = { xia: '2026-11-20T08:00:00.000Z', tang: '2026-11-21T09:30:00.000Z' };
    saveVisitedEras(visited);
    expect(readVisitedEras()).toEqual(visited);
    const full = Object.fromEntries(ERA_ORDER.map(id => [id, '2026-11-22T00:00:00.000Z']));
    saveVisitedEras(full);
    expect(readVisitedEras()).toEqual(full);
    saveVisitedEras({});
    expect(readVisitedEras()).toEqual({});
  });

  it('"not json"／"[]"／{"foo":1}／{"xia":123} 一律返回 {}', () => {
    for (const raw of ['not json', '[]', '{"foo":1}', '{"xia":123}', 'null', '"str"', '']) {
      vi.stubGlobal('localStorage', makeStorage({ 'wg-scroll-visited': raw }));
      expect(readVisitedEras()).toEqual({});
    }
  });

  it('合法与脏条目混存时只保留 ERA_ORDER 内的字符串值', () => {
    vi.stubGlobal('localStorage', makeStorage({
      'wg-scroll-visited': '{"xia":"2026-11-20T08:00:00.000Z","foo":"x","tang":5,"qin":"2026-11-21T00:00:00.000Z"}',
    }));
    expect(readVisitedEras()).toEqual({
      xia: '2026-11-20T08:00:00.000Z',
      qin: '2026-11-21T00:00:00.000Z',
    });
  });

  it('无记录时返回 {}', () => {
    vi.stubGlobal('localStorage', makeStorage());
    expect(readVisitedEras()).toEqual({});
  });

  it('localStorage 抛错时读返回 {}、写不抛', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
    });
    expect(readVisitedEras()).toEqual({});
    expect(() => saveVisitedEras({ xia: '2026-11-22T00:00:00.000Z' })).not.toThrow();
  });

  it('无 localStorage（node 环境）时读 {}、写不抛', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(readVisitedEras()).toEqual({});
    expect(() => saveVisitedEras({})).not.toThrow();
  });
});