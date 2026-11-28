// 朝代选择页 · 2D 梯形卷轴沙盘坐标（第十六轮任务书定值）。
// 这一份只管「摆位」，不管「内容」：朝代名/主题色/阶段仍同源 data/phases.ts 与 data/eras.ts，
// phases.ts 及其单测保持不动，任务书的新坐标单独落在这只 data.ts。
//
// 摄像机在正前方微微俯视：左上方（远）小，右下方（近）大；光源正上方微微偏左。
// 全场景纯 2D——底盘是 clip-path 裁出的梯形宣纸（CSS .ps-desk），纸片只做 scale 景深，
// 绝不做 rotateX/rotateY/perspective/preserve-3d，也不用 skew/rotate 扭曲纸片。
// 纸张厚度与光影全部由 CSS 三层 drop-shadow 兑现（左上白硬边=高光、右下黑硬边=切面厚度、
// 右下大模糊影=长投影），数据层不写任何边框/圆角/阴影。
//
// 坐标系口径：任务书给的是纸片「视觉左上角」的 left/top 百分比（舞台 .ps-stage，全屏左右各留 5%）。
// 组件只消费 slot.bottom（内联样式，不改组件），故这里用 calc 把 top 锚点精确换算成 bottom：
//   bottom = (100 - top)% - 纸高 × scale × var(--ps-piece-scale)
// 配合 .ps-slot 的 transform-origin: bottom left，缩放绕底脚生长、calc 同步补偿，
// 任意视口/任意窄屏收小倍率下，纸片视觉左上角都恰好落在任务书的 (left, top) 上。
// scale 是景深倍率（近大远小），z 是层序。
//
// 本轮群落铁律：大件居中错落、相互交叠成主视觉；所有小纸片（文物＋远景卡）散置
// 大件之间的缝隙、下方空地与画面左右边缘，绝不压住大件中央的朝代题签——
// 层序 bg(z5) < 建筑(z10–30) < 文物(z35)，文物只允许压大件的空白底边，不碰文字。
//
// 三类纸片（主角已彻底移除，不再有 character 立牌），全部走同一套 motion 浮现动画：
//   building   大纸片 —— 整块即按钮，点击 onSelect(eraId) 入卷。
//   artifact   小纸片 —— 纯装饰，z35 前景，落在大件下方/缝隙的空地处。
//   background 远景卡 —— 挂 /assets/cards/bg 的装饰底图（左山右云、随阶段换色），
//                        z5 恒居最底，分列画面左后与右后；与建筑/文物共用 initial/animate 错峰浮现。
//
// 动态布局：placeBuildings / placeArtifacts 按建筑数量分两套定值——
// 三朝卷（夏商周）与两朝卷（秦汉等）同一群落逻辑。

import type { PhaseArtifact, PhaseBuilding } from '../phases';

export interface SceneSlot {
  /** 视觉左上角在舞台上的横向百分比 */
  left: string;
  /** 由任务书 top 锚点换算的底边锚定值（calc，见文件头口径说明） */
  bottom: string;
  /** 景深倍率，绕底边左锚点缩放 */
  scale: number;
  /** 层序：bg5 < 建筑10–30 < 文物35，小件只压大件空白底边、不遮题签 */
  z: number;
  /** 景深模糊（px）：本轮任务书未赋值，纸片一律清晰，纵深交给 scale 与遮挡 */
  blur?: number;
}

/** 外层容器固定尺寸：为素材预留大空间，图片 object-contain 不拉伸 */
export const PIECE_SIZE = { w: 300, h: 400 } as const;

// 任务书 (left, top, scale, z) → SceneSlot。top 为视觉左上角纵向百分比；
// bottom 的 calc 把「纸高 × 景深 × 窄屏倍率」补偿回去，保证左上角锚定不漂移。
const slot = (left: string, top: number, scale: number, z: number): SceneSlot => ({
  left,
  bottom: `calc(${100 - top}% - ${Math.round(PIECE_SIZE.h * scale)}px * var(--ps-piece-scale, 1))`,
  scale,
  z,
});

/** 建筑三槽的角色名：back 居中靠后、mid 中左、front 右下极近最大。 */
export type BuildingRole = 'back' | 'mid' | 'front';

/** 三朝卷（夏商周）：大件居中错落、相互交叠成主视觉——
    夏中左、商中后、周右下最前，题签各自净空，小件一律让到四周缝隙。 */
