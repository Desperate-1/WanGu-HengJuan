export interface Dynasty {
  id: string; name: string; order: number;
  period: string; narrative: string; unlockCondition: string;
}
export interface GestureAction {
  gesture: 'nod' | 'ok' | 'wave';
  animation: string;
  audioUrl?: string;
  feedbackText: string;
}
export interface Artifact {
  id: string; dynastyId: string; name: string;
  modelUrl: string; textureUrl?: string; coverUrl?: string;
  infoCard: InfoCard;
  hasUseInteraction: boolean;
  gestureAction?: GestureAction;
  license: string;
}
export interface InfoCard {
  dynasty: string; excavated?: string; usage: string;
  craft: string; story: string;
}
export interface UnlockProgress {
  sessionId: string; dynastyId: string;
  artifactId: string; unlockedAt: string;
}
export interface InteractionEvent {
  id: string; artifactId: string; sessionId: string;
  method: 'gesture' | 'click'; gestureType?: 'nod' | 'ok' | 'wave';
  action: string; success: boolean; latencyMs: number; createdAt: string;
}