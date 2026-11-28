import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../services/audio', () => ({ playWarmWine: vi.fn(), playBell: vi.fn() }));
vi.mock('../../services/api', () => ({
  logEvent: vi.fn(),
  saveProgress: vi.fn().mockResolvedValue(undefined),
  getProgress: vi.fn().mockResolvedValue({ viewed: {}, useSuccess: {} }),
  requestBackend: vi.fn(),
}));

import { playWarmWine, playBell } from '../../services/audio';
import { logEvent } from '../../services/api';
import { useProgressStore } from '../../stores/progressStore';
import { triggerUse } from './triggerUse';
import type { Artifact } from '../../types';

const wine: Artifact = {
  id: 'a1', dynastyId: 'd1', name: '爵', modelUrl: '/m.glb', hasUseInteraction: true, license: 'x',
  gestureAction: { gesture: 'wave', animation: 'warm-wine', feedbackText: '酒香渐暖' },
  infoCard: { dynasty: '商', usage: '温酒', craft: '铸造', story: '故事' },
};
const bell: Artifact = { ...wine, id: 'a2', gestureAction: { gesture: 'wave', animation: 'bell-ring', feedbackText: '钟声悠扬' } };
const plain: Artifact = { ...wine, id: 'a3', hasUseInteraction: false, gestureAction: undefined };

beforeEach(() => {
  vi.clearAllMocks();
  useProgressStore.setState({ sessionId: 'sess-1', viewed: {}, useSuccess: {}, hydrated: true, currentDynastyId: 'd1', currentArtifactId: null });
});

describe('triggerUse 编排（最终修复批补测）', () => {
  it('温酒：动画/音效/计数/反馈/事件全链路', () => {
    const onFeedback = vi.fn(); const onAnimate = vi.fn();
    triggerUse(wine, 'click', onFeedback, onAnimate);
    expect(onAnimate).toHaveBeenCalledTimes(1);
    expect(playWarmWine).toHaveBeenCalledTimes(1);
    expect(playBell).not.toHaveBeenCalled();
    expect(useProgressStore.getState().useSuccess.a1).toBe(1);
    expect(onFeedback).toHaveBeenCalledWith('酒香渐暖');
    const evt = (logEvent as any).mock.calls[0][0];
    expect(evt).toMatchObject({ artifactId: 'a1', sessionId: 'sess-1', method: 'click', gestureType: 'wave', action: 'warm-wine', success: true });
    expect(evt.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(evt.latencyMs).toBeGreaterThanOrEqual(0);
  });
  it('编钟走 playBell，method=gesture 透传', () => {
    triggerUse(bell, 'gesture', vi.fn(), vi.fn());
    expect(playBell).toHaveBeenCalledTimes(1);
    expect(playWarmWine).not.toHaveBeenCalled();
    expect((logEvent as any).mock.calls[0][0]).toMatchObject({ artifactId: 'a2', method: 'gesture', gestureType: 'wave', action: 'bell-ring' });
  });
  it('无 gestureAction 的文物直接返回，不触发任何副作用', () => {
    const onFeedback = vi.fn(); const onAnimate = vi.fn();
    triggerUse(plain, 'click', onFeedback, onAnimate);
    expect(onAnimate).not.toHaveBeenCalled();
    expect(onFeedback).not.toHaveBeenCalled();
    expect(logEvent).not.toHaveBeenCalled();
    expect(useProgressStore.getState().useSuccess).toEqual({});
  });
});
