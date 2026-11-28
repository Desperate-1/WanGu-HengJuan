// 第十二卷 · 制器尚象：形／材／纹三栏数据与派生规则，全部纯数据、不认识 React。
// 出处只记「来源朝代（EraId）＋文物名」，已阅判定复用长卷 visited（eraById 反查朝代名），
// 灰／金之别在渲染层查 visited，这里不存第二份进度。
// 印面二字取形名核心（鼎=三足、壶=提梁、瓶=莲口、盏=兔毫、灯=长信、钟=编钟），任务书定值。
// gloss 为造物页右半下部三行释义（审核定稿文案，一字不改）。
import { eraById, type EraId } from './eras';

export type ShapeId = 'ding' | 'hu' | 'ping' | 'zhan' | 'deng' | 'zhong';
export type MaterialId = 'qingtong' | 'qingci' | 'baiyu' | 'zisha' | 'tao' | 'jin';
export type PatternId = 'yunlei' | 'qiequ' | 'lianban' | 'chanzhi' | 'guwen' | 'shuibo' | 'sumian';

// 出处：来源文物所属朝代决定题跋标注的灰（未阅）／金（已阅）
export interface Provenance {
  era: EraId;
  artifact: string;
  // 短注 12–18 字（forge.test.ts 逐条断言字数）
  note: string;
  // 造物释义（14–15px 淡墨两行，任务书审核定稿）
  gloss: string;
}

export interface ForgeShape extends Provenance {
  id: ShapeId;
  chip: string;
  name: string;
  // 落印款印的印面二字
  seal: string;
}

// 材质只改颜色＋极细表面颗粒/明度，不加任何可读纹样：
// grain 决定颗粒的密度/明度取向，渲染层只做 1px 级散点，不做图案。
export type GrainId = 'patina' | 'crackle' | 'mist' | 'sand' | 'wheel' | 'glint';

export interface ForgeMaterial extends Provenance {
  id: MaterialId;
  chip: string;
  name: string;
  // 平涂三阶色（PatternArt 据此换色）
  base: string;
  deep: string;
  pale: string;
  grain: GrainId;
}

export interface ForgePattern extends Provenance {
  id: PatternId;
  chip: string;
  name: string;
}

export const FORGE_SHAPES: readonly ForgeShape[] = [
  { id: 'ding', chip: '鼎', name: '三足鼎', seal: '三足',
    era: 'shang', artifact: '后母戊鼎', note: '八百公斤一炉铸，王权之重',
    gloss: '三足鼎的形制取意于商周青铜礼器。三足承重，双耳可穿绳提举，多用于祭祀和宴飨。' },
  { id: 'hu', chip: '壶', name: '提梁壶', seal: '提梁',
    era: 'tang', artifact: '舞马衔杯银壶', note: '锤揲成皮囊形，舞马衔杯祝寿',
    gloss: '提梁壶的形制取意于商周至汉代的壶。提梁便于提携，器身多用于盛酒或注水。' },
  { id: 'ping', chip: '瓶', name: '莲口瓶', seal: '莲口',
    era: 'qing', artifact: '珐琅彩花卉纹瓶', note: '瓷胎画珐琅，彩料自西洋来',
    gloss: '莲口瓶的口沿作莲瓣状，器身小口、长颈、丰腹。此类器形多用于陈设。' },
  { id: 'zhan', chip: '盏', name: '兔毫盏', seal: '兔毫',
    era: 'song', artifact: '建窑兔毫盏', note: '釉中铁晶流成兔毫，茶色贵白',
    gloss: '兔毫盏的形制取意于宋代建窑茶盏。盏壁较厚，釉面析出兔毫状结晶，多用于点茶。' },
  { id: 'deng', chip: '灯', name: '长信灯', seal: '长信',
    era: 'han', artifact: '长信宫灯', note: '袖管为烟道，烛烟入腹溶于水',
    gloss: '长信灯的形制取意于汉代长信宫灯。灯体设灯盘与烟道，可拆洗，多用于室内照明。' },
  { id: 'zhong', chip: '钟', name: '编钟', seal: '编钟',
    era: 'shang', artifact: '编钟', note: '合瓦形钟体，一钟能出双音',
    gloss: '编钟的形制取意于商周青铜编钟。钟体按大小成组悬挂，敲击正鼓与侧鼓可发不同音高，多用于礼乐。' },
] as const;

