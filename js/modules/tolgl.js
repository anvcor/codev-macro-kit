// tolgl — 降敏项：玻璃材料公差敏感度 @TOL_GL（折射率 nd / 色散 vd）
//
// TOR 对材料公差用的波前导数 = 折射率变化 × 光线在这片玻璃里的几何光程（已和 AS_BUILT_ABC 的系数逐项核对）。
// 函数只追参考波长的实光线（默认 3 个视场、共 27 条），其余波长用近轴系数的差值补上，
// 轴向补偿器（调焦，最多两个）解一次联合最小二乘，剩下的 RMS 波前变化逐片玻璃求平方和。
//   vd：单片玻璃的色差贡献越大，色散一有偏差剩下的就越多——不要靠几片大色差正负对消。
//   nd：用内部间隔调焦时调焦本身带色差，"折射率误差 → 离焦 → 调焦"之后会剩一份轴向色差，前组玻璃主要是这一项。
// 不带元件偏心 / 倾斜补偿组（它们对材料公差几乎不起作用）。
//
// 用户不用填面号：
//   - 玻璃清单在 CODE V 里运行时生成（lib/TOL_GL_SETUP.SEQ：面范围里"面后是玻璃"的面；镜头末尾的平行平板自动排除）。
//   - 公差量取自「公差宏」模块的折射率 DLN、阿贝数 DLV（和 set_tol.seq 同一份数）。
//   - 轴向补偿器取自「补偿器」表里的 DLT：第一条 = 调焦，第二条 = 第二个轴向补偿器；没有 DLT（或只有 DLZ）就按像面调焦。
//   - 视场默认运行时按像高选三个：轴上、中间、最大。
import { fmt } from '../core/seq.js';

/** 补偿器表里启用的、面号是数字的 DLT 行 */
function dltRows(rows) {
  return (rows || []).filter((r) => r && r.on !== false && r.kind === 'DLT' && /^\d+$/.test(String(r.s1 ?? '').trim()));
}

const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? '').trim() !== '' ? Number(v) : d);
const tokens = (text) => String(text ?? '').split(/[\s,;，、]+/).map((t) => t.trim()).filter(Boolean);
const surf = (v) => Math.max(0, Math.round(num(v, 0)));

