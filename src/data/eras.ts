// 朝代中心数据：长卷选择页（EraSelector）与展馆页（ArtifactView）共用同一份，避免两处各写一份而漂移。
//
// 两层结构：
//   ERA_GROUPS —— 大时代（夏商周／秦汉／隋唐／宋元／明清），只出一句话 groupSummary。
//   FLAT_ERAS  —— 渲染用的扁平数组，下标 0＝最早（夏），逐条变晚。
//                 长卷自屏幕最下方（远古）向上（近现代）排，故「下标越大越靠卷顶」＝「越靠近当代」，
//                 方向语义只在这一处定义：顶部热区＝下标 +1，底部热区＝下标 −1。
//
// logo 只存一段 SVG path 的 d（自绘坐标 0 0 48 48，白描轮廓、无填充），本体由选择页描一遍线框；
// 换上真容时只替换这张 path，数据层不必认识 React。
//
// ERA_DATA —— 朝代细化层（themeColor／desc／artifacts），展馆页据此上色并把 artifacts 铺成星轨圆盘。
//              themeColor 只存一份（在 FLAT_ERAS 上），ERA_DATA 组装时从源头取，改一处两边同步。
//              三层分工：分组表出一句话总纲，FLAT_ERAS 供长卷逐格取景，ERA_DATA 供展馆落色与列器。
export type EraGroupId = 'bronze' | 'imperial' | 'golden' | 'elegant' | 'late';

export interface EraGroup {
  id: EraGroupId;
  name: string;
  groupSummary: string;
  // 大时代自身的起止：具体朝代的 timeline 只到一朝，引言要说的是整段
  span: string;
}

export interface FlatEra {
  id: string;
  name: string;
  groupId: EraGroupId;
  groupSummary: string;
  timeline: string;
  logo: string;
  // 朝代主题色：低饱和矿物色（土/铜/漆/墨/青/朱砂），落在宣纸 #F4F1EA 上只作细线与题签高亮，不作大面积底色
  themeColor: string;
}

export const ERA_GROUPS: readonly EraGroup[] = [
  { id: 'bronze', name: '夏商周', groupSummary: '青铜时代：礼与乐铸成秩序。', span: '约前2070 — 前256' },
  { id: 'imperial', name: '秦汉', groupSummary: '大一统帝国：车同轨，书同文。', span: '前221 — 220' },
  { id: 'golden', name: '隋唐', groupSummary: '大唐盛世：万国来朝，气象万千。', span: '581 — 907' },
  { id: 'elegant', name: '宋元', groupSummary: '市井与山水：雅致走入日常。', span: '960 — 1368' },
  { id: 'late', name: '明清', groupSummary: '工匠与园林：器物汇入世俗繁华。', span: '1368 — 1912' },
];

