# src/data/ — 数据层

两份彼此独立的源数据（`eras.ts` / `seed.ts`），各自服务一条链路，勿混用；
`phases.ts` 是架在 `eras.ts` 之上的**构图层**，只引用、不复制画面字段。

| 文件 | 职责 |
| --- | --- |
| `eras.ts` | **朝代中心数据**，三层分工：`ERA_GROUPS`（5 个大时代，含跨度 `span`）／`FLAT_ERAS`（11 个朝代格，含 `themeColor`）／`ERA_DATA`（11 个朝代各自的下钻内容：`desc` + 至少 4 件 `artifacts`）。立体书的题辞与建筑年代读 `ERA_GROUPS`/`FLAT_ERAS`，展馆页只读 `ERA_DATA`（经 `eraDataById`）上色并列器 |
| `phases.ts` | **立体书构图层**：`PHASE_DATA` 把 11 朝分进 5 张卷面（夏商周／秦汉／隋唐／宋元／明清），每卷三类纸片 `character`（主角，五卷共享同一条 `HERO`）／`building`（大纸片，`eraId` 指回 `FLAT_ERAS`，点击入卷）／`artifact`（小纸片，纯装饰）。坐标、层序、景深、微旋转全在此；另供 `nextPhaseIndex`／`phaseThemeColor`／`phaseCharacter` 三个查表函数 |
| `seed.ts` | 展馆业务种子：`seedDynasties` / `seedArtifacts` / `localModelUrls`，走 zustand 与后端路由。**3D 模型、手势与进度仍以它为准**，`eras.ts` 里的 `label/usage/craft/story` 只是展签文案 |
| `forge.ts` | **第十二卷·图样数据层**（第三十一轮）：形/材/用各 6 项选项（chip 单字/全称/款印二字/材料三色系+质感枚举），每项出处取自 `eras.ts` 已有文物＋12–18 字短注；`artifactName`（器名=`材·用·形名`）/`provenanceLabel`（未阅加尾缀）/`draftTiga`（题跋草稿三行）等拼装函数。持久化在 `services/forgeState.ts`（`wg-forge-v1`），页面在 `features/forge/`（见其 README） |
| `eras.test.ts` | 守卫 `FLAT_ERAS` 5 项：顺序＝夏→清且 `ERA_ORDER` 与之对应、`id` 唯一且 `eraById` 可反查、分组连续（`groupId` 序列恰为 `bronze→imperial→golden→elegant→late`）且 `era.groupSummary === group.groupSummary`、四字段齐备且 `logo` 为纯白描 path 并互不重复、`nextEraIndex` 的方向与夹持 |
| `eraData.test.ts` | 守卫 `ERA_DATA` 6 项：键集＝`ERA_ORDER`、`eraName/timeline/themeColor` 逐字等于 `FLAT_ERAS`（同源）、每朝 ≥4 件且四字段齐备、器物 `id` 全局唯一、`themeColor` 为 6 位 hex 且 11 色互不相同且各通道落在 `0x20…0xd0`（风格铁律①的机械化体检）、`seedModelByEraArtifact` 的两端都存在、`eraDataById` 认不出的 id 一律回落到夏 |
| `seedDrift.test.ts` | 守卫 `dev/fixtures.mjs` 与 `seed.ts` 不漂移 |
| `phases.test.ts` | 守卫 `PHASE_DATA` 6 项：恰 5 阶段且名称/分组逐字取自 `ERA_GROUPS`、建筑合起来恰为 11 朝时间轴（顺序＝`ERA_ORDER`、名字逐字等于 `FLAT_ERAS`、每卷建筑数 `[3,2,2,2,2]`）、每卷恰一只主角且五卷逐字相同、`z` 卷内最高、每卷 ≥1 张文物小纸片且 id 卷内唯一、无 `eraId`（纯装饰）、坐标为 0–100% 且 `z≤60`／`scale∈[0.6,1.3]`／`|rotateZ|≤3`、`nextPhaseIndex` 两端夹持且 `phaseThemeColor` 恒等于该卷末位建筑朝代的 `themeColor`（五色写死对照） |

## 三层表，一条时间轴

