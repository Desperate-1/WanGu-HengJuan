import { describe, it, expect } from 'vitest';
import { ERA_ORDER } from './eras';
import {
  FORGE_SHAPES, FORGE_MATERIALS, FORGE_PATTERNS,
  artifactName, choicesComplete, draftTiga, isRead, provenanceLabel,
  shapeById, materialById, patternById,
  type Provenance,
} from './forge';
import { EMPTY_FORGE, readForgeRecord, hasDraft, type ForgeRecord } from '../services/forgeState';

// 第十二卷数据在渲染层没有兜底：出处朝代写错一个字，题跋标注的灰/金就判错。
// 故把「形状」在此钉死——出处必须指向 ERA_ORDER 内的真朝代，短注必须成句（12–18 字），
// 印面必须恰两字（款印竖排两格），栏内图章必须单字，释义必须为审核定稿（逐字断言关键句）。
const ALL: readonly (Provenance & { id: string; chip: string })[] = [...FORGE_SHAPES, ...FORGE_MATERIALS, ...FORGE_PATTERNS];

describe('第十二卷 · 形材纹数据', () => {
  it('形六项、材六项、纹七项，id 唯一', () => {
    expect(FORGE_SHAPES).toHaveLength(6);
    expect(FORGE_MATERIALS).toHaveLength(6);
    expect(FORGE_PATTERNS).toHaveLength(7);
    const ids = ALL.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('出处朝代全部落在 ERA_ORDER 内（已阅判定复用长卷 visited）', () => {
    for (const o of ALL) {
      expect(ERA_ORDER, o.id).toContain(o.era);
      expect(o.artifact.length, o.id).toBeGreaterThan(1);
    }
  });

  it('短注 12–18 字（含标点），图章单字', () => {
    for (const o of ALL) {
      expect(o.note.length, `${o.id}:${o.note}`).toBeGreaterThanOrEqual(12);
      expect(o.note.length, `${o.id}:${o.note}`).toBeLessThanOrEqual(18);
      expect(o.chip.length, o.id).toBe(1);
    }
  });

  it('六形印面恰两字，且与任务书定值一致', () => {
    const seals = Object.fromEntries(FORGE_SHAPES.map((s) => [s.id, s.seal]));
    expect(seals).toEqual({ ding: '三足', hu: '提梁', ping: '莲口', zhan: '兔毫', deng: '长信', zhong: '编钟' });
    for (const s of FORGE_SHAPES) expect(s.seal.length, s.id).toBe(2);
  });

  it('出处文物与任务书定值一致（形/材/纹逐条）', () => {
    const pick = (arr: readonly (Provenance & { id: string })[]) =>
      Object.fromEntries(arr.map((o) => [o.id, `${o.era}:${o.artifact}`]));
    expect(pick(FORGE_SHAPES)).toEqual({
      ding: 'shang:后母戊鼎', hu: 'tang:舞马衔杯银壶', ping: 'qing:珐琅彩花卉纹瓶',
      zhan: 'song:建窑兔毫盏', deng: 'han:长信宫灯', zhong: 'shang:编钟',
    });
    expect(pick(FORGE_MATERIALS)).toEqual({
      qingtong: 'shang:青铜爵', qingci: 'song:汝窑莲花式温碗', baiyu: 'zhou:玉组佩',
      zisha: 'qing:宜兴紫砂壶', tao: 'qin:兵马俑', jin: 'ming:三龙二凤冠',
    });
    expect(pick(FORGE_PATTERNS)).toEqual({
      yunlei: 'shang:后母戊鼎', qiequ: 'zhou:大盂鼎', lianban: 'sui:青瓷莲花尊',
      chanzhi: 'yuan:青花鬼谷子下山图罐', guwen: 'zhou:玉组佩',
      shuibo: 'qing:广彩十三行外销盘', sumian: 'ming:甜白釉僧帽壶',
    });
  });

  it('六材质带平涂三阶色与颗粒类型（无纹样字段）', () => {
    for (const m of FORGE_MATERIALS) {
      for (const c of [m.base, m.deep, m.pale]) expect(c, m.id).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(['patina', 'crackle', 'mist', 'sand', 'wheel', 'glint'], m.id).toContain(m.grain);
    }
  });

  it('释义为审核定稿（抽查关键句逐字）', () => {
    expect(shapeById('ding').gloss).toBe('三足鼎的形制取意于商周青铜礼器。三足承重，双耳可穿绳提举，多用于祭祀和宴飨。');
    expect(shapeById('deng').gloss).toBe('长信灯的形制取意于汉代长信宫灯。灯体设灯盘与烟道，可拆洗，多用于室内照明。');
    expect(materialById('zisha').gloss).toBe('紫砂是一种质地细腻的陶土，烧成后呈紫褐色，表面哑光。宜兴紫砂壶多不施釉，以泥色和器形为主。');
    expect(patternById('sumian').gloss).toBe('素面器物不施纹样，以釉色和器形为主；明·甜白釉僧帽壶是素面瓷器的代表之一。');
    for (const o of ALL) expect(o.gloss.length, o.id).toBeGreaterThan(20);
  });

  it('按 id 查表：表内命中、表外回落首项', () => {
    expect(shapeById('deng').name).toBe('长信灯');
    expect(materialById('jin').name).toBe('金');
    expect(patternById('yunlei').name).toBe('云雷');
    expect(shapeById('nope' as never).id).toBe(FORGE_SHAPES[0].id);
  });
});

describe('第十二卷 · 器名与草稿题跋', () => {
  it('器名 = [材]·[纹]·[形名]（任务书例：青铜·云雷·三足鼎）', () => {
    expect(artifactName('qingtong', 'yunlei', 'ding')).toBe('青铜·云雷·三足鼎');
    expect(artifactName('jin', 'chanzhi', 'ding')).toBe('金·缠枝·三足鼎');
  });

  it('出处短语带朝代名，未阅加（未阅）、已阅不加', () => {
    const visited = { shang: '2026-01-01T00:00:00.000Z' };
    const ding = shapeById('ding');
    expect(isRead('shang', visited)).toBe(true);
    expect(isRead('tang', visited)).toBe(false);
    expect(provenanceLabel(ding, visited)).toBe('商·后母戊鼎');
    expect(provenanceLabel(shapeById('hu'), visited)).toBe('唐·舞马衔杯银壶（未阅）');
  });

  it('素面来源特例：素面（明·甜白釉僧帽壶），未阅再加（未阅）', () => {
    expect(provenanceLabel(patternById('sumian'), { ming: 'x' })).toBe('素面（明·甜白釉僧帽壶）');
    expect(provenanceLabel(patternById('sumian'), {})).toBe('素面（明·甜白釉僧帽壶）（未阅）');
  });

  it('三样未选齐不出草稿；选齐出三行：材取→形摹→纹拟、器名、落款定值', () => {
    expect(choicesComplete({ shape: null, material: null, pattern: null })).toBe(false);
    expect(draftTiga({ shape: 'ding', material: null, pattern: null }, {})).toBeNull();

    const choices = { shape: 'ding' as const, material: 'jin' as const, pattern: 'yunlei' as const };
    expect(choicesComplete(choices)).toBe(true);
    const tiga = draftTiga(choices, { shang: 'x', ming: 'y' });
    expect(tiga).not.toBeNull();
    expect(tiga![0]).toBe('材取明·三龙二凤冠，形摹商·后母戊鼎，纹拟商·后母戊鼎');
    expect(tiga![1]).toBe('金·云雷·三足鼎');
    expect(tiga![2]).toBe('丙午冬，阅卷人记');

    // 未阅出处逐条带（未阅）
    const cold = draftTiga(choices, {})!;
    expect(cold[0]).toBe('材取明·三龙二凤冠（未阅），形摹商·后母戊鼎（未阅），纹拟商·后母戊鼎（未阅）');

    // 素面入题跋：纹拟素面（明·甜白釉僧帽壶）
    const plain = draftTiga({ shape: 'hu', material: 'baiyu', pattern: 'sumian' }, { ming: 'x', zhou: 'y', tang: 'z' })!;
    expect(plain[0]).toBe('材取周·玉组佩，形摹唐·舞马衔杯银壶，纹拟素面（明·甜白釉僧帽壶）');
  });
});

describe('第十二卷 · 本地存档', () => {
  it('node 环境无 localStorage：读取回落空档、不抛错', () => {
    const rec = readForgeRecord();
    expect(rec.choices).toEqual({ shape: null, material: null, pattern: null });
    expect(rec.draft).toBeNull();
    expect(rec.sealed).toBeNull();
  });

  it('草稿判定：未选任何一样不算草稿；选了一样且未落印即算', () => {
    expect(hasDraft(EMPTY_FORGE)).toBe(false);
    const one: ForgeRecord = { ...EMPTY_FORGE, choices: { shape: 'ding', material: null, pattern: null } };
    expect(hasDraft(one)).toBe(true);
    const sealed: ForgeRecord = {
      ...one,
      sealed: { name: 'n', tiga: ['a', 'b', 'c'], seal: '三足', sealedAt: 'x' },
    };
    expect(hasDraft(sealed)).toBe(false);
  });
});