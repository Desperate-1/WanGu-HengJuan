import type { Dynasty, Artifact } from '../types';

// Task 9：模型已上传 Qoder Sites Storage（私有桶），经 Function 公共读路由稳定访问。
// 本地 /models/ 副本保留为离线兜底（见 localModelUrls），随 dist 一起打包。
export const assetModelUrl = (file: string): string => `/functions/v1/app/api/assets/models/${file}`;

export const localModelUrls: Record<string, string> = {
  a1: '/models/placeholder-jue.glb',
  a2: '/models/placeholder-bianzhong.glb',
  a3: '/models/placeholder-bingmayong.glb',
  a4: '/models/placeholder-tangsancai.glb',
};

export const seedDynasties: Dynasty[] = [
  { id: 'd1', name: '夏商周', order: 1, period: '约前2070–前256', narrative: '青铜时代：礼与乐铸成秩序。（占位引言，待 B 撰写）', unlockCondition: '浏览全部文物并成功触发一次标杆用途' },
  { id: 'd2', name: '秦汉', order: 2, period: '前221–220', narrative: '大一统气象：事死如事生。（占位引言，待 B 撰写）', unlockCondition: '浏览全部文物' },
  { id: 'd3', name: '唐宋', order: 3, period: '618–1279', narrative: '盛世釉色：生活与审美的高峰。（占位引言，待 B 撰写）', unlockCondition: '浏览全部文物' },
];

export const seedArtifacts: Artifact[] = [
  {
    id: 'a1', dynastyId: 'd1', name: '青铜爵（占位模型）', modelUrl: assetModelUrl('placeholder-jue.glb'),
    hasUseInteraction: true, license: 'placeholder：待 B sourcing 并留凭证',
    gestureAction: { gesture: 'wave', animation: 'warm-wine', feedbackText: '酒香渐暖——商人以爵温酒祭神，礼由此成。（占位，待 B 终审）' },
    infoCard: { dynasty: '商周', usage: '温酒/饮酒礼器', craft: '块范法铸造', story: '爵是商周礼制中的酒器，三足可加热。（占位知识卡，待 B 按模板撰写）' },
  },
  {
    id: 'a2', dynastyId: 'd1', name: '编钟（占位模型）', modelUrl: assetModelUrl('placeholder-bianzhong.glb'),
    hasUseInteraction: true, license: 'placeholder：待 B sourcing 并留凭证',
    gestureAction: { gesture: 'wave', animation: 'bell-ring', feedbackText: '钟声悠扬——金石以和，礼乐相成。（占位，待 B 终审）' },
    infoCard: { dynasty: '战国', usage: '打击乐器', craft: '范铸+调音', story: '曾侯乙编钟一钟双音。（占位知识卡，待 B 撰写）' },
  },
  {
    id: 'a3', dynastyId: 'd2', name: '兵马俑（占位模型）', modelUrl: assetModelUrl('placeholder-bingmayong.glb'),
    hasUseInteraction: false, license: 'placeholder：待 B sourcing 并留凭证',
    infoCard: { dynasty: '秦', usage: '帝陵陪葬军阵', craft: '陶塑+彩绘', story: '千人千面的地下军团。（占位知识卡，待 B 撰写）' },
  },
  {
    id: 'a4', dynastyId: 'd3', name: '唐三彩（占位模型）', modelUrl: assetModelUrl('placeholder-tangsancai.glb'),
    hasUseInteraction: false, license: 'placeholder：待 B sourcing 并留凭证',
    infoCard: { dynasty: '唐', usage: '随葬明器', craft: '低温铅釉陶', story: '黄绿褐三彩流动交融。（占位知识卡，待 B 撰写）' },
  },
];