export const FORGE_MATERIALS: readonly ForgeMaterial[] = [
  { id: 'qingtong', chip: '铜', name: '青铜', grain: 'patina',
    base: '#71856E', deep: '#4E5F4C', pale: '#93A48D',
    era: 'shang', artifact: '青铜爵', note: '铜锡合金，块范法一次铸成',
    gloss: '青铜是铜与锡、铅的合金，商周时期广泛用于礼器和兵器。范铸成形后，表面会逐渐形成铜锈。' },
  { id: 'qingci', chip: '瓷', name: '青瓷', grain: 'crackle',
    base: '#9DB9C0', deep: '#7A99A1', pale: '#C6D9DD',
    era: 'song', artifact: '汝窑莲花式温碗', note: '雨过天青云破处，满釉支烧',
    gloss: '青瓷以含铁釉料在还原气氛中烧成，釉色偏青。宋代汝窑、龙泉窑等都属于青瓷系统。' },
  { id: 'baiyu', chip: '玉', name: '白玉', grain: 'mist',
    base: '#EAE4D5', deep: '#CDC3AD', pale: '#F7F3E9',
    era: 'zhou', artifact: '玉组佩', note: '切磨钻孔，行步之间玉声相应',
    gloss: '白玉是软玉的一种，质地温润，呈半透明。商周至汉代的玉器多用于礼制和佩饰。' },
  { id: 'zisha', chip: '砂', name: '紫砂', grain: 'sand',
    base: '#8A5A46', deep: '#69402F', pale: '#AB7E67',
    era: 'qing', artifact: '宜兴紫砂壶', note: '泥片镶接拍身筒，不假模具',
    gloss: '紫砂是一种质地细腻的陶土，烧成后呈紫褐色，表面哑光。宜兴紫砂壶多不施釉，以泥色和器形为主。' },
  { id: 'tao', chip: '陶', name: '陶', grain: 'wheel',
    base: '#B08A63', deep: '#8C6947', pale: '#CBA985',
    era: 'qin', artifact: '兵马俑', note: '泥塑先烧彩绘后加，千人千面',
    gloss: '陶器以黏土成形后烧制，胎体较疏松，表面多不施釉或施低温釉。秦兵马俑、唐三彩都属于陶制品。' },
  { id: 'jin', chip: '金', name: '金', grain: 'glint',
    base: '#C5A059', deep: '#9C7B3C', pale: '#E2C98E',
    era: 'ming', artifact: '三龙二凤冠', note: '金丝累珠细至毫发，点翠贴云',
    gloss: '金是延展性较好的金属，可锤揲、拉丝、錾刻。明代凤冠以金丝累珠，是金工的代表之一。' },
] as const;

