import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../services/api', () => ({
  getProgress: vi.fn(),
  saveProgress: vi.fn(),
  requestBackend: vi.fn(),
}));

import { getProgress, saveProgress } from '../services/api';
import { useProgressStore } from './progressStore';

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  (saveProgress as any).mockResolvedValue(undefined);
  useProgressStore.setState({ sessionId: 'test-sess', viewed: {}, useSuccess: {}, hydrated: false, currentDynastyId: null, currentArtifactId: null });
});
afterEach(async () => {
  await vi.advanceTimersByTimeAsync(1000);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('hydrate 重进续玩', () => {
  it('合并服务端进度且不触发回写', async () => {
    (getProgress as any).mockResolvedValue({ viewed: { a1: true }, useSuccess: { a1: 2 } });
    await useProgressStore.getState().hydrate('test-sess');
    const s = useProgressStore.getState();
    expect(s.viewed).toEqual({ a1: true });
    expect(s.useSuccess).toEqual({ a1: 2 });
    expect(s.hydrated).toBe(true);
    expect(saveProgress).not.toHaveBeenCalled();
  });
  it('useSuccess 取逐文物最大值，保留本地增量', async () => {
    useProgressStore.setState({ useSuccess: { a1: 5 } });
    (getProgress as any).mockResolvedValue({ viewed: {}, useSuccess: { a1: 2, a2: 3 } });
    await useProgressStore.getState().hydrate('test-sess');
    expect(useProgressStore.getState().useSuccess).toEqual({ a1: 5, a2: 3 });
  });
  it('拉取失败只 warn，保留本地状态并标记 hydrated', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    (getProgress as any).mockRejectedValue(new Error('offline'));
    useProgressStore.setState({ viewed: { a3: true } });
    await expect(useProgressStore.getState().hydrate('test-sess')).resolves.toBeUndefined();
    expect(useProgressStore.getState().viewed).toEqual({ a3: true });
    expect(useProgressStore.getState().hydrated).toBe(true);
    expect(warn).toHaveBeenCalled();
  });
});

describe('hydrate 前的增量延迟落盘（修复轮 1 回归）', () => {
  it('未 hydrated 时防抖到期不发送，hydrate 成功后合并落盘', async () => {
    let resolveRemote!: (v: { viewed: Record<string, true>; useSuccess: Record<string, number> }) => void;
    (getProgress as any).mockImplementation(() => new Promise(r => { resolveRemote = r; }));
    const pending = useProgressStore.getState().hydrate('test-sess');
    useProgressStore.getState().recordUseSuccess('a1');
    await vi.advanceTimersByTimeAsync(500);
    expect(saveProgress).not.toHaveBeenCalled();
    resolveRemote({ viewed: { a2: true }, useSuccess: { a1: 3 } });
    await pending;
    expect(useProgressStore.getState().useSuccess).toEqual({ a1: 3 });
    await vi.advanceTimersByTimeAsync(500);
    expect(saveProgress).toHaveBeenCalledTimes(1);
    expect(saveProgress).toHaveBeenCalledWith('test-sess', { a2: true }, { a1: 3 });
  });
  it('hydrate 失败后本地增量仍会落盘', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let rejectRemote!: (e: Error) => void;
    (getProgress as any).mockImplementation(() => new Promise((_, rej) => { rejectRemote = rej; }));
    const pending = useProgressStore.getState().hydrate('test-sess');
    useProgressStore.getState().markViewed('a3');
    await vi.advanceTimersByTimeAsync(500);
    expect(saveProgress).not.toHaveBeenCalled();
    rejectRemote(new Error('offline'));
    await pending;
    await vi.advanceTimersByTimeAsync(500);
    expect(saveProgress).toHaveBeenCalledTimes(1);
    expect(saveProgress).toHaveBeenCalledWith('test-sess', { a3: true }, {});
    expect(warn).toHaveBeenCalled();
  });
});

describe('500ms 防抖 saveProgress', () => {
  beforeEach(() => { useProgressStore.setState({ hydrated: true }); });
  it('单次变更在 500ms 后落盘一次', async () => {
    useProgressStore.getState().markViewed('a1');
    expect(saveProgress).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(499);
    expect(saveProgress).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(saveProgress).toHaveBeenCalledTimes(1);
    expect(saveProgress).toHaveBeenCalledWith('test-sess', { a1: true }, {});
  });
  it('连续变更合并为一次写入', async () => {
    const s = useProgressStore.getState();
    s.markViewed('a1');
    s.recordUseSuccess('a1');
    s.markViewed('a2');
    await vi.advanceTimersByTimeAsync(500);
    expect(saveProgress).toHaveBeenCalledTimes(1);
    expect(saveProgress).toHaveBeenCalledWith('test-sess', { a1: true, a2: true }, { a1: 1 });
  });
  it('保存失败只 warn，不抛出', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    (saveProgress as any).mockRejectedValue(new Error('offline'));
    useProgressStore.getState().markViewed('a1');
    await vi.advanceTimersByTimeAsync(500);
    expect(warn).toHaveBeenCalled();
  });
});