// toldt — 降敏项：元件偏心 / 倾斜（/ 单面楔角）的公差敏感度 @TOL_DT，实光线，带元件补偿器
//
// TOR 的一阶波前微分：一组面一起偏心 / 倾斜时，波前变化只和组前、组后两个空间里的光线方向、落点有关。
// 函数不做真实的元件扰动：名义光线每次调用只追一遍，各条公差的波前变化、补偿器的波前变化都用解析式算，
// 补偿量按 TOR 的规则解（每条公差让 Σ_视场 WTF·(B'² + 0.025·A') 最小，一次线性最小二乘）。
//   A' = 扰动波前自己的方差（正负扰动都变差的那部分），B' = 和名义波前的交叉项（正扰动变差、负扰动变好的那部分）。
// 和 @TOL_T3 的区别：T3 是三阶的、不算元件补偿器补掉多少（设了元件补偿器以后和 TOR 逐条相关只有 0.1~0.2）；
// 这个函数是实光线的，三只镜头上带元件补偿器和 TOR 逐条相关 0.97~0.999。代价是慢：一次调用 5~8 毫秒（T3 不到 1 毫秒）。
//
// 用户不用填面号：
//   - 元件在 CODE V 里运行时自动识别（lib/TOL_DT_SETUP.SEQ，规则和 DEF TOL 一致）。
//   - 公差量取自「公差宏」模块（和 set_tol.seq 同一份数）。
//   - 元件补偿器（CMP DSX / DSY / BTX / BTY）取自「补偿器」表和公差宏卡片里手写的 CMP 行（js/core/comps.js），最多 4 个。
//     轴向补偿器（DLT / DSZ / DLZ）不用：它们对偏心 / 倾斜这类公差不起作用（TOR 里补偿量是 0）。
import { fmt } from '../core/seq.js';
import { compList, elementRanges, reportBadComps } from '../core/comps.js';

const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? '').trim() !== '' ? Number(v) : d);
const tokens = (text) => String(text ?? '').split(/[\s,;，、]+/).map((t) => t.trim()).filter(Boolean);
const surf = (v) => Math.max(0, Math.round(num(v, 0)));

