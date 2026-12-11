// tolt3 — 降敏项 3：三阶公差敏感度 @TOL_T3（松居偏心像差系数 + 厚度）
//
// 特開平11-30746 / 30747 的偏心像差系数：元件偏心 / 倾斜引起的轴上彗差和像面倾斜，
// 加上厚度引起的球差 / 彗差 / 像散 / 场曲变化，都由三阶像差系数和近轴光线算出，换算成 RMS 波前后合成一个数。
// 默认只算偏心、倾斜、厚度三类；单面楔角和胶合滚动是可选项（用户的要求，2026-11-28）。
// 不追光线。用法和三阶均匀化一样：只有一个权重，调大 = 公差更好、名义像质更差。
// 补偿器（js/core/comps.js：补偿器表 + 公差宏卡片里手写的 CMP 行）：
//   - 轴向补偿器最多两个，厚度类用：CMP DLT Sc（厚度）、CMP DSZ Sa..b（一组沿轴移动）、CMP DLZ Sk（单个面沿轴移动）、像面离焦。
//   - 元件补偿器（CMP DSX/DSY/BTX/BTY Sa..b）：这个元件自己的偏心 / 倾斜条目不生成（TOR 里它被自己完全补偿）。
//     别的元件被它补偿掉多少，三阶公式不算。
//
// 用户不用填面号：
//   - 元件（组）在 CODE V 里运行时自动识别（lib/TOL_T3_SETUP.SEQ：连续的"面后是玻璃"的面 + 其后第一个
//     "面后是空气"的面；光阑和哑面跳过；镜头末尾的平行平板自动排除），识别结果会打印出来。
//   - 公差量取自「公差宏」模块的参数（和 set_tol.seq 同一份数）。
//   - 补偿器取自「补偿器」表和公差宏卡片里手写的 CMP 行；一个轴向补偿器都没有就按像面调焦。
import { fmt } from '../core/seq.js';
import { compList, axialComps, elementRanges, axialNote, reportBadComps } from '../core/comps.js';

/** 轴向补偿器 → 宏里的一对数：(起, 止)。DLT c = (c, 0)；DSZ a..b = (a, b)；像面 = (img, 0) */
function axPair(c, img) {
  if (!c) return [0, 0];
  if (c.kind === 'IMG') return [img, 0];
  if (c.kind === 'DLT') return [c.a, 0];
  return [c.a, c.b];
}

const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? '').trim() !== '' ? Number(v) : d);