// 每条自带 groupSummary：选择页只读当前视口中心那一条，左上角的文案与卷面因此永远同源自洽，
// 不需要在渲染处再查一次分组表（分组表改了却忘了同步这里，就是漂移的起点）。
export const FLAT_ERAS = [
  {
    id: 'xia', name: '夏', groupId: 'bronze', timeline: '约前2070 — 前1600',
    groupSummary: '青铜时代：礼与乐铸成秩序。',
    themeColor: '#A67B5B', // 陶土黄：未上釉的泥色
    // 陶鼎：口沿、两立耳、垂腹、三足
    logo: 'M13 17h22M17 17v-6M31 17v-6M14 17q10 17 20 0M18 26v9M24 28v8M30 26v9',
  },
  {
    id: 'shang', name: '商', groupId: 'bronze', timeline: '约前1600 — 前1046',
    groupSummary: '青铜时代：礼与乐铸成秩序。',
    themeColor: '#6B7B6F', // 青铜绿：千年铜锈
    // 编钟：悬钮、横梁、钟体与钟口
    logo: 'M24 5v6M15 11h18M18 11v9q0 8 6 10 6-2 6-10v-9M21 24h6',
  },
  {
    id: 'zhou', name: '周', groupId: 'bronze', timeline: '前1046 — 前256',
    groupSummary: '青铜时代：礼与乐铸成秩序。',
    themeColor: '#8A3324', // 漆器暗红：礼制的朱
    // 井田：方田十字，礼制的几何
    logo: 'M12 12h24v24H12zM24 12v24M12 24h24',
  },
  {
    id: 'qin', name: '秦', groupId: 'imperial', timeline: '前221 — 前207',
    groupSummary: '大一统帝国：车同轨，书同文。',
    themeColor: '#4A4A4A', // 玄黑：秦尚水德，色取其黑
    // 关塞城垛：一条地面、三段女墙
    logo: 'M9 33h30M12 33V21h5v12M22 21h5v12M32 21h5v12M9 36h30',
  },
  {
    id: 'han', name: '汉', groupId: 'imperial', timeline: '前202 — 220',
    groupSummary: '大一统帝国：车同轨，书同文。',
    themeColor: '#6B3F3A', // 绛褐：汉漆与画像石的沉色
    // 汉阙：四阿顶、双阙身、基座
    logo: 'M10 15l14-7 14 7M16 15v19M32 15v19M24 15v19M13 34h22',
  },
  {
    id: 'sui', name: '隋', groupId: 'golden', timeline: '581 — 618',
    groupSummary: '大唐盛世：万国来朝，气象万千。',
    themeColor: '#8C8F55', // 苔黄：青瓷与绢本之间的过渡色
    // 敞肩拱桥（赵州桥）：一拱洞开、两侧敞孔、下压水面
    logo: 'M6 30q18-24 36 0M15 21h4M29 21h4M8 35h32',
  },
  {
    id: 'tang', name: '唐', groupId: 'golden', timeline: '618 — 907',
    groupSummary: '大唐盛世：万国来朝，气象万千。',
    themeColor: '#C83C23', // 朱砂：唐色之盛，全站唯一高彩度点
    // 宝相花：重轮同心、四方出蕊
    logo: 'M24 13a11 11 0 1 0 0 22 11 11 0 0 0 0-22M24 19a5 5 0 1 0 0 10 5 5 0 0 0 0-10M24 6v7M24 35v7M6 24h7M35 24h7',
  },
  {
    id: 'song', name: '宋', groupId: 'elegant', timeline: '960 — 1279',
    groupSummary: '市井与山水：雅致走入日常。',
    themeColor: '#69838C', // 天青：雨过云破处（原 #87A8B3 压深 22%，题签对比由 2.3:1 提到 3.3:1）
    // 远山浅绛：圆肩主峰配低峦，下拖一道水面（两枚等高等尖的峰会被读成帆船）
    logo: 'M4 30q9-19 18-6 9-13 18 6M8 36h32',
  },
  {
    id: 'yuan', name: '元', groupId: 'elegant', timeline: '1271 — 1368',
    groupSummary: '市井与山水：雅致走入日常。',
    themeColor: '#3B546E', // 青花钴料：自西域来的「苏麻离青」
    // 青花罐：小口、丰肩、收腹
    logo: 'M19 11h10M21 11v4q-8 5-8 12 0 9 11 9t11-9q0-7-8-12v-4',
  },
  {
    id: 'ming', name: '明', groupId: 'late', timeline: '1368 — 1644',
    groupSummary: '工匠与园林：器物汇入世俗繁华。',
    themeColor: '#948443', // 橄榄金：原暗金 #A88C3C 向明清中点 #7B7B4C 中和 45%
    // 梅瓶：短颈、削肩、玉壶春之收
    logo: 'M20 10h8M24 10v5M19 16q-5 7-5 12 0 8 10 8t10-8q0-5-5-12-5-3-10 0',
  },
  {
    id: 'qing', name: '清', groupId: 'late', timeline: '1644 — 1912',
    groupSummary: '工匠与园林：器物汇入世俗繁华。',
    themeColor: '#627254', // 灰绿：原松绿 #4E6B5B 向明清中点 #7B7B4C 中和 45%
    // 如意：云头三折、下拖长柄
    logo: 'M24 12q-9 1-9 8 0 6 9 9 9-3 9-9 0-7-9-8M24 29v9M20 38h8',
  },
] as const satisfies readonly FlatEra[];