```ts
ERA_GROUPS: [{ id:'bronze', name:'夏商周', groupSummary:'青铜时代：…', span:'约前2070 — 前256' }, …]  // 5 段
FLAT_ERAS:  [{ id:'xia', name:'夏', groupId:'bronze', timeline:'约前2070 — 前1600',
               groupSummary:'青铜时代：…', themeColor:'#A67B5B', logo:'M13 17h22…' }, …]              // 11 格
ERA_DATA:   { xia: { id:'xia', eraName:'夏', timeline:'…', themeColor:'#A67B5B',
                     desc:'王朝初立：陶与铜之间，礼有了形状。',
                     artifacts:[{ id:'juer', label:'乳钉纹铜爵', dynasty:'夏（二里头）',
                                  usage:'温酒行礼', craft:'多范合铸', story:'…' }, …] }, … }            // 11 朝 × ≥4 器
```

- **`themeColor` 只存一份，存在 `FLAT_ERAS` 上**。`ERA_DATA` 由 `FLAT_ERAS.reduce` 组装时从源头取，
  于是长卷上那枚建筑纸片与展馆那一盘永远是同一个色；改色只需改一处，测试会钉住这条等式。
- `desc` 与 `artifacts` 另存一张 `ERA_CONTENT`（按 `EraId` 索引、编译期强制 11 键齐备），
  这样「画面（名／年代／色）」与「内容（话说什么／列什么器）」分家：加文物不动 `FLAT_ERAS`，改配色不动内容。
- **`groupSummary` 在格上冗余一份**，是有意为之：左上题辞与卷面必须同源，读 `era.groupSummary` 就不需要
  在组件里再查一次 `ERA_GROUPS`，也就不可能出现「格子已换、题辞还说上一代」。测试专门盯这条等式。
- `FLAT_ERAS` 的数组顺序**就是**时间轴方向（`xia` 下标 0＝最古，`qing` 末位＝最晚），`PHASE_DATA` 的建筑
  按此顺序铺进五卷（测试钉住 `buildings.eraId === ERA_ORDER`）。立体书约定「**右／下一卷＝走向近现代、
  左／上一卷＝回到远古**」，方向只由 `nextPhaseIndex(index, dir)` 定义一次，左上／右下按钮、
  ←→／PageUp-Down、底部阶段签共用；`nextEraIndex` 仍留在 `eras.ts` 供单测与将来按朝代步进的场景。
  改顺序等于改时间轴方向，交互语义随之失效。
- `EraId` 由 `as const satisfies readonly FlatEra[]` 推出：既要字面量联合类型（`App.tsx` 的 `useState<EraId>`
  与展馆题签靠它把关），又要 `readonly` 数据不被运行时改写。**新增朝代需加一条 `FLAT_ERAS` 记录 +
  一张同键 `ERA_CONTENT` + 在 `PHASE_DATA` 对应卷里补一枚建筑纸片**（测试会钉住 11 朝不重不漏），
  展馆题签与圆盘器物随之变化。