export default {
  id: 'toldt',
  title: '降敏：偏心 / 倾斜敏感度（实光线，带元件补偿器）',
  summary: '每个元件的偏心、倾斜引起的 RMS 波前变化求和作惩罚，已扣掉元件补偿器补回来的部分（补偿量的解法和 TOR 相同，逐条对得上）。元件自动识别，公差量和补偿器取自公差宏和补偿器表。权重 0 = 关。',
  category: 'desens',
  version: '1.0.0',
  defaultOn: false,
  libs: ['TOLDTDEF.SEQ', 'TOL_DT_DEF.SEQ', 'TOL_DT_SETUP.SEQ', 'TOL_DT_REPORT.SEQ'],
  params: [
    { key: 'wt', label: '权重 dt_wt', type: 'number', default: 0.004, step: 0.001, help: '贡献 = (权重×1000×返回值)²，返回值单位是波数。0 = 关。调大 = 偏心 / 倾斜更不敏感、名义像质更差' },
    { key: 'dec', label: '元件偏心也算', type: 'bool', default: true },
    { key: 'tilt', label: '元件倾斜也算', type: 'bool', default: true },
    { key: 'wedge', label: '单面楔角也算（可选）', type: 'bool', default: false, help: '每个面一条；默认不算。胶合面上 CODE V 的耦合条目这里没有对应的' },
    { key: 'wD', label: '强度：偏心', type: 'number', default: 1, step: 0.5, showIf: { dec: true }, help: '乘在这一类的敏感度上；0 = 不进惩罚（报告里照样列出）' },
    { key: 'wT', label: '强度：倾斜', type: 'number', default: 1, step: 0.5, showIf: { tilt: true } },
    { key: 'wW', label: '强度：楔角', type: 'number', default: 1, step: 0.5, showIf: { wedge: true } },
    {
      key: 'wl', label: '一次项的权重', type: 'number', default: 0, step: 1,
      help: '0 = 只罚二次项 A（正负扰动都让像质变差的那部分）。大于 0 时再加上一次项 B（正扰动变差、负扰动变好，视场另一侧反过来；它决定装配后像质的离散程度）。4 大致相当于 TOR 的统计（公差量 = 2σ，看 2σ 的结果）。一次项和名义像差成正比，名义像质越好它越小',
    },
    { key: 'useComp', label: '算上元件补偿器', type: 'bool', default: true, help: '补偿器表和手写 CMP 行里的 DSX / DSY / BTX / BTY（最多 4 个元件）。要和公差宏的一致，否则和 TOR 对不上。关掉 = 按没有补偿器算' },
    {
      key: 'cmpm', label: '补偿量怎么解', type: 'select', default: 'tor', showIf: { useComp: true },
      options: [
        { value: 'tor', label: '和 TOR 一样：各视场的一次项优先消掉（Σ WTF·(B² + 0.025·A) 最小）' },
        { value: 'lsq', label: '只让二次项 A 最小（A 的下限，比 TOR 的结果小）' },
      ],
    },
    { key: 'fields', label: '追哪些视场', type: 'text', default: 'auto', help: 'auto = 运行时按像高选 6 个（最小、最大、最大值的 0.2 / 0.4 / 0.6 / 0.8 倍附近）。也可以写视场号，空格分开，最多 6 个；max = 最大视场。有元件补偿器时视场不要少于 5 个：补偿量是让各视场的一次项一起变小解出来的，视场太少和 TOR 差得远' },
    {
      key: 'fw', label: '降敏用的视场权重', type: 'select', default: 'wtf',
      options: [
        { value: 'wtf', label: '镜头的视场权重 WTF' },
        { value: 'equal', label: '各视场相同（边缘比 WTF 重）' },
        { value: 'list', label: '逐个视场填' },
      ],
      help: '只管各视场剩下的量怎么加起来；解补偿量固定用镜头的 WTF（和 TOR 一样）',
    },
    { key: 'fwList', label: '各视场的权重', type: 'text', default: '', showIf: { fw: 'list' }, help: '按视场号顺序、空格分开，如 "1 1 1 1 2 3"；没写到的视场权重是 0' },
    { key: 's1', label: '面范围：起', type: 'number', default: 0, step: 1, help: '0 = 自动' },
    { key: 's2', label: '面范围：止', type: 'number', default: 0, step: 1, help: '0 = 自动（到最后一个有曲率的元件，保护玻璃自动排除）' },
    { key: 'report', label: '优化前后打印逐条敏感度', type: 'bool', default: true },
  ],
  describe(p) {
    const cls = [p.dec ? '偏心' : null, p.tilt ? '倾斜' : null, p.wedge ? '楔角' : null].filter(Boolean).join(' / ') || '无';
    return `降敏：偏心 / 倾斜敏感度 @TOL_DT（${cls}，实光线，${p.useComp === false ? '不带补偿器' : '带元件补偿器'}），权重 ${p.wt}`;
  },
  emit(p, ctx) {
    const tol = ctx.p('tolerance');
    const dec = num(tol.dec, 0.03);
    const tilt = num(tol.tilt, 3);
    const sagerr = num(tol.sagerr, 60);
    const dia = num(tol.dia, 20);
    const perSurf = tol.tirMode === 'surf';

    // 元件补偿器
    let ecs = [];
    if (p.useComp !== false) {
      const { list, bad } = compList(ctx);
      reportBadComps(ctx, bad, '偏心 / 倾斜项');
      ecs = elementRanges(list, (w) => ctx.warn(`偏心 / 倾斜项：${w}`));
      if (ecs.length > 4) {
        ctx.warn('偏心 / 倾斜项：元件补偿器多于 4 个，只用前 4 个。');
        ecs = ecs.slice(0, 4);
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
        else ctx.error(`偏心 / 倾斜项：视场 "${t}" 看不懂，写 auto，或者视场号 / max（最大视场），用空格分开。`);
      }
    }
    const uniq = [...new Set(flds)];
    if (uniq.length > 6) {
      ctx.warn('偏心 / 倾斜项：最多追 6 个视场，只用了前 6 个。');
      uniq.length = 6;
    }
    if (!auto && ecs.length && uniq.length < 5) ctx.warn(`偏心 / 倾斜项：有元件补偿器时只追 ${uniq.length} 个视场，补偿量会和 TOR（用全部视场）差得远；建议用 auto 或者写 5~6 个视场。`);
    // 降敏用的视场权重
    let fwm = p.fw === 'equal' ? 1 : p.fw === 'list' ? 2 : 0;
    let fwl = [];
    if (fwm === 2) {
      const ts = tokens(p.fwList);
      fwl = ts.map(Number);
      if (!ts.length || fwl.some((v) => !Number.isFinite(v) || v < 0)) {
        ctx.error('偏心 / 倾斜项：各视场的权重要写成一串非负的数，按视场号顺序、空格分开，如 "1 1 1 1 2 3"。');
        fwl = [];
        fwm = 0;
      } else if (fwl.length > 25) {
        ctx.warn('偏心 / 倾斜项：视场权重最多 25 个，多出来的没有用。');
        fwl = fwl.slice(0, 25);
      } else if (!fwl.some((v) => v > 0)) {
        ctx.error('偏心 / 倾斜项：各视场的权重不能全是 0。');
        fwm = 0;
      }
    }
    if (!p.dec && !p.tilt && !p.wedge) ctx.warn('偏心 / 倾斜项：偏心、倾斜、楔角都没有勾，这一项恒为 0。');
    if (ctx.cv === '11.5') ctx.warn('偏心 / 倾斜项 @TOL_DT 只在 CODE V 2026 里跑过，11.5 没有验证。');
    const wl = Math.max(0, num(p.wl, 0));
    if (wl > 0 && p.useComp !== false && p.cmpm === 'lsq') ctx.warn('偏心 / 倾斜项：补偿量选了「只让二次项 A 最小」时函数不算一次项，「一次项的权重」不起作用；要罚一次项请选「和 TOR 一样」。');
    if (ctx.on('tolt3') && num(p.wt, 0) > 0) {
      const t3 = ctx.p('tolt3');
      if (num(t3.wt, 0) > 0) {
        const overlap =
          (p.dec && num(p.wD, 1) > 0 && num(t3.wDS, 1) > 0) ||
          (p.tilt && num(p.wT, 1) > 0 && num(t3.wBT, 1) > 0) ||
          (p.wedge && num(p.wW, 1) > 0 && t3.wedge && num(t3.wTR, 1) > 0);
        if (overlap) {
          ctx.warn(
            '偏心 / 倾斜项：与「三阶公差敏感度 @TOL_T3」同时开启且都在罚偏心 / 倾斜，会重复惩罚' +
            (t3.proj ? '' : '（且 @TOL_T3 未开投影时不计元件补偿器，方向可能冲突）') +
            '。建议只开其一；若分工联用（@TOL_DT 管实光线偏心/倾斜、@TOL_T3 只管厚度），请把 @TOL_T3 高级选项里的「强度：元件偏心 / 倾斜」设为 0，并重调权重配比。',
          );
        }
      }
    }

    const settings = [
      '! 权重，0 = 关闭。调大 = 偏心 / 倾斜更不敏感，名义像质更差',
      '! 误差函数贡献 = (dt_wt * 1000 * 返回值)^2，返回值 [波数] 见 TOL_DT_DEF.SEQ 的文件头',
      `^dt_wt == ${fmt(p.wt)}`,
      '! 1 = 优化前、后各打印一次逐条敏感度   0 = 不打印',
      `^dt_rep == ${p.report ? 1 : 0}`,
      '! 在哪个组态上算',
      `^TD_ZM == ${ctx.zoom}`,
      '! 算敏感度用的公差量（取自公差宏的参数；0 = 不生成这一类）：元件偏心 [mm]；元件倾斜 [rad]',
      `^TD_TDS == ${p.dec ? fmt(dec) : 0}`,
      `^TD_TBT == ${p.tilt ? `${fmt(tilt)} * 2.90888209E-4` : 0}`,
      !p.wedge
        ? '! 单面楔角：不算'
        : perSurf
          ? '! 单面楔角：负数 = 直接给每个面的倾角 [rad]（公差宏里楔角按各面口径折算）'
          : '! 单面楔角的 TIR [mm] = 角秒 × 统一直径；每个面的倾角 = TIR / (2 MAP)',
      !p.wedge ? '^TD_TTIR == 0' : perSurf ? `^TD_TTIR == -${fmt(sagerr)} * 4.84813681E-6` : `^TD_TTIR == ${fmt(sagerr)} * 4.84813681E-6 * ${fmt(dia)}`,
      '! 每一类的强度（0 = 这一类不进惩罚，报告里照样列出）：偏心 / 倾斜 / 楔角',
      `^TD_W(1) == ${p.dec ? fmt(num(p.wD, 1)) : 0}`,
      `^TD_W(2) == ${p.tilt ? fmt(num(p.wT, 1)) : 0}`,
      `^TD_W(3) == ${p.wedge ? fmt(num(p.wW, 1)) : 0}`,
      '! 一次项的权重：0 = 只罚二次项；4 大致相当于 TOR 的统计（公差量 = 2σ，看 2σ 的结果）',
      `^TD_WL == ${fmt(wl)}`,
      '! 补偿量的解法：0 = 和 TOR 一样（各视场的一次项优先消掉）；1 = 只让二次项最小',
      `^TD_CMPM == ${p.useComp !== false && p.cmpm === 'lsq' ? 1 : 0}`,
      '! 名义波前追几个波长：0 = 自动（多于 3 个时只追 3 个，其余插值）；1 = 全部',
      '^TD_W0A == 0',
      ecs.length
        ? `! 元件补偿器（要和公差宏的一致）：${ecs.map((e) => `S${e.a}..${e.b} ${[e.ds ? '偏心' : null, e.bt ? '倾斜' : null].filter(Boolean).join('+')}`).join('；')}`
        : '! 元件补偿器：没有',
      `^TD_NEC == ${ecs.length}`,
      ...ecs.flatMap((e, i) => [`^TD_EA(${i + 1}) == ${e.a}`, `^TD_EB(${i + 1}) == ${e.b}`, `^TD_ED(${i + 1}) == ${e.ds ? 1 : 0}`, `^TD_ET(${i + 1}) == ${e.bt ? 1 : 0}`]),
      auto
        ? '! 追哪些视场的光线：0 = 运行时按像高自动选 6 个'
        : '! 追哪些视场的光线（镜头里没有的视场号、重复的，运行时会去掉）',
      `^TD_NF == ${auto ? 0 : uniq.length}`,
      ...(auto ? [] : uniq.map((f, i) => `^TD_FLD(${i + 1}) == ${f}`)),
      '! 降敏用的视场权重：0 = 镜头的 WTF   1 = 各视场相同   2 = 逐个视场填（^TD_FWL(视场号)）',
      `^TD_FWM == ${fwm}`,
      ...(fwm === 2 ? ['FOR ^dt_i 1 25', '   ^TD_FWL(^dt_i) == 0', 'END FOR', ...fwl.map((v, i) => `^TD_FWL(${i + 1}) == ${fmt(v)}`)] : []),
      '! 每个视场的光线：环带数 × 方位数（半个光瞳），0 = 默认 3 × 4',
      '^TD_NR == 0',
      '^TD_NA == 0',
      '! 面范围：0 = 自动（元件自动识别；镜头末尾的保护玻璃自动排除）',
      `^TD_S1 == ${fmt(surf(p.s1))}`,
      `^TD_S2 == ${fmt(surf(p.s2))}`,
    ];
    const pre = [
      '! 定义函数、识别元件、生成条目和补偿列、打印优化前的逐条敏感度',
      'IF ^dt_wt <> 0',
      '   IN TOLDTDEF',
      '   IN TOL_DT_SETUP',
      '   IF ^dt_rep = 1',
      '      IN TOL_DT_REPORT',
      '   END IF',
      'ELS',
      '   ! 不用这一项时把输入量清掉（平时由 TOL_DT_SETUP 读走后清零）',
      '   ^TD_NEC == 0',
      '   ^TD_FWM == 0',
      '   ^TD_CMPM == 0',
      'END IF',
    ];
    const aut = [
      '! >>> 降敏项：元件偏心 / 倾斜敏感度（实光线，带元件补偿器）。一条软约束，目标 0、权重 ^dt_wt；条目在 AUT 之前生成，优化过程中不变',
      'IF ^dt_wt <> 0',
      '   @TOLDT == @TOL_DT(0)',
      '   @TOLDT = 0',
      '   WTC ^dt_wt',
      'END IF',
    ];
    const post = [
      '! 优化后的逐条敏感度（和优化前那张表对照着看）',
      'IF (^dt_wt <> 0) AND (^dt_rep = 1)',
      '   IN TOL_DT_REPORT',
      'END IF',
    ];
    return {
      decl: [
        'LCL NUM ^dt_wt ^dt_rep ^dt_i',
        'GBL NUM ^TD_S1 ^TD_S2 ^TD_ZM ^TD_TDS ^TD_TBT ^TD_TTIR ^TD_W(3) ^TD_WL ^TD_CMPM ^TD_W0A',
        'GBL NUM ^TD_NEC ^TD_EA(4) ^TD_EB(4) ^TD_ED(4) ^TD_ET(4) ^TD_NF ^TD_FLD(6) ^TD_FWM ^TD_FWL(25) ^TD_NR ^TD_NA',
      ],
      settings,
      pre,
      aut,
      post,
    };
  },
};