export type EraId = (typeof FLAT_ERAS)[number]['id'];

export const ERA_ORDER: EraId[] = FLAT_ERAS.map(era => era.id);

export const eraById = (id: EraId) => FLAT_ERAS.find(era => era.id === id);
export const groupById = (id: EraGroupId) => ERA_GROUPS.find(group => group.id === id);

// 朝代所属大时代：FLAT_ERAS 的 groupId 与 ERA_GROUPS 一一对应（eras.test.ts 逐条断言），
// 找不到只可能来自被改坏的数据，此时回落首组而不是让展馆页各自写一层 ?? 兜底。
export const groupOf = (id: EraId): EraGroup =>
  ERA_GROUPS.find(group => group.id === eraById(id)?.groupId) ?? ERA_GROUPS[0];

// 走一步并夹在时间轴两端：dir=+1 走向近现代（卷顶），dir=-1 回到远古（卷底）。
// 夹持写在这里而不是散在各个热区里，顶部／底部／键盘三条入口才不会各说各话。
export const nextEraIndex = (index: number, dir: 1 | -1) =>
  Math.min(FLAT_ERAS.length - 1, Math.max(0, index + dir));

/* ——————————————————————————————————————————————
   ERA_DATA · 朝代细化层
   为什么与 FLAT_ERAS 同源组装，而不是整份手写：id／eraName／timeline／themeColor 一旦在两处各写一遍，
   改卷面而忘改圆盘，展馆的主题色就会和长卷上那一格错位。这里只写「卷面没有的东西」（desc 与器物），
   其余四字段由组装时从 FLAT_ERAS 取，一致性由 eras.test.ts 逐条断言。
   —————————————————————————————————————————————— */

// 圆盘上的一件器物：label 上盘（取两字为签），后四项进中列知识卡
export interface EraArtifact {
  id: string;
  label: string;
  dynasty: string;
  usage: string;
  craft: string;
  story: string;
}

export interface EraContent {
  desc: string;
  artifacts: EraArtifact[];
}

export interface EraData extends EraContent {
  id: EraId;
  eraName: string;
  timeline: string;
  themeColor: string;
}