export const BUILDING_SLOTS: Record<BuildingRole, SceneSlot> = {
  // 商：居中靠后
  back: slot('45%', 30, 0.9, 10),
  // 夏：中左
  mid: slot('28%', 35, 0.85, 20),
  // 周：右下，最靠前的大件。任务书参考值 left 60%，实测 1024×768（f=0.85）下
  // 周左上角压「商」题签右缘约 1px，让到 61% 后全视口题签净空（群落逻辑不变）
  front: slot('61%', 48, 1.15, 30),
};

/** 小文物两槽（三朝卷）：z35 前景，散置大件下方空地与夏商周之间的缝隙——
    A 落在夏下方的空处、B 卡在群落缝隙里，只压大件空白底边，绝不遮中央题签。 */
export const ARTIFACT_SLOTS: readonly SceneSlot[] = [
  slot('38%', 65, 0.45, 35),
  slot('52%', 60, 0.4, 35),
];

/** 两朝卷（秦汉/隋唐/宋元/明清）：同一群落逻辑——
    左朝主体中左、右朝主体右下，大件居中错落交叠，小件散置四周不挡字。 */
export const DUO_BUILDING_SLOTS: Record<'back' | 'front', SceneSlot> = {
  // 秦/隋/宋/明：主体中左
  back: slot('32%', 32, 0.9, 10),
  // 汉/唐/元/清：主体右下，更近更大
  front: slot('58%', 46, 1.15, 30),
};

/** 小文物两槽（两朝卷）：同样 z35 前景、落在大件下方空地与两朝之间的缝隙。 */
export const DUO_ARTIFACT_SLOTS: readonly SceneSlot[] = [
  slot('40%', 65, 0.45, 35),
  slot('54%', 62, 0.4, 35),
];

/** 远景卡两槽（全阶段共用）：挂 /assets/cards/bg 的装饰底图（左山右云、随阶段换色），
    作为最底层远景（z5）分列画面左后与右后，避开大件题签、平衡构图的「压舱石」。
    与建筑/文物共用同一套 motion 浮现动画（initial opacity0/y20 → animate opacity1/y0），
    随阶段层错峰入场/退场，绝不静态闪现。 */
export const BACKGROUND_SLOTS: readonly SceneSlot[] = [
  slot('15%', 30, 0.6, 5),
  slot('78%', 35, 0.7, 5),
];

export interface PlacedBuilding {
  item: PhaseBuilding;
  slot: SceneSlot;
  role: BuildingRole;
}

// buildings 来自 phases.ts，本身按时间轴排序（夏商周 / 秦汉 / …），这里只重排成景深槽位。
// 入场次序由组件把背景卡、建筑与文物合流后按 z 升序排（远的先浮现、近的后浮现），
// 再交给 staggerChildren。
export function placeBuildings(buildings: readonly PhaseBuilding[]): PlacedBuilding[] {
  if (buildings.length >= 3) {
    return [
      { item: buildings[1], slot: BUILDING_SLOTS.back, role: 'back' },
      { item: buildings[0], slot: BUILDING_SLOTS.mid, role: 'mid' },
      { item: buildings[2], slot: BUILDING_SLOTS.front, role: 'front' },
    ];
  }
  return [
    { item: buildings[0], slot: DUO_BUILDING_SLOTS.back, role: 'back' },
    { item: buildings[1], slot: DUO_BUILDING_SLOTS.front, role: 'front' },
  ];
}

export interface PlacedArtifact {
  item: PhaseArtifact;
  slot: SceneSlot;
}

// 文物槽位随建筑数量切换。三朝卷把 'juer' 稳定提到队首占 A 槽（夏下方空地）、
// 其余文物按原序补位（ES2019 排序稳定性保证）；两朝卷按原序。
export function placeArtifacts(artifacts: readonly PhaseArtifact[], buildingCount: number): PlacedArtifact[] {
  if (buildingCount >= 3) {
    const ordered = [...artifacts].sort((a, b) => Number(b.id === 'juer') - Number(a.id === 'juer'));
    return ordered.map((item, i) => ({ item, slot: ARTIFACT_SLOTS[i % ARTIFACT_SLOTS.length] }));
  }
  return artifacts.map((item, i) => ({ item, slot: DUO_ARTIFACT_SLOTS[i % DUO_ARTIFACT_SLOTS.length] }));
}