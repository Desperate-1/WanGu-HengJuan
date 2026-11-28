import type { Artifact, InteractionEvent } from '../../types';
import { useProgressStore } from '../../stores/progressStore';
import { playWarmWine, playBell } from '../../services/audio';
import { logEvent } from '../../services/api';

export function triggerUse(a: Artifact, method: 'gesture' | 'click', onFeedback: (text: string) => void, onAnimate: () => void): void {
  if (!a.gestureAction) return;
  const t0 = performance.now();
  onAnimate();
  if (a.gestureAction.animation === 'warm-wine') playWarmWine();
  if (a.gestureAction.animation === 'bell-ring') playBell();
  useProgressStore.getState().recordUseSuccess(a.id);
  onFeedback(a.gestureAction.feedbackText);
  // Task 9：交互事件落库（success=true）。logEvent 内部吞错只 warn，fire-and-forget 不阻塞玩法。
  const evt: InteractionEvent = {
    id: crypto.randomUUID(),
    artifactId: a.id,
    sessionId: useProgressStore.getState().sessionId,
    method,
    gestureType: a.gestureAction.gesture,
    action: a.gestureAction.animation,
    success: true,
    latencyMs: Math.max(0, Math.round(performance.now() - t0)),
    createdAt: new Date().toISOString(),
  };
  void logEvent(evt);
}