// 每朝的 desc 是这一朝自己的话（groupSummary 说「大时代」，desc 说「这一格」），器物各朝不少于四件。
const ERA_CONTENT: Record<EraId, EraContent> = {
  xia: {
    desc: '王朝初立：陶与铜之间，礼有了形状。',
    artifacts: [
      { id: 'juer', label: '乳钉纹铜爵', dynasty: '夏（二里头）', usage: '温酒行礼', craft: '多范合铸',
        story: '壁薄如纸、三足支火，是迄今所见最早的青铜容器之一，出土时被称作「华夏第一爵」。' },
      { id: 'songshi', label: '绿松石龙形器', dynasty: '夏（二里头）', usage: '王室权饰', craft: '细片镶嵌',
        story: '两千余片绿松石拼出龙身与龙鳞，出土时正压在墓主骨架之上，龙与王同眠四千年。' },
      { id: 'taogei', label: '白陶鬶', dynasty: '夏（二里头）', usage: '注水温酒', craft: '白陶袋足捏塑',
        story: '袋足如鸟颈昂起，把手一倾热水即入——宴饮之前先温其酒，礼从实用里长出来。' },
      { id: 'yazhang', label: '牙璋', dynasty: '夏（二里头）', usage: '发兵祭山川', craft: '线割磨钻',
        story: '端刃分叉如山字，二里头的牙璋随礼制远播至蜀地与岭南，是最早的符信之一。' },
    ],
  },
  shang: {
    desc: '青铜时代：饕餮铸在鼎上，卜问写在骨上。',
    artifacts: [
      { id: 'jue', label: '青铜爵', dynasty: '商', usage: '温酒', craft: '块范法',
        story: '三足可支火加温，流口倾酒入神；商人的礼是从酒气与铜色里凝成的。' },
      { id: 'zhong', label: '编钟', dynasty: '商', usage: '礼乐', craft: '合瓦形',
        story: '钟口如合两片瓦，侧鼓与正鼓能出两个音，一钟双音由此开了头。' },
      { id: 'xiaozun', label: '妇好鸮尊', dynasty: '商', usage: '盛酒', craft: '分铸再接',
        story: '猫头鹰昂首而立，两足与尾垂构成三点支撑；墓主妇好是武丁的王后，也是统兵的主将。' },
      { id: 'wuding', label: '后母戊鼎', dynasty: '商', usage: '祭祀', craft: '块范浑铸',
        story: '重八百余公斤，需二百余人同炉同时浇铸，范一次用坏一次，是王权力量的度量衡。' },
    ],
  },
  zhou: {
    desc: '列鼎列钟：以礼乐为天下立序。',
    artifacts: [
      { id: 'ding', label: '大盂鼎', dynasty: '周（西周）', usage: '祀先', craft: '块范法',
        story: '内壁铭二百九十一字，周王以商亡之鉴诰诫贵族盂——藏礼于器，也藏训于文。' },
      { id: 'gui', label: '利簋', dynasty: '周（西周）', usage: '盛黍稷', craft: '范铸',
        story: '铭文「武王伐商，甲子朝」与历表相合，一件食器把克商之日钉成了可证的史实。' },
      { id: 'yupei', label: '玉组佩', dynasty: '周（西周）', usage: '节步明礼', craft: '切磨钻孔',
        story: '数串玉璜与珠相衔，行步时玉声相应；步急则声乱，礼就散在脚下。' },
      { id: 'he', label: '凤纹盉', dynasty: '周（西周）', usage: '调酒和之', craft: '范铸提梁',
        story: '鬯酒太烈，以玄水浇和，盉正是那把斟酌的手——礼之所贵，在不及与不过之间。' },
    ],
  },
  qin: {
    desc: '一法度衡石丈尺：车同轨，书同文。',
    artifacts: [
      { id: 'bingmayong', label: '兵马俑', dynasty: '秦', usage: '帝陵陪葬军阵', craft: '分段泥塑加烧',
        story: '陶体先烧、彩绘后加，出土时甲衣朱绿犹可辨；千人千面，是地下军阵的名册。' },
      { id: 'chema', label: '铜车马', dynasty: '秦', usage: '御驾象生', craft: '铸造＋錾刻＋活铰',
        story: '舆、辕、辔、伞皆按真实车马减半而作，销钉与铰链可转动，一车含三千余件。' },
      { id: 'banliang', label: '半两钱', dynasty: '秦', usage: '通行货币', craft: '范铸方孔',
        story: '外圆内方，重如其文；钱文从此不再写地名，天下只有一种字、一种钱。' },
      { id: 'quan', label: '秦权诏版', dynasty: '秦', usage: '平准衡石', craft: '铸铜刻诏',
        story: '权上嵌诏版，廿六字告天下「法度量则不壹歉疑者，皆明壹之」；标准器送到县，就是政令送到县。' },
    ],
  },
  han: {
    desc: '大一统的日常：事死如事生，器以象其居。',
    artifacts: [
      { id: 'changxin', label: '长信宫灯', dynasty: '汉（西汉）', usage: '室内照明', craft: '铜铸错金＋导烟',
        story: '宫人袖管即烟道，烛烟入腹溶于水，是两千年前的环保灯；灯体可拆洗，六片铜构件各自为用。' },
      { id: 'torma', label: '铜奔马', dynasty: '汉（东汉）', usage: '仪仗明器', craft: '分铸合范',
        story: '一足踏飞燕，三点受力而平衡；力学与浪漫共用一个落点，成了中国旅游的标志。' },
      { id: 'susha', label: '素纱襌衣', dynasty: '汉（西汉）', usage: '罩于锦袍之外', craft: '单丝平纹',
        story: '直袖长衣仅重四十九克，团起来不足一握；汉缫车的转速与匀度，至今难以复制。' },
      { id: 'yuyi', label: '金缕玉衣', dynasty: '汉（西汉）', usage: '帝后殓服', craft: '玉片磨孔＋金丝编缀',
        story: '两千余片玉以金丝连成衣匣，以为能锁住精气；制度写进《汉仪》，诸侯僭用即被问罪。' },
    ],
  },
  sui: {
    desc: '南北通渠：分裂三百年，被重新缝合。',
    artifacts: [
      { id: 'lianhua', label: '青瓷莲花尊', dynasty: '隋', usage: '佛寺供器', craft: '堆塑贴花＋青釉',
        story: '六朝至隋的佛事之盛都在这一只尊里：莲瓣六层自上而下，仰覆相重，窑口南北皆有作。' },
      { id: 'baici', label: '白瓷双系罐', dynasty: '隋', usage: '盛储随用', craft: '北方白瓷',
        story: '隋代相州窑把胎土淘到极细，白瓷自此与青瓷分道，为唐之邢窑、宋之定窑开了路。' },
      { id: 'youchun', label: '游春图', dynasty: '隋', usage: '案头卧游', craft: '绢本设色',
        story: '展子虔笔下的水面与人马已各得其宜，山水从此不配人物做背景，青绿一色由此起。' },
      { id: 'wuzhu', label: '开皇五铢', dynasty: '隋', usage: '通行货币', craft: '统一翻铸',
        story: '置样于监、按陌计钱，废来路杂乱的旧钱；钱法与运河一样，都是把南北接成一处的工。' },
    ],
  },
  tang: {
    desc: '万国来朝：釉色与鞍马之间尽见气象。',
    artifacts: [
      { id: 'sancai', label: '三彩骆驼载乐俑', dynasty: '唐', usage: '随葬明器', craft: '低温铅釉',
        story: '驼背铺毯，毯上五人共奏一乐；釉以黄绿褐为主，入窑一色、出窑万彩，是窑火替盛世写的注脚。' },
      { id: 'yinhu', label: '舞马衔杯银壶', dynasty: '唐', usage: '盛酒', craft: '锤揲＋錾刻鎏金',
        story: '仿游牧皮囊成形，壶上衔杯之马写的是千秋节舞马祝寿；粟特的形制、长安的事，同在一面银上。' },
      { id: 'liujun', label: '昭陵六骏', dynasty: '唐', usage: '陵前纪功', craft: '青石浅浮雕',
        story: '六匹从征之骏各据一石，赞由御制、字出阎立本之手；「飒露紫」一刻匠人凿到人马相扶，最难处正是伤口。' },
      { id: 'jing', label: '海兽葡萄镜', dynasty: '唐', usage: '照容随葬', craft: '高锡青铜范铸',
        story: '瑞兽攀葡萄枝，纹满而不乱，是西域果枝与中原镜背的一次合铸，东传日本亦被仿作。' },
    ],
  },
  song: {
    desc: '格物致知：窑火含雨过天青，市井走入画里。',
    artifacts: [
      { id: 'ruyao', label: '汝窑莲花式温碗', dynasty: '宋（北宋）', usage: '温酒注碗', craft: '满釉支烧',
        story: '十瓣莲花成器，釉作天青，底部只留五枚芝麻钉痕；传世不足九十件，宋人追求的正是这一层「雨过云破」。' },
      { id: 'haierzhen', label: '定窑孩儿枕', dynasty: '宋', usage: '寝卧清凉', craft: '白瓷模印＋刻划',
        story: '童俯卧而枕其背，牙与发丝历历；定窑覆烧、芒口包金，一器兼有匠气的巧与礼俗的暖。' },
      { id: 'tuhao', label: '建窑兔毫盏', dynasty: '宋', usage: '点茶', craft: '高铁胎＋窑变结晶',
        story: '宋人尚白沫，故茶色贵白、盏色贵黑；釉中铁晶流成兔毫，斗茶的一浮一沉都映在这只小盏里。' },
      { id: 'qingming', label: '清明上河图', dynasty: '宋（北宋）', usage: '案头观风', craft: '绢本白描设色',
        story: '五米长卷过汴河：脚店、漕船、虹桥上抢水的吆喝全在里面。市井第一次成为画的正题。' },
    ],
  },
  yuan: {
    desc: '青花大开：钴料自西来，瓷与戏文同盛。',
    artifacts: [
      { id: 'guiguzi', label: '青花鬼谷子下山图罐', dynasty: '元', usage: '陈设储藏', craft: '釉下钴彩',
        story: '以「苏麻离青」画人物故事，铁锈斑深入胎骨；元青花的大开大合，其实是贸易与戏文合上的色。' },
      { id: 'fuchun', label: '富春山居图', dynasty: '元', usage: '卧游寄隐', craft: '纸本水墨',
        story: '黄公望为师弟画七年，披麻皴一路疏淡；此卷后经火折为两段，剩山与无用师卷隔江相望。' },
      { id: 'falang', label: '掐丝珐琅鼎式炉', dynasty: '元', usage: '焚香供陈', craft: '錾铜掐丝＋点蓝',
        story: '金丝勾出缠枝莲，填釉八次入八次火；珐琅一色自西亚来，中原把它做成了礼器的形状。' },
      { id: 'wubai', label: '卵白釉「枢」府高足杯', dynasty: '元', usage: '宴饮', craft: '枢府釉卵白',
        story: '杯壁印「枢」字，是枢密府订烧的官用器；元代景德镇的白釉失透如卵，正好给青花打底。' },
    ],
  },
  ming: {
    desc: '匠成于工：宣窑一色，紫禁千门。',
    artifacts: [
      { id: 'doucai', label: '成化斗彩鸡缸杯', dynasty: '明', usage: '御前酒盏', craft: '釉下青花勾线＋釉上填彩',
        story: '子母鸡寻食于缸侧，釉下只勾轮廓，余色上彩入炉二次烧；成化斗彩薄施轻染，是明瓷最含蓄的一笔。' },
      { id: 'xuanlu', label: '铜宣德炉', dynasty: '明', usage: '焚香', craft: '十二炼风磨铜',
        story: '进口风磨铜经十二次精炼，器薄而质沉，皮色有栗壳、茄皮、藏金诸称；明人的审美被收进一炉香烟。' },
      { id: 'fengguan', label: '三龙二凤冠', dynasty: '明', usage: '后妃礼服首冠', craft: '花丝累珠＋点翠',
        story: '定陵出土，金丝细至零点几毫米，翠羽贴成云片，冠上龙凤各据其位——礼制的等差落在毫发之间。' },
      { id: 'tianbai', label: '甜白釉僧帽壶', dynasty: '明（永乐）', usage: '盛茶供佛', craft: '脱胎甜白',
        story: '釉色白如新雪而温润带甜，胎薄处可见指印；永乐甜白是明瓷对「一色」最干净的回答。' },
    ],
  },
  qing: {
    desc: '集大成之器：百工炫巧，海舶通行。',
    artifacts: [
      { id: 'falangcai', label: '珐琅彩花卉纹瓶', dynasty: '清', usage: '禁中陈设', craft: '景德镇胎＋内廷画珐琅',
        story: '胎在江西、画在养心殿，彩料自西洋来；清人把瓷与铜胎的两种工艺合在同一件器上炫其能。' },
      { id: 'cuibai', label: '翠玉白菜', dynasty: '清', usage: '寓清白于案头', craft: '因色取巧的玉作',
        story: '翡翠天然的白与绿被雕成菜身与菜叶，叶上落螽斯与蝗虫；「俏色」是把瑕疵读成答案的手艺。' },
      { id: 'zisha', label: '宜兴紫砂壶', dynasty: '清', usage: '瀹茶', craft: '泥片镶接＋拍身筒',
        story: '一胚紫泥不假模具，全凭拍与镶；壶随茶养，茶随人用，清人的日常被泡进一把小壶里。' },
      { id: 'guangcai', label: '广彩十三行外销盘', dynasty: '清', usage: '海舶贸易', craft: '白胎上金彩满绘',
        story: '景德镇的白瓷到广州加彩，按欧洲纹章与商单定制；一只盘同时是餐具、账单与族徽。' },
    ],
  },
};

