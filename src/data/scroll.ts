// 万古恒卷收集进度：11 段与 5 组全部从 eras.ts 派生，此处不存第二份朝代数据。
import { ERA_GROUPS, ERA_ORDER, eraById, groupOf, type EraGroupId, type EraId } from './eras';

export interface ScrollSegment {
  eraId: EraId;
  name: string;
  groupId: EraGroupId;
  groupName: string;
  themeColor: string;
  logo: string;
}

export interface ScrollGroup {
  groupId: EraGroupId;
  name: string;
  segments: readonly ScrollSegment[];
}

export const SCROLL_SEGMENTS: readonly ScrollSegment[] = ERA_ORDER.map((id) => {
  const era = eraById(id)!;
  return {
    eraId: id,
    name: era.name,
    groupId: era.groupId,
    groupName: groupOf(id).name,
    themeColor: era.themeColor,
    logo: era.logo,
  };
});

export const SCROLL_GROUPS: readonly ScrollGroup[] = ERA_GROUPS.map((group) => ({
  groupId: group.id,
  name: group.name,
  segments: SCROLL_SEGMENTS.filter((seg) => seg.groupId === group.id),
}));

export const visitedCount = (visited: Record<string, string>): number =>
  ERA_ORDER.filter((id) => typeof visited[id] === 'string').length;

export const isScrollComplete = (visited: Record<string, string>): boolean =>
  visitedCount(visited) === ERA_ORDER.length;

const CN_NUMBERS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一'];

export const cnNumber = (n: number): string => CN_NUMBERS[n] ?? String(n);