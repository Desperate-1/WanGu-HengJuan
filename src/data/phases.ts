// 立体书横卷的阶段数据（第九轮）：任务书的 src/data.js 落地为 src/data/phases.ts——
// 与 eras.ts 同目录同源，phaseName/建筑名/主题色全部从 eras.ts 派生或经单测钉住，两处永不漂移。
//
// 五个大阶段与 ERA_GROUPS 一一对应（夏商周／秦汉／隋唐／宋元／明清），每阶段一张摊开的横卷，
// 卷上立三类纸片（type  discriminated union）：
//   character —— 主角立牌：固定在最左侧，z 最高（最靠前）；切换阶段时不做盖下/翻起动画，常驻不动。
//                五个阶段各写一份但逐字相同（phases.test.ts 钉住），组件据此跨阶段保持同一只立牌。
//   building  —— 大纸片（建筑/亭台楼阁）：整块即按钮，点击 onSelect(eraId) 进入该朝展馆。
//                每阶段 2~3 张，11 张合起来恰为 FLAT_ERAS 的 11 朝，顺序即时间轴。
//   artifact  —— 小纸片（文物）：纯装饰、不可点击，穿插在建筑脚边，z 高于建筑、低于主角。
//
// 坐标口径：x/y 是纸片「底边中点」落在卷面上的百分比（transform-origin: bottom center，
// 纸片绕底边立起），y 越小越靠卷的远端；z 是层序兼景深（越大越靠前，立起延迟也越大，主角最后）；
// scale 缺省时由组件按 z 推「近大远小」，写了就是显式倍率；rotateZ 只给建筑，±3° 内的手工错落感。
//
// img 全部是假路径（素材未入库）：建筑水彩晕染、文物淡墨线稿、主角 Q 版粗描边，均带透明背景。
// 组件现以带边框的占位 div 渲染，真图到位后只需把占位块换成 <img className="ps-img">（CSS 已备好）。

import { eraById, type EraGroupId, type EraId } from './eras';

interface PhaseItemBase {
  /** 假图片路径，素材入库后替换为真实资源 URL */
  img: string;
  /** 底边中点在卷面上的横向百分比 */
  x: string;
  /** 底边中点在卷面上的纵向百分比（越小越远） */
  y: string;
  /** 层序兼景深：越大越靠前；立起动画按它错开 */
  z: number;
  /** 显式尺寸倍率（缺省按 z 推近大远小） */
  scale?: number;
  /** 手工错落的小角度（仅建筑用，±3° 内） */
  rotateZ?: number;
}

export interface PhaseCharacter extends PhaseItemBase {
  type: 'character';
  id: string;
}

export interface PhaseBuilding extends PhaseItemBase {
  type: 'building';
  eraId: EraId;
  name: string;
}

export interface PhaseArtifact extends PhaseItemBase {
  type: 'artifact';
  id: string;
  name: string;
}

export type PhaseItem = PhaseCharacter | PhaseBuilding | PhaseArtifact;

export interface Phase {
  phaseId: number;
  phaseName: string;
  groupId: EraGroupId;
  items: readonly PhaseItem[];
}

// 主角在五卷里是同一只立牌：数据逐字相同，组件跨阶段不重挂、不做翻转动画。
const HERO: PhaseCharacter = { type: 'character', id: 'hero', img: 'hero.png', x: '15%', y: '46%', z: 50 };

