import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../services/audio', () => ({
  playWarmWine: vi.fn(), playBell: vi.fn(), playBronze: vi.fn(), playBronzeHigh: vi.fn(),
  playCoin: vi.fn(), playClay: vi.fn(), playJade: vi.fn(), playPorcelain: vi.fn(),
  playWater: vi.fn(), playFire: vi.fn(), playFabric: vi.fn(),
}));
vi.mock('../../services/api', () => ({
  logEvent: vi.fn(),
  saveProgress: vi.fn().mockResolvedValue(undefined),
  getProgress: vi.fn().mockResolvedValue({ viewed: {}, useSuccess: {} }),
  requestBackend: vi.fn(),
}));

import { playWarmWine, playBell, playFire, playJade } from '../../services/audio';
import { logEvent } from '../../services/api';
import { useProgressStore } from '../../stores/progressStore';
import { seedArtifacts } from '../../data/seed';
import { INTERACTIONS } from '../../data/interactions';
import { activate } from './activate';

const run = (eraArtifactId: string, method: 'gesture' | 'click' = 'click') => {
  const onFeedback = vi.fn();
  const onMotion = vi.fn();
  activate({ eraArtifactId, name: eraArtifactId, method, onFeedback, onMotion });
  return { onFeedback, onMotion };
};

beforeEach(() => {
  vi.clearAllMocks();
  useProgressStore.setState({ sessionId: 'sess-1', viewed: {}, useSuccess: {}, hydrated: true, currentDynastyId: 'd1', currentArtifactId: null });
});

describe('activate 编排', () => {
  it('jue 走既有 triggerUse：a1 计数、温酒音、wave/warm-wine 事件', () => {
    const { onFeedback, onMotion } = run('jue');
    expect(onMotion).toHaveBeenCalledWith(['steam']);
    expect(playWarmWine).toHaveBeenCalledTimes(1);
    expect(useProgressStore.getState().useSuccess.a1).toBe(1);
    expect(useProgressStore.getState().useSuccess.jue).toBeUndefined();
    expect(onFeedback).toHaveBeenCalledWith(seedArtifacts.find(a => a.id === 'a1')!.gestureAction!.feedbackText);
    expect((logEvent as any).mock.calls[0][0]).toMatchObject({
      artifactId: 'a1', sessionId: 'sess-1', method: 'click', gestureType: 'wave', action: 'warm-wine', success: true,
    });
  });
  it('zhong 走既有 triggerUse：a2 计数、钟音、wave/bell-ring 事件、method 透传', () => {
    const { onFeedback } = run('zhong', 'gesture');
    expect(playBell).toHaveBeenCalledTimes(1);
    expect(useProgressStore.getState().useSuccess.a2).toBe(1);
    expect(onFeedback).toHaveBeenCalledWith(seedArtifacts.find(a => a.id === 'a2')!.gestureAction!.feedbackText);
    expect((logEvent as any).mock.calls[0][0]).toMatchObject({
      artifactId: 'a2', method: 'gesture', gestureType: 'wave', action: 'bell-ring', success: true,
    });
  });
  it('ruyao 新路径：朝代 id 计数、动效→音→反馈顺序、steam+spin 事件', () => {
    const order: string[] = [];
    const onFeedback = vi.fn(() => order.push('feedback'));
    const onMotion = vi.fn(() => order.push('motion'));
    (playWarmWine as any).mockImplementation(() => order.push('sound'));
    activate({ eraArtifactId: 'ruyao', name: '汝窑莲花式温碗', method: 'click', onFeedback, onMotion });
    expect(order).toEqual(['motion', 'sound', 'feedback']);
    expect(onMotion).toHaveBeenCalledWith(['steam', 'spin']);
    expect(useProgressStore.getState().useSuccess.ruyao).toBe(1);
    expect(onFeedback).toHaveBeenCalledWith(INTERACTIONS.ruyao.feedback);
    const evt = (logEvent as any).mock.calls[0][0];
    expect(evt).toMatchObject({
      artifactId: 'ruyao', sessionId: 'sess-1', method: 'click', gestureType: 'wave', action: 'steam+spin', success: true,
    });
    expect(evt.latencyMs).toBeGreaterThanOrEqual(0);
  });
  it('changxin：glow 动效 + fire 音 + 单动作事件', () => {
    const { onMotion } = run('changxin', 'gesture');
    expect(onMotion).toHaveBeenCalledWith(['glow']);
    expect(playFire).toHaveBeenCalledTimes(1);
    expect(useProgressStore.getState().useSuccess.changxin).toBe(1);
    expect((logEvent as any).mock.calls[0][0]).toMatchObject({ artifactId: 'changxin', method: 'gesture', action: 'glow' });
  });
  it('songshi：jade 音、sweep 动作', () => {
    run('songshi');
    expect(playJade).toHaveBeenCalledTimes(1);
    expect(useProgressStore.getState().useSuccess.songshi).toBe(1);
    expect((logEvent as any).mock.calls[0][0]).toMatchObject({ artifactId: 'songshi', action: 'sweep' });
  });
  it('表外 id 直接返回，无副作用', () => {
    const { onFeedback, onMotion } = run('not-exist');
    expect(onMotion).not.toHaveBeenCalled();
    expect(onFeedback).not.toHaveBeenCalled();
    expect(logEvent).not.toHaveBeenCalled();
    expect(useProgressStore.getState().useSuccess).toEqual({});
  });
});