export default {
  id: 'tolt3',
  title: '降敏：三阶公差敏感度（松居）',
  summary: '元件偏心 / 倾斜、厚度的三阶敏感度求和作惩罚（单面楔角、胶合滚动可选）。元件自动识别，公差量取自公差宏，补偿器取自补偿器表和手写的 CMP 行。权重 0 = 关。',
  category: 'desens',
  version: '1.2.0',
  defaultOn: false,
  requires: ['desens_common'],
  libs: ['TOLT3DEF.SEQ', 'TOL_T3_DEF.SEQ', 'TOL_T3_SETUP.SEQ', 'TOL_T3_REPORT.SEQ'],
  params: [
    { key: 'wt', label: '权重 t3_wt', type: 'number', default: 0.004, step: 0.001, help: '一只真实设计上的短试跑：0.004~0.008 比较划算；0 = 关。调大 = 公差更好、像质更差' },
    {
      key: 'mode', label: '统计方式', type: 'select', default: 'sum',
      options: [
        { value: 'sum', label: '求和：各条都变小（试跑里比标准差好）' },
        { value: 'std', label: '标准差：同类各条"一样大"' },
      ],
    },
    {
      key: 'form', label: '公式的形式', type: 'select', default: '1',
      options: [
        { value: '1', label: '物侧形式（和实光线结果的三阶极限一致）' },
        { value: '2', label: '像侧形式（专利的四项式）' },
      ],
    },
    {
      key: 'split', label: '拆成多条约束', type: 'select', default: 'none',
      options: [
        { value: 'none', label: '不拆：一条约束（原来的写法）' },
        { value: 'elem', label: '按元件：每个元件一条、每个空气间隔一条' },
        { value: 'entry', label: '按条目：每条公差一条' },
        { value: 'comp', label: '按像差分量：彗差、像散、色差各一条（带符号，条数最多）' },
      ],
      help: '误差函数里的总量和一条约束时完全相同（各条的平方和 = 原来那个数的平方），只是优化器看到的是多行、知道每一条该往哪边改。只在"求和"方式下有效；约束在运行时按镜头生成，名字 @T3R1、@T3R2 …',
    },
    { key: 'chr', label: '加上偏心带来的倍率色差', type: 'bool', default: false, help: '元件偏心 / 倾斜让各波长的像点错开；色差校正靠它的胶合组、高色散元件，不加这一项时敏感度被低估（和 TOR 逐条对：0.26 倍 → 0.92 倍）。近轴公式、逐波长，每次调用多 0.4 毫秒' },
    { key: 'thk', label: '厚度公差也算', type: 'bool', default: true },
    { key: 'wedge', label: '单面楔角也算（可选）', type: 'bool', default: false, help: '每个面一条；默认不算' },
    { key: 'roll', label: '胶合面滚动也算（可选）', type: 'bool', default: false, help: '每个胶合面一条；默认不算' },
    {
      key: 'focus', label: '厚度类的轴向补偿器', type: 'select', default: 'auto', showIf: { thk: true },
      options: [
        { value: 'auto', label: '自动：补偿器表和手写 CMP 行里的 DLT / DSZ / DLZ（最多两个）；没有就按像面' },
        { value: 'image', label: '像面调焦（相当于 CMP DLZ SI）' },
        { value: 'surf', label: '指定面的厚度' },
      ],
      help: '要和公差宏的补偿器一致，否则厚度这一类和 TOR 对不上',
    },
    { key: 'focS', label: '调焦用的面号', type: 'number', default: 0, step: 1, showIf: { focus: 'surf' } },
    { key: 'focS2', label: '第二个轴向补偿器的面号', type: 'number', default: 0, step: 1, showIf: { focus: 'surf' }, help: '0 = 没有' },
    { key: 'skipComp', label: '元件补偿器自己的偏心 / 倾斜不算', type: 'bool', default: true, help: 'TOR 里补偿元件自己的偏心 / 倾斜被完全补偿，敏感度是 0；压它只会削弱它的补偿能力' },
    {
      key: 'fw', label: '降敏用的视场权重', type: 'select', default: 'wtf',
      options: [
        { value: 'wtf', label: '镜头的视场权重 WTF' },
        { value: 'equal', label: '各视场相同（边缘比 WTF 重）' },
        { value: 'list', label: '逐个视场填' },
      ],
      help: 'WTF 通常边缘小，再乘上渐晕折算，边缘视场几乎不进惩罚。TOR 里边缘视场的累计概率曲线比中心斜（名义好、装配后散得开）时，用"各视场相同"或者自己把边缘加重。它改的是像散 / 像面倾斜这部分（随视场变的敏感度）相对轴上彗差的比重',
    },
    { key: 'fwList', label: '各视场的权重', type: 'text', default: '', showIf: { fw: 'list' }, help: '按视场号顺序、空格分开，如 "1 1 1 1 1 1 1.5 2 3 3"；没写到的视场按 0' },
    { key: 'wDS', label: '强度：元件偏心', type: 'number', default: 1, step: 0.5, help: '乘在该类的统计量上；0 = 这一类不进惩罚' },
    { key: 'wBT', label: '强度：元件倾斜', type: 'number', default: 1, step: 0.5 },
    { key: 'wTR', label: '强度：单面楔角', type: 'number', default: 1, step: 0.5, showIf: { wedge: true } },
    { key: 'wRL', label: '强度：胶合滚动', type: 'number', default: 1, step: 0.5, showIf: { roll: true } },
    { key: 'wTHK', label: '强度：厚度', type: 'number', default: 1, step: 0.5, showIf: { thk: true } },
    { key: 's1', label: '面范围：起', type: 'number', default: 0, step: 1, help: '0 = 自动' },
    { key: 's2', label: '面范围：止', type: 'number', default: 0, step: 1, help: '0 = 自动（到最后一片有曲率的元件，保护玻璃自动排除）' },
    { key: 'report', label: '优化前后打印元件清单和逐条敏感度', type: 'bool', default: true },
  ],
  describe(p) {
    const cls = ['偏心', '倾斜', p.wedge ? '楔角' : null, p.roll ? '滚动' : null, p.thk ? '厚度' : null].filter(Boolean).join(' / ');
    const spl = { elem: '，按元件拆成多条', entry: '，按条目拆成多条', comp: '，按像差分量拆成多条' }[p.split] ?? '';
    return `降敏 3：三阶公差敏感度 @TOL_T3（${cls}${p.chr ? '，含倍率色差' : ''}，${p.mode === 'std' ? '标准差' : '求和'}${spl}），权重 ${p.wt}`;
  },
  emit(p, ctx) {
    const tol = ctx.p('tolerance');
    const dec = num(tol.dec, 0.03);
    const tilt = num(tol.tilt, 3);
    const sagerr = num(tol.sagerr, 60);
    const dia = num(tol.dia, 20);
    const roll = num(tol.roll, 0.005);
    const thkGl = num(tol.thkGl, 0.03);
    const thkAir = num(tol.thkAir, 0.04);
    const perSurf = tol.tirMode === 'surf';

    // 补偿器：轴向的给厚度类用，元件的用来去掉它自己的偏心 / 倾斜条目
    const { list, bad } = compList(ctx);
    reportBadComps(ctx, bad, '三阶公差项');
    let ax = [];
    let focNote = '像面调焦';
    if (p.thk) {
      if (p.focus === 'surf') {
        const s1 = Math.max(0, Math.round(num(p.focS, 0)));
        const s2 = Math.max(0, Math.round(num(p.focS2, 0)));
        if (s1) ax.push({ kind: 'DLT', a: s1 });
        if (s1 && s2 && s2 !== s1) ax.push({ kind: 'DLT', a: s2 });
        if (ax.length) focNote = ax.map(axialNote).join(' + ') + '（手工指定）';
      } else if (p.focus !== 'image') {
        ax = axialComps(list);
        if (ax.length > 2) {
          ctx.warn(`三阶公差项：有 ${ax.length} 个轴向补偿器，厚度类最多按两个算，用了前两个（${ax.slice(0, 2).map(axialNote).join('、')}）。`);
          ax = ax.slice(0, 2);
        }
        if (ax.length) focNote = ax.map(axialNote).join(' + ') + '（补偿器表 / 手写 CMP）';
      }
    }
    const [a1, b1] = axPair(ax[0], 0);
    const [a2, b2] = axPair(ax[1], -1);
    let ecs = p.skipComp === false ? [] : elementRanges(list);
    if (ecs.length > 4) {
      ctx.warn('三阶公差项：元件补偿器多于 4 个，只处理前 4 个。');
      ecs = ecs.slice(0, 4);
    }
    if (ctx.cv === '11.5') ctx.warn('三阶公差项 @TOL_T3 只在 CODE V 2026 里跑过，11.5 没有验证。');
    // 拆成多条约束：只在求和方式下有意义（标准差不是各条的平方和）
    let spl = { elem: 1, entry: 2, comp: 3 }[p.split] ?? 0;
    if (spl && p.mode === 'std') {
      ctx.warn('三阶公差项：拆成多条约束只在"求和"方式下有效，这里选的是标准差，按一条约束生成。');
      spl = 0;
    }
    // 降敏用的视场权重
    let fwm = p.fw === 'equal' ? 1 : p.fw === 'list' ? 2 : 0;
    let fwl = [];
    if (fwm === 2) {
      const toks = String(p.fwList ?? '').split(/[\s,;，、]+/).filter(Boolean);
      fwl = toks.map(Number);
      if (!toks.length || fwl.some((v) => !Number.isFinite(v) || v < 0)) {
        ctx.error('三阶公差项：各视场的权重要写成一串非负的数，按视场号顺序、空格分开，如 "1 1 1 1 2 3"。');
        fwl = [];
        fwm = 0;
      } else if (fwl.length > 25) {
        ctx.warn('三阶公差项：视场权重最多 25 个，多出来的没有用。');
        fwl = fwl.slice(0, 25);
      } else if (!fwl.some((v) => v > 0)) {
        ctx.error('三阶公差项：各视场的权重不能全是 0。');
        fwm = 0;
      }
    }

    const settings = [
      '! 权重，0 = 关闭。调大 = 压得更狠：公差敏感度更低，名义像质更差',
      '! 误差函数贡献 = (t3_wt * 1000 * 返回值)^2',
      `^t3_wt == ${fmt(p.wt)}`,
      '! 1 = 优化前、后各打印一次元件清单和逐条敏感度   0 = 不打印',
      `^t3_rep == ${p.report ? 1 : 0}`,
      '! 统计方式：1 = 求和（各条都变小）   2 = 标准差（同类各条"一样大"）',
      `^TF_MODE == ${p.mode === 'std' ? 2 : 1}`,
      '! 公式的形式：1 = 物侧形式（实光线结果的三阶极限）   2 = 像侧形式（专利的四项式）',
      `^T3_FORM == ${String(p.form) === '2' ? 2 : 1}`,
      ...(p.chr || spl
        ? [
            '! 1 = 加上元件偏心 / 倾斜带来的倍率色差（近轴、逐波长）   0 = 只算单色的三阶像差',
            `^T3_CHR == ${p.chr ? 1 : 0}`,
            '! 拆成多条约束：0 = 不拆   1 = 按元件   2 = 按条目   3 = 按像差分量（各条的平方和 = 不拆时那个数的平方）',
            `^T3_SPL == ${spl}`,
          ]
        : []),
      '! 每一类的降敏强度（0 = 这一类不进惩罚，报告里照样列出）：偏心 / 倾斜 / 楔角 / 滚动 / 厚度',
      `^TF_W(1) == ${fmt(num(p.wDS, 1))}`,
      `^TF_W(2) == ${fmt(num(p.wBT, 1))}`,
      `^TF_W(3) == ${p.wedge ? fmt(num(p.wTR, 1)) : 0}`,
      `^TF_W(4) == ${p.roll ? fmt(num(p.wRL, 1)) : 0}`,
      `^TF_W(5) == ${p.thk ? fmt(num(p.wTHK, 1)) : 0}`,
      '! 算敏感度用的扰动量（取自公差宏的参数；0 = 不算这一类）',
      '! 元件偏心 [mm]；元件倾斜 [rad]（角分换算）',
      `^TF_TDS == ${fmt(dec)}`,
      `^TF_TBT == ${fmt(tilt)} * 2.90888209E-4`,
      !p.wedge
        ? '! 单面楔角：可选项，没有打开（0 = 不算）'
        : perSurf
          ? '! 单面楔角：每个面用自己的通光直径，负数 = 直接给倾角 [rad]（角秒换算）'
          : '! 单面楔角的 TIR [mm] = 角秒 × 统一直径；每个面的倾角 = TIR / (2 MAP)',
      !p.wedge ? '^TF_TTIR == 0' : perSurf ? `^TF_TTIR == -${fmt(sagerr)} * 4.84813681E-6` : `^TF_TTIR == ${fmt(sagerr)} * 4.84813681E-6 * ${fmt(dia)}`,
      p.roll ? '! 胶合面滚动 [mm]' : '! 胶合面滚动：可选项，没有打开（0 = 不算）',
      `^TF_TRL == ${p.roll ? fmt(roll) : 0}`,
      '! 厚度 [mm]：玻璃中心厚 / 空气间隔（0 = 不算厚度）',
      `^TF_TGL == ${p.thk ? fmt(thkGl) : 0}`,
      `^TF_TAIR == ${p.thk ? fmt(thkAir) : 0}`,
      `! 厚度类的轴向补偿器（最多两个，要和公差宏的一致）：${focNote}`,
      '!   第一个 ^TF_FOCS / ^TF_FOCB：0 / 0 = 像面离焦；c / 0 = Sc 的厚度（CMP DLT）；a / b = S a..b 这一组沿轴移动（CMP DSZ Sa..b；a = b 就是 CMP DLZ Sa）',
      '!   第二个 ^TF_FOC2 / ^TF_FO2B：0 / 0 = 没有；-1 / 0 = 像面离焦；其余同上',
      `^TF_FOCS == ${a1}`,
      `^TF_FOCB == ${b1}`,
      `^TF_FOC2 == ${a2}`,
      `^TF_FO2B == ${b2}`,
      ecs.length
        ? `! 元件补偿器（${ecs.map((e) => `S${e.a}..${e.b}`).join('、')}）：面范围正好是一个元件时，它自己的偏心 / 倾斜条目不生成`
        : '! 元件补偿器：没有（或者设成了照常计算）',
      `^TF_NEC == ${ecs.length}`,
      ...ecs.flatMap((e, i) => [
        `^TF_EA(${i + 1}) == ${e.a}`,
        `^TF_EB(${i + 1}) == ${e.b}`,
        `^TF_ED(${i + 1}) == ${e.ds ? 1 : 0}`,
        `^TF_ET(${i + 1}) == ${e.bt ? 1 : 0}`,
      ]),
      '! 降敏用的视场权重：0 = 镜头的 WTF；1 = 各视场相同；2 = 下面逐个视场给的数（边缘想多压就给大一些）',
      `^T3_FWM == ${fwm}`,
      ...(fwm === 2 ? ['FOR ^t3_i 1 25', '   ^T3_FWL(^t3_i) == 0', 'END FOR', ...fwl.map((v, i) => `^T3_FWL(${i + 1}) == ${fmt(v)}`)] : []),
      '! 面范围：0 = 自动（元件自动识别；镜头末尾的保护玻璃自动排除）',
      `^TF_S1 == ${fmt(Math.max(0, Math.round(num(p.s1, 0))))}`,
      `^TF_S2 == ${fmt(Math.max(0, Math.round(num(p.s2, 0))))}`,
    ];
    const pre = [
      '! 定义函数、自动识别元件并生成公差条目表、打印优化前的逐条结果',
      'IF ^t3_wt <> 0',
      '   IN TOLT3DEF',
      '   IN TOL_T3_SETUP',
      '   IF ^t3_rep = 1',
      '      IN TOL_T3_REPORT',
      '   END IF',
      'ELS',
      '   ! 不用这一项时把补偿器、视场权重这些输入量清掉（它们平时由 TOL_T3_SETUP 读走后清零），免得同一个会话里接着跑的旧宏吃到',
      '   ^TF_FOCS == 0',
      '   ^TF_FOCB == 0',
      '   ^TF_FOC2 == 0',
      '   ^TF_FO2B == 0',
      '   ^TF_NEC == 0',
      '   ^T3_FWM == 0',
      ...(p.chr || spl ? ['   ^T3_CHR == 0', '   ^T3_SPL == 0'] : []),
      'END IF',
    ];
    const aut = !spl
      ? [
          '! >>> 降敏项 3：三阶公差敏感度。一条软约束，目标 0、权重 ^t3_wt；条目表在 AUT 之前生成，优化过程中不变',
          'IF ^t3_wt <> 0',
          '   @TOLT3 == @TOL_T3(0)',
          '   @TOLT3 = 0',
          '   WTC ^t3_wt',
          'END IF',
        ]
      : [
          '! >>> 降敏项 3：三阶公差敏感度，拆成多条软约束（目标 0、权重都是 ^t3_wt）；条目表在 AUT 之前生成，优化过程中不变',
          '!     各条的平方和 = 不拆时那个数的平方，误差函数里的总量不变；约束在运行时按镜头生成，名字 @T3R1、@T3R2 …',
          '! @T3RUN 只显示不约束：它每次把所有条算一遍放进 ^T3_R，下面各条只读数组，所以必须排在最前面',
          'IF ^t3_wt <> 0',
          '   IF ^T3_SPM = 0',
          '      ! 这只镜头上没有拆（见 TOL_T3_SETUP 打印的说明）：一条约束',
          '      @TOLT3 == @TOL_T3(0)',
          '      @TOLT3 = 0',
          '      WTC ^t3_wt',
          '   ELS',
          '      @T3RUN == @TOL_T3(0)',
          '      DSP @T3RUN',
          '      FOR ^t3_i 1 ^T3_NR',
          '         ^t3_n == CONCAT("@T3R", NUM_TO_STR(^t3_i))',
          '         ^t3_c == CONCAT(^t3_n, CONCAT(" == ^T3_R(", CONCAT(NUM_TO_STR(^t3_i), ")")))',
          '         $t3_c',
          '         ^t3_c == CONCAT(^t3_n, " = 0")',
          '         $t3_c',
          '         WTC ^t3_wt',
          '      END FOR',
          '   END IF',
          'END IF',
        ];
    const post = [
      '! 优化后的逐条结果（和优化前那张表对照着看）',
      'IF (^t3_wt <> 0) AND (^t3_rep = 1)',
      '   IN TOL_T3_REPORT',
      'END IF',
    ];
    return {
      decl: [
        'LCL NUM ^t3_wt ^t3_rep ^t3_i',
        'GBL NUM ^TF_S1 ^TF_S2 ^TF_TDS ^TF_TBT ^TF_TTIR ^TF_TRL ^TF_TGL ^TF_TAIR',
        'GBL NUM ^TF_W(5) ^TF_MODE ^TF_FOCS ^TF_FOCB ^TF_FOC2 ^TF_FO2B ^T3_FORM',
        'GBL NUM ^TF_NEC ^TF_EA(4) ^TF_EB(4) ^TF_ED(4) ^TF_ET(4) ^T3_FWM ^T3_FWL(25)',
        ...(p.chr || spl ? ['GBL NUM ^T3_CHR ^T3_SPL'] : []),
        ...(spl ? ['GBL NUM ^T3_SPM ^T3_NR ^T3_R(600)', 'LCL STR ^t3_n ^t3_c'] : []),
      ],
      settings,
      pre,
      aut,
      post,
    };
  },
};