// 圆盘取器、展馆上色：一次查表拿到「这一朝的全部」，组件里不再各拼各的。
export const ERA_DATA: Record<EraId, EraData> = FLAT_ERAS.reduce(
  (acc, era) => {
    const id = era.id;
    acc[id] = {
      id,
      eraName: era.name,
      timeline: era.timeline,
      themeColor: era.themeColor,
      desc: ERA_CONTENT[id].desc,
      artifacts: ERA_CONTENT[id].artifacts,
    };
    return acc;
  },
  {} as Record<EraId, EraData>,
);

// 圆盘 item 的 id 与已入库 3D 模型（data/seed.ts 的 a1 至 a4）之间的桥：
// 只有做过模型的四件器能进 ArtifactCanvas，其余器物只出知识卡与墨笔占位——数据先齐、素材后补，
// 加一件真模型时只需在此登记一行，展馆页不认识具体朝代。
export const seedModelByEraArtifact: Record<string, string> = {
  jue: 'a1',          // 青铜爵 → placeholder-jue.glb
  zhong: 'a2',        // 编钟   → placeholder-bianzhong.glb
  bingmayong: 'a3',   // 兵马俑 → placeholder-bingmayong.glb
  sancai: 'a4',       // 唐三彩 → placeholder-tangsancai.glb
};

