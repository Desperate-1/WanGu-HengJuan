// 前端业务 API（Task 9 / A9）。同源 /functions/v1/app 调用 Qoder Sites Function；
// 浏览器不直连数据库。接口签名以 task-9-brief 为准（项目接口），实现适配 sites-building 契约。
import type { Dynasty, Artifact, InteractionEvent } from '../types';

export class RequestError extends Error {
  constructor(public code: string, public status = 0, public uncertain = false) { super(code); }
}

export async function requestBackend(path: string, init?: RequestInit): Promise<any> {
  let response: Response;
  try {
    response = await fetch(`/functions/v1/app${path}`, { ...init, credentials: 'same-origin', signal: init?.signal ?? AbortSignal.timeout(20_000) });
  } catch { throw new RequestError('network_error', 0, true); }
  let body: any;
  try { body = await response.json(); } catch { throw new RequestError('invalid_response', response.status, true); }
  if (!response.ok) throw new RequestError(typeof body?.error === 'string' ? body.error : 'request_failed', response.status, response.status >= 500 || response.status === 408);
  return body;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const bad = (): never => { throw new RequestError('invalid_response', 0, true); };

export function dynastyResult(value: unknown): Dynasty {
  const r = value as Dynasty;
  if (!isRecord(r) || typeof r.id !== 'string' || typeof r.name !== 'string' || !Number.isInteger(r.order)
    || typeof r.period !== 'string' || typeof r.narrative !== 'string' || typeof r.unlockCondition !== 'string') bad();
  return r;
}
export function dynastyList(value: unknown): Dynasty[] {
  if (!Array.isArray(value)) throw new RequestError('invalid_response', 0, true);
  return value.map(dynastyResult);
}

export function artifactResult(value: unknown): Artifact {
  const r = value as Artifact;
  if (!isRecord(r) || typeof r.id !== 'string' || typeof r.dynastyId !== 'string' || typeof r.name !== 'string'
    || typeof r.modelUrl !== 'string' || typeof r.hasUseInteraction !== 'boolean' || typeof r.license !== 'string'
    || !isRecord(r.infoCard) || typeof r.infoCard.dynasty !== 'string' || typeof r.infoCard.usage !== 'string'
    || typeof r.infoCard.craft !== 'string' || typeof r.infoCard.story !== 'string') bad();
  if (r.textureUrl !== undefined && typeof r.textureUrl !== 'string') bad();
  if (r.coverUrl !== undefined && typeof r.coverUrl !== 'string') bad();
  if (r.gestureAction !== undefined) {
    const g = r.gestureAction;
    if (!isRecord(g) || !['nod', 'ok'].includes(g.gesture as string) || typeof g.animation !== 'string' || typeof g.feedbackText !== 'string') bad();
  }
  return r;
}
export function artifactList(value: unknown): Artifact[] {
  if (!Array.isArray(value)) throw new RequestError('invalid_response', 0, true);
  return value.map(artifactResult);
}

export interface ProgressPayload { viewed: Record<string, true>; useSuccess: Record<string, number>; }
export function progressResult(value: unknown): ProgressPayload {
  const r = value as ProgressPayload;
  if (!isRecord(r) || !isRecord(r.viewed) || !isRecord(r.useSuccess)) bad();
  for (const v of Object.values(r.viewed)) if (v !== true) bad();
  for (const v of Object.values(r.useSuccess)) if (!Number.isInteger(v) || (v as number) < 0) bad();
  return r;
}

export async function listDynasties(): Promise<Dynasty[]> {
  return dynastyList(await requestBackend('/api/dynasties'));
}

export async function getArtifactsByDynasty(id: string): Promise<Artifact[]> {
  return artifactList(await requestBackend(`/api/artifacts?dynastyId=${encodeURIComponent(id)}`));
}

// 无记录时 Function 返回 {viewed:{},useSuccess:{}}；网络/服务异常向上抛 RequestError，由调用方（hydrate）兜底。
export async function getProgress(sessionId: string): Promise<ProgressPayload> {
  return progressResult(await requestBackend(`/api/progress?sessionId=${encodeURIComponent(sessionId)}`));
}

export async function saveProgress(sessionId: string, viewed: Record<string, true>, useSuccess: Record<string, number>): Promise<void> {
  await requestBackend('/api/progress', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId, viewed, useSuccess }),
  });
}

// logEvent 失败只 console.warn，不阻塞玩法（brief 约束）；内部吞错，调用方可 fire-and-forget。
export async function logEvent(evt: InteractionEvent): Promise<void> {
  try {
    await requestBackend('/api/events', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(evt),
    });
  } catch (error) {
    console.warn('[logEvent] 交互事件上报失败（不阻塞玩法）：', error instanceof RequestError ? error.code : error);
  }
}