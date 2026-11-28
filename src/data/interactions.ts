import { seedArtifacts } from './seed';

export type MotionKind = 'steam' | 'dust' | 'sweep' | 'spin' | 'lift' | 'tilt' | 'unfold' | 'rock' | 'glow' | 'shake';
export type SoundKind = 'warmWine' | 'bell' | 'bronzeLow' | 'bronzeHigh' | 'clay' | 'jade' | 'porcelain' | 'water' | 'fire' | 'fabric' | 'coin';

export interface ArtifactInteraction {
  motions: MotionKind[];
  sound: SoundKind;
  feedback: string;
  seedId?: 'a1' | 'a2';
}

const seedFeedback = (id: 'a1' | 'a2'): string =>
  seedArtifacts.find(a => a.id === id)?.gestureAction?.feedbackText ?? '';

export const INTERACTIONS: Record<string, ArtifactInteraction> = {
  juer: { motions: ['steam'], sound: 'warmWine', feedback: '三足支火，酒在爵中先暖；夏人的礼从一口热酒开始。' },
  songshi: { motions: ['sweep'], sound: 'jade', feedback: '两千片松石拼成一条龙，伏在王身上睡了四千年。' },
  taogei: { motions: ['tilt'], sound: 'water', feedback: '一倾热水入酒，鬶的袋足像鸟颈一样昂起。' },
  yazhang: { motions: ['lift'], sound: 'clay', feedback: '璋出，山川听令——这是最早的兵符之一。' },
  jue: { motions: ['steam'], sound: 'warmWine', feedback: seedFeedback('a1'), seedId: 'a1' },
  zhong: { motions: ['shake'], sound: 'bell', feedback: seedFeedback('a2'), seedId: 'a2' },
  xiaozun: { motions: ['lift'], sound: 'bronzeLow', feedback: '鸮首昂然，两足与尾三点落地；主人妇好既是王后也是主将。' },
  wuding: { motions: ['lift'], sound: 'bronzeLow', feedback: '八百公斤的鼎要二百人同炉浇铸：礼的重量就是王权的重量。' },
  ding: { motions: ['lift', 'sweep'], sound: 'bronzeLow', feedback: '二百九十一字铸在内壁：把训诫藏进器里，器就不会忘。' },
  gui: { motions: ['sweep'], sound: 'clay', feedback: '「武王伐商，甲子朝」——一件食器把克商之日钉成史实。' },
  yupei: { motions: ['rock'], sound: 'jade', feedback: '行步则玉声相和，步急声乱；礼，散在脚下。' },
  he: { motions: ['tilt'], sound: 'water', feedback: '鬯酒太烈，以玄水浇和；盉是那把斟酌的手。' },
  bingmayong: { motions: ['dust'], sound: 'clay', feedback: '陶体先烧、彩绘后加；千人千面，是地下军阵的名册。' },
  chema: { motions: ['spin'], sound: 'bronzeHigh', feedback: '销钉与活铰俱在，一车三千余件，按真车马减半而作。' },
  banliang: { motions: ['spin'], sound: 'coin', feedback: '外圆内方，重如其文；天下从此只一种字、一种钱。' },
  quan: { motions: ['lift'], sound: 'bronzeLow', feedback: '廿六字诏版：法度量则不壹者，皆明壹之。' },
  changxin: { motions: ['glow'], sound: 'fire', feedback: '宫人袖管即烟道，烛烟入腹溶于水；两千年前的环保灯。' },
  torma: { motions: ['lift', 'rock'], sound: 'bronzeHigh', feedback: '一足踏飞燕，三点受力而平衡：力学与浪漫共用一个落点。' },
  susha: { motions: ['unfold'], sound: 'fabric', feedback: '直袖长衣仅重四十九克，团起不足一握；汉缫车匀度至今难复。' },
  yuyi: { motions: ['sweep'], sound: 'jade', feedback: '两千片玉以金丝缀成衣匣，以为能锁住精气。' },
  lianhua: { motions: ['spin'], sound: 'porcelain', feedback: '莲瓣六层仰覆相重，六朝至隋的佛事都收在这一只尊里。' },
  baici: { motions: ['spin', 'sweep'], sound: 'porcelain', feedback: '相州窑把胎土淘到极细，白瓷自此与青瓷分道。' },
  youchun: { motions: ['unfold'], sound: 'fabric', feedback: '山水从此不配人物做背景；青绿一色，由此起。' },
  wuzhu: { motions: ['spin'], sound: 'coin', feedback: '置样于监、按陌计钱；钱法与运河一样，是把南北接成一处。' },
  sancai: { motions: ['spin', 'sweep'], sound: 'porcelain', feedback: '驼背铺毯，五人共奏一乐；入窑一色，出窑万彩。' },
  yinhu: { motions: ['sweep'], sound: 'bronzeHigh', feedback: '皮囊形的壶上，一匹马衔杯祝寿：粟特的形制，长安的事。' },
  liujun: { motions: ['dust'], sound: 'clay', feedback: '六匹从征之骏各据一石，最难处正是伤口。' },
  jing: { motions: ['spin'], sound: 'bronzeHigh', feedback: '瑞兽攀葡萄枝：西域果枝与中原镜背的一次合铸。' },
  ruyao: { motions: ['steam', 'spin'], sound: 'warmWine', feedback: '十瓣莲花、天青釉色，底部只留五枚芝麻钉痕。' },
  haierzhen: { motions: ['rock'], sound: 'porcelain', feedback: '童俯卧而枕其背，牙与发丝历历。' },
  tuhao: { motions: ['tilt'], sound: 'water', feedback: '茶色贵白、盏色贵黑；铁晶流成兔毫，一浮一沉都在盏里。' },
  qingming: { motions: ['unfold'], sound: 'fabric', feedback: '五米长卷过汴河；市井第一次成为画的正题。' },
  guiguzi: { motions: ['spin', 'sweep'], sound: 'porcelain', feedback: '苏麻离青画人物故事，铁锈斑深入胎骨。' },
  fuchun: { motions: ['unfold', 'sweep'], sound: 'fabric', feedback: '黄公望画了七年；此卷后经火，剩山与无用师隔江相望。' },
  falang: { motions: ['glow'], sound: 'fire', feedback: '金丝勾缠枝莲，填釉八次入八次火。' },
  wubai: { motions: ['lift'], sound: 'porcelain', feedback: '杯壁印「枢」字，是枢密府订烧的官用器。' },
  doucai: { motions: ['spin', 'sweep'], sound: 'porcelain', feedback: '釉下只勾轮廓，余色上彩入炉二次烧。' },
  xuanlu: { motions: ['glow'], sound: 'fire', feedback: '十二炼风磨铜，皮色有栗壳、茄皮、藏金诸称。' },
  fengguan: { motions: ['lift', 'sweep'], sound: 'jade', feedback: '金丝细至零点几毫米，礼制的等差落在毫发之间。' },
  tianbai: { motions: ['spin', 'glow'], sound: 'porcelain', feedback: '永乐甜白是明瓷对「一色」最干净的回答。' },
  falangcai: { motions: ['spin', 'sweep'], sound: 'porcelain', feedback: '胎在江西、画在养心殿，彩料自西洋来。' },
  cuibai: { motions: ['spin', 'sweep'], sound: 'jade', feedback: '天然的白与绿被雕成菜身菜叶：俏色是把瑕疵读成答案。' },
  zisha: { motions: ['tilt', 'steam'], sound: 'clay', feedback: '一胚紫泥不假模具，全凭拍与镶；壶随茶养。' },
  guangcai: { motions: ['spin', 'sweep'], sound: 'coin', feedback: '景德镇的胎到广州加彩：一只盘同时是餐具、账单与族徽。' },
};