export const FORGE_PATTERNS: readonly ForgePattern[] = [
  { id: 'yunlei', chip: '云', name: '云雷',
    era: 'shang', artifact: '后母戊鼎', note: '回旋线条作底纹，口沿腹部常见',
    gloss: '云雷纹是商周青铜器上常见的几何纹样，以回旋的线条组成，多饰于口沿和腹部作为底纹。' },
  { id: 'qiequ', chip: '窃', name: '窃曲',
    era: 'zhou', artifact: '大盂鼎', note: '回旋曲线带状边饰，西周常见',
    gloss: '窃曲纹以回旋的曲线组成，常见于西周青铜器的口沿和腹部，多作带状边饰。' },
  { id: 'lianban', chip: '莲', name: '莲瓣',
    era: 'sui', artifact: '青瓷莲花尊', note: '层叠花瓣为单元，饰腹部座部',
    gloss: '莲瓣纹以层叠的花瓣为单元，常见于南北朝至隋唐的瓷器，多饰于器物的腹部和座部。' },
  { id: 'chanzhi', chip: '缠', name: '缠枝',
    era: 'yuan', artifact: '青花鬼谷子下山图罐', note: '枝蔓花朵连续不断，多作主纹',
    gloss: '缠枝纹以连续的枝蔓和花朵组成，常见于元明清瓷器，多作为器腹的主纹。' },
  { id: 'guwen', chip: '谷', name: '谷纹',
    era: 'zhou', artifact: '玉组佩', note: '谷粒凸起排列整齐，多饰璧璜',
    gloss: '谷纹是周汉玉器上常见的纹样，由排列整齐的谷粒状凸起组成，多饰于玉璧、玉璜等器。' },
  { id: 'shuibo', chip: '水', name: '水波',
    era: 'qing', artifact: '广彩十三行外销盘', note: '波浪线条连续，多在下腹足部',
    gloss: '水波纹以连续的波浪线条组成，常见于瓷器和织物的边饰，多位于器物的下腹或足部。' },
  { id: 'sumian', chip: '素', name: '素面',
    era: 'ming', artifact: '甜白釉僧帽壶', note: '不施纹样，以釉色器形为主',
    gloss: '素面器物不施纹样，以釉色和器形为主；明·甜白釉僧帽壶是素面瓷器的代表之一。' },
] as const;

export const shapeById = (id: ShapeId): ForgeShape =>
  FORGE_SHAPES.find((s) => s.id === id) ?? FORGE_SHAPES[0];
export const materialById = (id: MaterialId): ForgeMaterial =>
  FORGE_MATERIALS.find((m) => m.id === id) ?? FORGE_MATERIALS[0];
export const patternById = (id: PatternId): ForgePattern =>
  FORGE_PATTERNS.find((p) => p.id === id) ?? FORGE_PATTERNS[0];

// 出处朝代名（商/唐/清…）与已阅判定：全部由 eras.ts + 长卷 visited 派生
export const eraName = (era: EraId): string => eraById(era)?.name ?? '';

export const isRead = (era: EraId, visited: Record<string, string>): boolean =>
  typeof visited[era] === 'string';

// 器名 = [材]·[纹]·[形名]，例「青铜·云雷·三足鼎」
export const artifactName = (m: MaterialId, p: PatternId, s: ShapeId): string =>
  `${materialById(m).name}·${patternById(p).name}·${shapeById(s).name}`;

// 出处短语：「商·后母戊鼎」，未阅加「（未阅）」；
// 素面特例（任务书定值）：「纹拟素面（明·甜白釉僧帽壶）」——来源写作「素面（明·甜白釉僧帽壶）」
export const provenanceLabel = (p: Provenance & { id?: string }, visited: Record<string, string>): string => {
  const base = p.id === 'sumian'
    ? `素面（${eraName(p.era)}·${p.artifact}）`
    : `${eraName(p.era)}·${p.artifact}`;
  return `${base}${isRead(p.era, visited) ? '' : '（未阅）'}`;
};

export interface ForgeChoices {
  shape: ShapeId | null;
  material: MaterialId | null;
  pattern: PatternId | null;
}

export const choicesComplete = (c: ForgeChoices): boolean =>
  c.shape !== null && c.material !== null && c.pattern !== null;

// 题跋草稿三行：① 来源（材取/形摹/纹拟 + 出处）② 器名 ③ 落款（任务书定值，不可删行、可改字）
export const draftTiga = (c: ForgeChoices, visited: Record<string, string>): [string, string, string] | null => {
  if (!choicesComplete(c) || !c.shape || !c.material || !c.pattern) return null;
  const mat = materialById(c.material);
  const shape = shapeById(c.shape);
  const pat = patternById(c.pattern);
  return [
    `材取${provenanceLabel(mat, visited)}，形摹${provenanceLabel(shape, visited)}，纹拟${provenanceLabel(pat, visited)}`,
    artifactName(c.material, c.pattern, c.shape),
    '丙午冬，阅卷人记',
  ];
};