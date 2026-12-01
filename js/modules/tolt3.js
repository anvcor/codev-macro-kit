// tolt3 — 降敏项 3：三阶公差敏感度 @TOL_T3（松居偏心像差系数 + 厚度）
//
// 特開平11-30746 / 30747 的偏心像差系数：元件偏心 / 倾斜引起的轴上彗差和像面倾斜，
// 加上厚度引起的球差 / 彗差 / 像散 / 场曲变化，都由三阶像差系数和近轴光线算出，换算成 RMS 波前后合成一个数。
// 默认只算偏心、倾斜、厚度三类；单面楔角和胶合滚动是可选项（用户的要求，2026-11-28）。
// 不追光线，不设元件补偿组。用法和三阶均匀化一样：只有一个权重，调大 = 公差更好、名义像质更差。
//
// 用户不用填面号：
//   - 元件（组）在 CODE V 里运行时自动识别（lib/TOL_T3_SETUP.SEQ：连续的"面后是玻璃"的面 + 其后第一个
//     "面后是空气"的面；光阑和哑面跳过；镜头末尾的平行平板自动排除），识别结果会打印出来。
//   - 公差量取自「公差宏」模块的参数（和 set_tol.seq 同一份数）。
//   - 厚度类的调焦面取自「补偿器」表里第一条 DLT；没有 DLT（或只有 DLZ）就按像面调焦。
import { fmt } from '../core/seq.js';

/** 补偿器表里启用的、面号是数字的 DLT 行 */
function dltRows(rows) {
  return (rows || []).filter((r) => r && r.on !== false && r.kind === 'DLT' && /^\d+$/.test(String(r.s1 ?? '').trim()));
}

const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? '').trim() !== '' ? Number(v) : d);

export default {
  id: 'tolt3',
  title: '降敏：三阶公差敏感度（松居）',
  summary: '元件偏心 / 倾斜、厚度的三阶敏感度求和作惩罚（单面楔角、胶合滚动可选）。元件自动识别，公差量和调焦面取自公差宏和补偿器表。权重 0 = 关。',
  category: 'desens',
  version: '1.0.0',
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
    { key: 'thk', label: '厚度公差也算', type: 'bool', default: true },
    { key: 'wedge', label: '单面楔角也算（可选）', type: 'bool', default: false, help: '每个面一条；默认不算' },
    { key: 'roll', label: '胶合面滚动也算（可选）', type: 'bool', default: false, help: '每个胶合面一条；默认不算' },
    {
      key: 'focus', label: '厚度类的调焦方式', type: 'select', default: 'auto', showIf: { thk: true },
      options: [
        { value: 'auto', label: '自动：补偿器表里第一条 DLT；没有就按像面' },
        { value: 'image', label: '像面调焦（相当于 CMP DLZ SI）' },
        { value: 'surf', label: '指定面的厚度' },
      ],
    },
    { key: 'focS', label: '调焦用的面号', type: 'number', default: 0, step: 1, showIf: { focus: 'surf' } },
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
    return `降敏 3：三阶公差敏感度 @TOL_T3（${cls}，${p.mode === 'std' ? '标准差' : '求和'}），权重 ${p.wt}`;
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

    // 厚度类的调焦面
    let foc = 0;
    let focNote = '像面调焦';
    if (p.thk) {
      if (p.focus === 'surf') {
        foc = Math.max(0, Math.round(num(p.focS, 0)));
        focNote = foc ? `S${foc} 的厚度（手工指定）` : '像面调焦';
      } else if (p.focus !== 'image') {
        const rows = dltRows(ctx.p('comp').rows);
        if (rows.length) {
          foc = Number(String(rows[0].s1).trim());
          focNote = `S${foc} 的厚度（补偿器表的 DLT）`;
          if (rows.length > 1) ctx.warn(`三阶公差项：补偿器表里有 ${rows.length} 条 DLT，厚度类只能按一个调焦面算，用了第一条 S${foc}。`);
        }
      }
    }
    if (ctx.cv === '11.5') ctx.warn('三阶公差项 @TOL_T3 只在 CODE V 2026 里跑过，11.5 没有验证。');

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
      `! 厚度类用哪个面的厚度调焦：${focNote}；0 = 像面。要和公差宏的调焦补偿器一致`,
      `^TF_FOCS == ${foc}`,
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
      'END IF',
    ];
    const aut = [
      '! >>> 降敏项 3：三阶公差敏感度。一条软约束，目标 0、权重 ^t3_wt；条目表在 AUT 之前生成，优化过程中不变',
      'IF ^t3_wt <> 0',
      '   @TOLT3 == @TOL_T3(0)',
      '   @TOLT3 = 0',
      '   WTC ^t3_wt',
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
        'LCL NUM ^t3_wt ^t3_rep',
        'GBL NUM ^TF_S1 ^TF_S2 ^TF_TDS ^TF_TBT ^TF_TTIR ^TF_TRL ^TF_TGL ^TF_TAIR',
        'GBL NUM ^TF_W(5) ^TF_MODE ^TF_FOCS ^T3_FORM',
      ],
      settings,
      pre,
      aut,
      post,
    };
  },
};