- `logo` 只存一段 `path` 的 `d`（`viewBox="0 0 48 48"` 自绘坐标）。**立体书版暂不渲染它**——纸片现在是
  占位文字、将来换水彩真图，白描轮廓退居备用资产；`eras.test.ts` 仍守卫它是纯白描指令且 11 段互不重复。
  若将来重新起用：**小尺寸下轮廓是唯一资产**，改 `logo` 必须截图肉眼复核（丝带版的爵→鼎→编钟三轮误读
  即源于此，旧证据在 [`docs/archive/`](https://github.com/Desperate-1/WanGuHengJuan/blob/54833370b7c8dc2905eb17584a213bfc6bcff52d/docs/archive/README.md)）。
- 本项目 `tsconfig` 未开 `allowJs` 且构建走 `tsc -b`，故数据一律 `.ts`；`src/data.js` 会与同名目录争抢
  `./data` 解析结果，不要创建。任务书里的 `data.js` 落地即本文件。

## PHASE_DATA：立体书的构图层

```ts
PHASE_DATA: [{ phaseId:0, phaseName:'夏商周', groupId:'bronze', items:[
  { type:'character', id:'hero', img:'hero.png', x:'15%', y:'46%', z:50 },          // 五卷共享 HERO
  { type:'building', eraId:'xia', name:'夏', img:'eras/xia.png',
    x:'35%', y:'27%', z:18, rotateZ:-2 },                                          // 点击入卷
  { type:'artifact', id:'wuding', name:'后母戊鼎', img:'artifacts/wuding.png',
    x:'46%', y:'69%', z:40 }, … ] }, … ]                                           // 纯装饰 ×5 卷
```

- **坐标口径**：`x/y` 是纸片**底边中点**在卷面（`.ps-scroll`）上的百分比，组件用
  `translate(-50%,-100%)` 兑现——纸片「站」在坐标点上，而不是中心压在上面。`y` 越小越靠卷面上缘（远），
  越大越靠下缘（近）。
- **`z` 一值两用**：既是 CSS `z-index`（层序，谁压谁），也是景深与节奏的输入。组件侧三个公式全由它派生：
  `depthScale = item.scale ?? 0.82 + z*0.004`（近大远小，显式 `scale` 优先）、
  `riseDelay = 0.06 + z*0.008`（立起时远的先立）、`foldDelay = (50−z)*0.006`（盖下时最前的先倒）。
  主角 `z:50` 卷内最高、立起延迟另取 `HERO_RISE_DELAY = 0.55` 压轴。
- **`HERO` 只写一条**，五卷 `items` 引用同一对象（测试断言逐字相等）：主角常驻最左、不参与切换动画，
  靠「同一份数据 ＋ AnimatePresence 之外的同一只 slot」双保险。
- **`img` 全是待补的假路径**（`hero.png`／`eras/{eraId}.png`×11／`artifacts/{id}.png`×10），素材未入库前
  组件渲染占位 div，不 `import` 这些路径（Vite 对缺失资源的 import 直接构建失败）。接入点与素材要求见
  [`src/assets/README.md`](../assets/README.md)。
- **三个查表函数**：`nextPhaseIndex(index, dir)` 唯一的方向与夹持点；`phaseThemeColor(phase)` 取该卷
  **末位建筑**朝代的 `themeColor`（仍只存 `FLAT_ERAS` 一份，五色 `['#8A3324','#6B3F3A','#C83C23','#3B546E','#627254']`）；
  `phaseCharacter(phase)` 取该卷主角。题辞的 `groupSummary/span` 不在此冗余，组件经 `groupId` 回查 `ERA_GROUPS`。

## 主题色：一份色，落在细处

11 色全部取自矿物颜料（陶土黄／青铜绿／漆暗红／玄黑暗金／朱砂／天青／霁蓝…），
**每条自带一句来源注释**。它们的用法被写死在展馆页：只上细线、题签与那枚半透明的印，不作大面积底色——
`#C83C23` 这类高彩度值一旦铺成色块就顶撞风格铁律①，落在 1px 边框与 α0.55 的字上才读作「朱砂印泥」。
`eraData.test.ts` 按通道把 11 色夹在 `0x20…0xd0` 之间，防止哪天混进一只荧光绿。

> 已知取舍（已处理）：`宋` 原天青 `#87A8B3` 在宣纸底上约 2.3:1，作为 15px 题签偏浅。
> 现改为 `#69838C`（同色相压深 22%，约 3.3:1），`明` `#A88C3C`→`#948443`、`清` `#4E6B5B`→`#627254`
> 各向明清中点 `#7B7B4C` 中和 45%，让这一组读作同一时代。三处改动均为单源，长卷纸片、展馆题签同步。

## 两个查表函数

- `eraById(id)` / `groupOf(id)`：读**画面层**（名／年代／色／所属大时代与跨度），展馆页据此拼 `NarrativeIntro`。
- `eraDataById(id)`：读**内容层**，**认不出的 id 一律回落到夏**（`ERA_DATA[id as EraId] ?? ERA_DATA.xia`）——
  展馆页拿到的一定是完整可渲染的一朝，不会出现空白盘。
- `seedModelByEraArtifact`：`ERA_DATA` 的器物 id → `seed.ts` 的文物 id 的**桥**。只有 4 件接得上现有 3D 模型
  （`juer→a1`／`zhong→a2`／`bingmayong→a3`／`sancai→a4`），其余器物在展馆页退化为 `.wg-model-blank`
  的「模型待入库」细线占位。B 补来真模型时，只需往这张表里加一行，再同步 `dev/fixtures.mjs`。

校验：`npm test`（`eras.test.ts` 5 项 + `eraData.test.ts` 6 项 + `phases.test.ts` 6 项，全库 60 项）
+ [dev/spatial-mirror.html](../../dev/spatial-mirror.html)（16 帧 1084 项，断言纸片几何/层序/占位样式/题注显隐;
旧 `phase-check.mjs` 已随 3D 版于第十七轮归档）＋ `node dev/story-check.mjs <url>`（50 项，含过场交棒沙盘闭环）
+ `node dev/visual-check.mjs <url>`（43 项，断言圆盘四枚标签与中列三段文案逐字取自当前朝代的 `ERA_DATA`）。
