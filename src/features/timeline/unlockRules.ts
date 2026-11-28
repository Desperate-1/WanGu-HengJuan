import type { Dynasty, Artifact } from '../../types';

export function isNodeComplete(
  dynastyId: string, artifacts: Artifact[],
  viewed: Record<string, true>, useSuccess: Record<string, number>,
): boolean {
  const nodeArts = artifacts.filter(a => a.dynastyId === dynastyId);
  if (nodeArts.length === 0) return false;
  const allViewed = nodeArts.every(a => viewed[a.id] === true);
  const benchmarks = nodeArts.filter(a => a.hasUseInteraction);
  const useOk = benchmarks.length === 0 || benchmarks.some(a => (useSuccess[a.id] ?? 0) >= 1);
  return allViewed && useOk;
}

export function unlockedDynastyIds(
  dynasties: Dynasty[], artifacts: Artifact[],
  viewed: Record<string, true>, useSuccess: Record<string, number>,
): string[] {
  const sorted = [...dynasties].sort((a, b) => a.order - b.order);
  const out: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i === 0 || isNodeComplete(sorted[i - 1].id, artifacts, viewed, useSuccess)) out.push(sorted[i].id);
    else break;
  }
  return out;
}