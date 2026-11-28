import type { InteractionEvent } from '../../types';
import { INTERACTIONS, type MotionKind, type SoundKind } from '../../data/interactions';
import { seedArtifacts } from '../../data/seed';
import { useProgressStore } from '../../stores/progressStore';
import { triggerUse } from './triggerUse';
import { logEvent } from '../../services/api';
import {
  playWarmWine, playBell, playBronze, playBronzeHigh, playCoin,
  playClay, playJade, playPorcelain, playWater, playFire, playFabric,
} from '../../services/audio';

const SOUNDS: Record<SoundKind, () => void> = {
  warmWine: playWarmWine, bell: playBell, bronzeLow: () => playBronze(), bronzeHigh: playBronzeHigh,
  clay: playClay, jade: playJade, porcelain: playPorcelain, water: playWater,
  fire: playFire, fabric: playFabric, coin: playCoin,
};

export function activate({ eraArtifactId, method, onFeedback, onMotion }: {
  eraArtifactId: string; name: string; method: 'gesture' | 'click';
  onFeedback: (text: string) => void; onMotion: (motions: MotionKind[]) => void;
}): void {
  const it = INTERACTIONS[eraArtifactId];
  if (!it) return;
  // 爵/编钟走既有 triggerUse：音效/动画/进度/事件行为逐字不变
  if (it.seedId) {
    const seed = seedArtifacts.find(a => a.id === it.seedId);
    if (seed) triggerUse(seed, method, onFeedback, () => onMotion(it.motions));
    return;
  }
  const t0 = performance.now();
  onMotion(it.motions);
  SOUNDS[it.sound]();
  useProgressStore.getState().recordUseSuccess(eraArtifactId);
  onFeedback(it.feedback);
  const evt: InteractionEvent = {
    id: crypto.randomUUID(),
    artifactId: eraArtifactId,
    sessionId: useProgressStore.getState().sessionId,
    method,
    gestureType: 'wave',
    action: it.motions.join('+'),
    success: true,
    latencyMs: Math.max(0, Math.round(performance.now() - t0)),
    createdAt: new Date().toISOString(),
  };
  void logEvent(evt);
}