export const PHASE_DATA: readonly Phase[] = [
  {
    phaseId: 0,
    phaseName: '夏商周',
    groupId: 'bronze',
    items: [
      HERO,
      { type: 'building', eraId: 'xia', name: '夏', img: 'eras/xia.png', x: '35%', y: '27%', z: 18, rotateZ: -2 },
      { type: 'building', eraId: 'shang', name: '商', img: 'eras/shang.png', x: '56%', y: '20%', z: 10, rotateZ: 2.5, scale: 0.92 },
      { type: 'building', eraId: 'zhou', name: '周', img: 'eras/zhou.png', x: '77%', y: '31%', z: 26, rotateZ: -1, scale: 1.06 },
      { type: 'artifact', id: 'wuding', name: '后母戊鼎', img: 'artifacts/wuding.png', x: '46%', y: '69%', z: 40 },
      { type: 'artifact', id: 'juer', name: '乳钉纹铜爵', img: 'artifacts/juer.png', x: '67%', y: '75%', z: 44, scale: 0.9 },
    ],
  },
  {
    phaseId: 1,
    phaseName: '秦汉',
    groupId: 'imperial',
    items: [
      HERO,
      { type: 'building', eraId: 'qin', name: '秦', img: 'eras/qin.png', x: '39%', y: '24%', z: 14, rotateZ: -2.5 },
      { type: 'building', eraId: 'han', name: '汉', img: 'eras/han.png', x: '64%', y: '30%', z: 24, rotateZ: 1.5, scale: 1.08 },
      { type: 'artifact', id: 'bingmayong', name: '兵马俑', img: 'artifacts/bingmayong.png', x: '49%', y: '71%', z: 42 },
      { type: 'artifact', id: 'changxin', name: '长信宫灯', img: 'artifacts/changxin.png', x: '73%', y: '65%', z: 38, scale: 0.85 },
    ],
  },
  {
    phaseId: 2,
    phaseName: '隋唐',
    groupId: 'golden',
    items: [
      HERO,
      { type: 'building', eraId: 'sui', name: '隋', img: 'eras/sui.png', x: '37%', y: '29%', z: 16, rotateZ: 2 },
      { type: 'building', eraId: 'tang', name: '唐', img: 'eras/tang.png', x: '61%', y: '22%', z: 12, rotateZ: -1.5, scale: 1.12 },
      { type: 'artifact', id: 'sancai', name: '三彩骆驼', img: 'artifacts/sancai.png', x: '51%', y: '73%', z: 44 },
      { type: 'artifact', id: 'lianhua', name: '青瓷莲花尊', img: 'artifacts/lianhua.png', x: '75%', y: '63%', z: 36, scale: 0.88 },
    ],
  },
  {
    phaseId: 3,
    phaseName: '宋元',
    groupId: 'elegant',
    items: [
      HERO,
      { type: 'building', eraId: 'song', name: '宋', img: 'eras/song.png', x: '38%', y: '25%', z: 15, rotateZ: -2 },
      { type: 'building', eraId: 'yuan', name: '元', img: 'eras/yuan.png', x: '63%', y: '32%', z: 25, rotateZ: 2.5, scale: 1.05 },
      { type: 'artifact', id: 'ruyao', name: '汝窑温碗', img: 'artifacts/ruyao.png', x: '48%', y: '68%', z: 40 },
      { type: 'artifact', id: 'guiguzi', name: '青花罐', img: 'artifacts/guiguzi.png', x: '71%', y: '74%', z: 43, scale: 0.92 },
    ],
  },
  {
    phaseId: 4,
    phaseName: '明清',
    groupId: 'late',
    items: [
      HERO,
      { type: 'building', eraId: 'ming', name: '明', img: 'eras/ming.png', x: '40%', y: '28%', z: 17, rotateZ: 1.5 },
      { type: 'building', eraId: 'qing', name: '清', img: 'eras/qing.png', x: '65%', y: '23%', z: 11, rotateZ: -2, scale: 1.1 },
      { type: 'artifact', id: 'fengguan', name: '三龙二凤冠', img: 'artifacts/fengguan.png', x: '50%', y: '72%', z: 41, scale: 0.86 },
      { type: 'artifact', id: 'zisha', name: '宜兴紫砂壶', img: 'artifacts/zisha.png', x: '74%', y: '64%', z: 37 },
    ],
  },
];

export const PHASE_COUNT = PHASE_DATA.length;

// 走一步并夹在时间轴两端：与 eras.ts 的 nextEraIndex 同一口径，
// 左上/右下按钮、←→ 键盘、底部阶段签三条入口共用这一处夹持。
export const nextPhaseIndex = (index: number, dir: 1 | -1) =>
  Math.min(PHASE_COUNT - 1, Math.max(0, index + dir));

// 一阶段的主题色＝该阶段最后一张建筑纸片所属朝代的 themeColor（色只存一份，仍在 FLAT_ERAS 上）：
// 夏商周取周的漆红、秦汉取汉的绛褐、隋唐取唐的朱砂、宋元取元的钴蓝、明清取清的松绿。
// 导航按钮 hover、当前阶段签与卷首题签的高亮都读它，组件侧不写任何朝代色。
export const phaseThemeColor = (phase: Phase): string => {
  const buildings = phase.items.filter((item): item is PhaseBuilding => item.type === 'building');
  const last = buildings[buildings.length - 1];
  return eraById(last.eraId)?.themeColor ?? '#8c7a46';
};

// 该阶段的主角立牌（每阶段恰一只，phases.test.ts 钉住）。
export const phaseCharacter = (phase: Phase): PhaseCharacter =>
  phase.items.find((item): item is PhaseCharacter => item.type === 'character') ?? HERO;

// 反查：某个朝代落在第几页。建造纸片跨页唯一，故此函数是「进得去就回得来」的不变量锚点。
export const phaseIndexOfEra = (eraId: string): number => {
  const index = PHASE_DATA.findIndex(p => p.items.some(i => i.type === 'building' && i.eraId === eraId));
  return index >= 0 ? index : 0;
};