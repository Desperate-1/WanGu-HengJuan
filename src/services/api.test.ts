import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { RequestError, requestBackend, dynastyList, artifactList, progressResult, logEvent } from './api';
import type { InteractionEvent } from '../types';

const dynasty = { id: 'd1', name: '夏商周', order: 1, period: '约前2070–前256', narrative: 'n', unlockCondition: 'u' };
const artifact = {
  id: 'a1', dynastyId: 'd1', name: '青铜爵', modelUrl: '/functions/v1/app/api/assets/models/placeholder-jue.glb',
  infoCard: { dynasty: '商周', usage: '礼器', craft: '范铸', story: 's' },
  hasUseInteraction: true, gestureAction: { gesture: 'ok', animation: 'warm-wine', feedbackText: 'f' }, license: 'p',
};

describe('响应校验器', () => {
  it('dynastyList 接受合法数组并拒绝缺字段', () => {
    expect(dynastyList([dynasty])).toEqual([dynasty]);
    expect(() => dynastyList([{ ...dynasty, order: '1' }])).toThrow(RequestError);
    expect(() => dynastyList('nope')).toThrow(RequestError);
  });
  it('artifactList 校验 infoCard 与 gestureAction', () => {
    expect(artifactList([artifact])).toEqual([artifact]);
    expect(() => artifactList([{ ...artifact, infoCard: null }])).toThrow(RequestError);
    expect(() => artifactList([{ ...artifact, gestureAction: { gesture: 'wave', animation: 'x', feedbackText: 'f' } }])).toThrow(RequestError);
  });
  it('progressResult 拒绝非 true 的 viewed 与负计数', () => {
    expect(progressResult({ viewed: { a1: true }, useSuccess: { a1: 2 } })).toEqual({ viewed: { a1: true }, useSuccess: { a1: 2 } });
    expect(progressResult({ viewed: {}, useSuccess: {} })).toEqual({ viewed: {}, useSuccess: {} });
    expect(() => progressResult({ viewed: { a1: 1 }, useSuccess: {} })).toThrow(RequestError);
    expect(() => progressResult({ viewed: {}, useSuccess: { a1: -1 } })).toThrow(RequestError);
  });
});

describe('requestBackend', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn()));
  afterEach(() => vi.unstubAllGlobals());

  it('成功返回 JSON body', async () => {
    (fetch as any).mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    expect(await requestBackend('/api/health')).toEqual({ ok: true });
  });
  it('网络异常映射 network_error 且 uncertain', async () => {
    (fetch as any).mockRejectedValue(new Error('offline'));
    await expect(requestBackend('/api/health')).rejects.toMatchObject({ code: 'network_error', uncertain: true });
  });
  it('非 2xx 透传服务端 error code', async () => {
    (fetch as any).mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: 'invalid_input' }) });
    await expect(requestBackend('/api/progress')).rejects.toMatchObject({ code: 'invalid_input', status: 400 });
  });
});

describe('logEvent 失败不阻塞', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  it('上报失败只 console.warn 并正常 resolve', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const evt = { id: 'x', artifactId: 'a1', sessionId: 's', method: 'click', action: 'warm-wine', success: true, latencyMs: 1, createdAt: new Date().toISOString() } as InteractionEvent;
    await expect(logEvent(evt)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });
});