// 44 件器物全部有模型：susha／youchun 为真图薄片（贴图取自公有领域影像），
// yuyi 为图生3D 复原示意（非三维扫描）。与原桥表 seedModelByEraArtifact 互不替代。
const ERA_ARTIFACT_MODEL_IDS = [
  'juer', 'songshi', 'taogei', 'yazhang',
  'jue', 'zhong', 'xiaozun', 'wuding',
  'ding', 'gui', 'yupei', 'he',
  'bingmayong', 'chema', 'banliang', 'quan',
  'changxin', 'torma', 'susha', 'yuyi',
  'lianhua', 'baici', 'wuzhu', 'youchun',
  'sancai', 'yinhu', 'liujun', 'jing',
  'ruyao', 'haierzhen', 'tuhao', 'qingming',
  'guiguzi', 'fuchun', 'falang', 'wubai',
  'doucai', 'xuanlu', 'fengguan', 'tianbai',
  'falangcai', 'cuibai', 'zisha', 'guangcai',
] as const;

// 发布包配额装不下 60MB 模型：本地 dev 走 public/models，线上经 Function 从 Site Storage 流式读取
// （functions/routes.mjs 的 /api/assets/models/<id>.glb 公共读白名单）。
const MODEL_BASE = import.meta.env.MODE === 'sites' ? '/functions/v1/app/api/assets/models/' : '/models/';

export const eraArtifactModelUrls: Record<string, string> = Object.fromEntries(
  ERA_ARTIFACT_MODEL_IDS.map(id => [id, `${MODEL_BASE}${id}.glb`]),
);

// 朝代 id 反查细化数据；长卷带进来的 id 若在表外（脏参数、旧链接），一律回落夏，展馆不空转。
export const eraDataById = (id: string): EraData => ERA_DATA[id as EraId] ?? ERA_DATA.xia;