export default {
  id: 'tolgl',
  title: '降敏：材料公差敏感度（nd / vd）',
  summary: '每片玻璃的折射率、色散公差引起的 RMS 波前变化求和作惩罚（和 TOR 的 DLN / DLV 系数对得上）。玻璃自动识别，公差量和调焦补偿器取自公差宏和补偿器表。权重 0 = 关。',
  category: 'desens',
  version: '1.0.0',
  defaultOn: false,
  libs: ['TOLGLDEF.SEQ', 'TOL_GL_DEF.SEQ', 'TOL_GL_SETUP.SEQ', 'TOL_GL_REPORT.SEQ'],
  params: [
    { key: 'wt', label: '权重 gl_wt', type: 'number', default: 0.03, step: 0.005, help: '贡献 = (权重×1000×返回值)²，返回值单位是波数。0 = 关。调大 = 材料公差更不敏感、名义像质更差。一只玻璃已经固定、已经收敛的 F1.8 定焦上试过：0.016 以下 30 轮里基本不动，0.03 时色散公差那一类的 TOR 系数降一半。玻璃是变量时它会直接改玻璃的选择（这种情况没有试过，先用小权重看报告）' },
    { key: 'vd', label: '色散公差 vd 也算', type: 'bool', default: true },
    { key: 'nd', label: '折射率公差 nd 也算', type: 'bool', default: true },
    { key: 'wV', label: '强度：vd', type: 'number', default: 1, step: 0.5, showIf: { vd: true }, help: '乘在这一类的敏感度上；0 = 不进惩罚（报告里照样列出）' },
    { key: 'wN', label: '强度：nd', type: 'number', default: 1, step: 0.5, showIf: { nd: true } },
    {
      key: 'focus', label: '轴向补偿器', type: 'select', default: 'auto',
      options: [
        { value: 'auto', label: '自动：补偿器表里的 DLT（最多两条）；没有就按像面调焦' },
        { value: 'image', label: '像面调焦（相当于 CMP DLZ SI）' },
        { value: 'surf', label: '指定面的厚度' },
      ],
      help: '要和公差宏的补偿器一致，否则和 TOR 的结果对不上。用内部间隔调焦时调焦本身带色差，nd 的敏感度会明显变大；有两个轴向补偿器时它们还能抵掉一部分色差',
    },
    { key: 'focS', label: '调焦用的面号', type: 'number', default: 0, step: 1, showIf: { focus: 'surf' } },
    { key: 'focS2', label: '第二个轴向补偿器的面号', type: 'number', default: 0, step: 1, showIf: { focus: 'surf' }, help: '0 = 没有' },
    { key: 'fields', label: '追哪些视场', type: 'text', default: 'auto', help: 'auto = 运行时按像高选三个：轴上、中间、最大。也可以写视场号，空格分开，最多 6 个；max = 最大视场。只追轴上不行：倍率色差算不到，vd 会小很多' },
    {
      key: 'rays', label: '每个视场的光线', type: 'select', default: 'std',
      options: [
        { value: 'std', label: '标准：轴上 3 条，轴外 3 环带 × 4 方位 = 12 条' },
        { value: 'fine', label: '加密：轴上 5 条，轴外 5 环带 × 4 方位 = 20 条（慢约 30%）' },
      ],
      help: '两只镜头上试过，两档的结果差 0.1% 以内。非球面很多、口径边缘变化很急的镜头可以用加密档对一下',
    },
    { key: 's1', label: '面范围：起', type: 'number', default: 0, step: 1, help: '0 = 自动' },
    { key: 's2', label: '面范围：止', type: 'number', default: 0, step: 1, help: '0 = 自动（到最后一片有曲率的玻璃，保护玻璃自动排除）' },
    { key: 'report', label: '优化前后打印每片玻璃的敏感度', type: 'bool', default: true },
  ],
  describe(p) {
    const cls = [p.vd ? 'vd' : null, p.nd ? 'nd' : null].filter(Boolean).join(' / ') || '无';
    return `降敏：材料公差敏感度 @TOL_GL（${cls}），权重 ${p.wt}`;
  },
  emit(p, ctx) {
    const tol = ctx.p('tolerance');
    const index = num(tol.index, 0.0003);
    const abbe = num(tol.abbe, 0.005);

    // 轴向补偿器
    let foc = 0;
    let foc2 = 0;
    let focNote = '像面调焦';
    if (p.focus === 'surf') {
      foc = surf(p.focS);
      foc2 = foc ? surf(p.focS2) : 0;
      if (foc2 === foc) foc2 = 0;
      if (!foc && surf(p.focS2)) ctx.warn('材料公差项：只填了第二个轴向补偿器的面号，没有填调焦面，按像面调焦算。');
      focNote = foc ? `S${foc} 的厚度${foc2 ? `、S${foc2} 的厚度` : ''}（手工指定）` : '像面调焦';
    } else if (p.focus !== 'image') {
      const rows = dltRows(ctx.p('comp').rows);
      const ss = [...new Set(rows.map((r) => Number(String(r.s1).trim())))].filter((s) => s >= 1);
      if (ss.length) {
        foc = ss[0];
        foc2 = ss.length > 1 ? ss[1] : 0;
        focNote = `S${foc} 的厚度${foc2 ? `、S${foc2} 的厚度` : ''}（补偿器表的 DLT）`;
        if (ss.length > 2) ctx.warn(`材料公差项：补偿器表里有 ${ss.length} 条 DLT，最多按两个轴向补偿器算，用了前两条 S${foc}、S${foc2}。`);
      }
    }
    // 视场
    const toks = tokens(p.fields);
    const auto = !toks.length || (toks.length === 1 && /^auto$/i.test(toks[0]));
    const flds = [];
    if (!auto) {
      for (const t of toks) {
        if (/^max$/i.test(t)) flds.push('^FMAX');
        else if (/^\d+$/.test(t) && Number(t) >= 1) flds.push(String(Number(t)));
        else ctx.error(`材料公差项：视场 "${t}" 看不懂，写 auto，或者视场号 / max（最大视场），用空格分开。`);
      }
    }
    const uniq = [...new Set(flds)];
    if (uniq.length > 6) {
      ctx.warn('材料公差项：最多追 6 个视场，只用了前 6 个。');
      uniq.length = 6;
    }
    if (uniq.length === 1 && uniq[0] === '1') ctx.warn('材料公差项：只追视场 1（轴上）算不到倍率色差，vd 的敏感度会小很多；建议用 auto。');
    if (!p.vd && !p.nd) ctx.warn('材料公差项：vd 和 nd 都没有勾，这一项恒为 0。');
    if (ctx.cv === '11.5') ctx.warn('材料公差项 @TOL_GL 只在 CODE V 2026 里跑过，11.5 没有验证。');
    const fine = p.rays === 'fine';

    const settings = [
      '! 权重，0 = 关闭。调大 = 材料公差更不敏感，名义像质更差；玻璃是变量时它会直接改玻璃的选择',
      '! 误差函数贡献 = (gl_wt * 1000 * 返回值)^2，返回值 = 各片玻璃 RMS 波前变化的平方和开方 [波数]',
      `^gl_wt == ${fmt(p.wt)}`,
      '! 1 = 优化前、后各打印一次每片玻璃的敏感度   0 = 不打印',
      `^gl_rep == ${p.report ? 1 : 0}`,
      '! 在哪个组态上算',
      `^TG_ZM == ${ctx.zoom}`,
      '! 算敏感度用的公差量（取自公差宏的参数；0 = 不算这一类）：折射率 DLN；色散 DLV（分数，0.003 = 0.3%）',
      `^TG_TN == ${p.nd ? fmt(index) : 0}`,
      `^TG_TV == ${p.vd ? fmt(abbe) : 0}`,
      '! 每一类的强度（0 = 这一类不进惩罚，报告里照样列出）：nd / vd',
      `^TG_W(1) == ${p.nd ? fmt(num(p.wN, 1)) : 0}`,
      `^TG_W(2) == ${p.vd ? fmt(num(p.wV, 1)) : 0}`,
      `! 轴向补偿器：${focNote}。^TG_FOCS = 调焦面（0 = 像面），^TG_FOC2 = 第二个（0 = 没有）。要和公差宏的补偿器一致`,
      `^TG_FOCS == ${foc}`,
      `^TG_FOC2 == ${foc2}`,
      auto
        ? '! 追哪些视场的光线：0 = 运行时按像高自动选三个（轴上、中间、最大）'
        : '! 追哪些视场的光线（镜头里没有的视场号、重复的，运行时会去掉）',
      `^TG_NF == ${auto ? 0 : uniq.length}`,
      ...(auto ? [] : uniq.map((f, i) => `^TG_FLD(${i + 1}) == ${f}`)),
      '! 每个视场的光线：环带数 × 方位数（0 = 默认 3 × 4；轴上视场只追"环带数"条）',
      `^TG_NR == ${fine ? 5 : 0}`,
      `^TG_NA == ${fine ? 4 : 0}`,
      '! 面范围：0 = 自动（玻璃自动识别；镜头末尾的保护玻璃自动排除）',
      `^TG_S1 == ${fmt(surf(p.s1))}`,
      `^TG_S2 == ${fmt(surf(p.s2))}`,
    ];
    const pre = [
      '! 定义函数、生成玻璃清单和各种系数、打印优化前每片玻璃的敏感度',
      'IF ^gl_wt <> 0',
      '   IN TOLGLDEF',
      '   IN TOL_GL_SETUP',
      '   IF ^gl_rep = 1',
      '      IN TOL_GL_REPORT',
      '   END IF',
      'END IF',
    ];
    const aut = [
      '! >>> 降敏项：材料公差敏感度（nd / vd）。一条软约束，目标 0、权重 ^gl_wt；玻璃清单在 AUT 之前生成，优化过程中不变',
      'IF ^gl_wt <> 0',
      '   @TOLGL == @TOL_GL(0)',
      '   @TOLGL = 0',
      '   WTC ^gl_wt',
      'END IF',
    ];
    const post = [
      '! 优化后每片玻璃的敏感度（和优化前那张表对照着看）',
      'IF (^gl_wt <> 0) AND (^gl_rep = 1)',
      '   IN TOL_GL_REPORT',
      'END IF',
    ];
    return {
      decl: [
        'LCL NUM ^gl_wt ^gl_rep',
        'GBL NUM ^TG_S1 ^TG_S2 ^TG_TN ^TG_TV ^TG_W(2) ^TG_FOCS ^TG_FOC2 ^TG_ZM ^TG_NF ^TG_FLD(6) ^TG_NR ^TG_NA',
      ],
      settings,
      pre,
      aut,
      post,
    };
  },
};
