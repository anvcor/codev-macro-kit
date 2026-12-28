// tolt3 — 降敏项 3：三阶公差敏感度 @TOL_T3（松居偏心像差系数 + 厚度）
//
// 特開平11-30746 / 30747 的偏心像差系数：元件偏心 / 倾斜引起的轴上彗差和像面倾斜，
// 加上厚度引起的球差 / 彗差 / 像散 / 场曲变化，都由三阶像差系数和近轴光线算出，换算成 RMS 波前后合成一个数。
//
// v2.1.0（2026-12-28）：
//   - 新增「广角全视场均衡」（fw = 'wide'，^T3_FWM=4，峰值 0.48 实像高宽钟形 + L2），解决 ≥40° 超广角受 tanθ 压缩与 L4 聚合导致内中视场（F2~F4）梯度失明；
//   - midWty 改按实像高 ^T3_HIM 判定（wide 下限 0.32，其余 0.42），新增多元件组补偿器未开投影中性提醒；
//   - 配合 comps.js 耦合 DLT 识别（如 CMP DLT S18 C -v + CMP DLT S21 +v → DSZ S19..21）与 TOL_T3_DEF 色差投影残差修复。
// v2.0.0（2026-12-27）：
//   - 界面大精简：主面板只保留 5 个高频控件（权重 / 视场侧重 / 元件补偿器投影 / 中视场子午权重抬升 / 诊断报告），
//     其余 20+ 个历史/底层参数全部收进可折叠的「高级 / 历史选项」，老 project.json 100% 兼容。
//   - 新增「中视场强化」（fw = 'mid'，默认）：中视场钟形权重（^T3_FWM=3，峰值 0.65H）+ L4 Soft-Max（^T3_AGG=1）
//     + 离轴倍率 1.35（^T3_OFX=1.35），解决常规 WTF 标量平均把 ~60% 梯度浪费在中心彗差 S2*、导致中视场（0.44H~0.78H）
//     降敏不足与良率曲线偏斜的问题。三镜头（25/35/56mm）42 组扰动起点 TOR SNS MTF50 实测验证有效。
//   - 新增可选「同步抬升中视场子午权重」（midWty，默认关）：在 AUT 内对 0.42H~0.92H 视场自动执行 WTY × 1.3，
//     直接压平名义中视场场曲/离轴彗差底座、削减一次项 sB。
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
// 先强后弱（AUT 分两段）是否有效：倍数大于 0 且不等于 1，首段至少 1 轮
const twoOn = (p) => !!p.two && num(p.twoFac, 3) > 0 && num(p.twoFac, 3) !== 1 && Math.round(num(p.twoCyc, 25)) >= 1;

export default {
  id: 'tolt3',
  title: '降敏：三阶公差敏感度（松居）',
  summary: '元件偏心 / 倾斜 / 厚度的三阶公差降敏，默认「中视场强化」防中视场下凹与良率曲线偏斜；元件与补偿器全自动识别。权重 0 = 关。',
  category: 'desens',
  version: '2.1.0',
  defaultOn: false,
  requires: ['desens_common'],
  libs: ['TOLT3DEF.SEQ', 'TOL_T3_DEF.SEQ', 'TOL_T3_SETUP.SEQ', 'TOL_T3_REPORT.SEQ'],
  params: [
    // ===================== 主面板：只留 5 个高频直观选项 =====================
    {
      key: 'wt', label: '权重 t3_wt', type: 'number', default: 0.004, step: 0.001,
      help: '0 = 关。不开投影时推荐 0.004~0.008；打开「扣除元件补偿器」+「中视场强化」时推荐 0.008~0.012（单投影老模式 0.013~0.017）',
    },
    {
      key: 'fw', label: '视场侧重', type: 'select', default: 'mid',
      options: [
        { value: 'mid', label: '中视场强化（标头/中长焦推荐：0.65H 钟形 + L4 + 离轴 ×1.35）' },
        { value: 'wide', label: '广角全视场均衡（≥40° 超广角推荐：0.48 实像高宽钟形 + L2，兼顾 F2~F4 与中视场）' },
        { value: 'equal', label: '各视场相同（原版 L2）' },
        { value: 'wtf', label: '跟随镜头 WTF（原版默认）' },
        { value: 'list', label: '逐个视场自填' },
      ],
      help: '标头/中长焦用「中视场强化」把火力压到 0.44H~0.78H；半视场 ≥40° 超广角受 tanθ 压缩，F2~F4 易在 L4 下梯度失明，推荐选「广角全视场均衡」或逐个视场自填',
    },
    {
      key: 'fwList', label: '各视场的权重', type: 'text', default: '', showIf: { fw: 'list' },
      help: '按视场号顺序、空格分开，如 "0.3 0.5 0.8 1.4 2.5 3.0 2.1 1.2 0.7"；没写到的视场按 0',
    },
    {
      key: 'proj', label: '扣除元件补偿器能补的部分（推荐有元件补偿器时开）', type: 'bool', default: false,
      help: '公差宏里有元件补偿器（CMP DSX/DSY/BTX/BTY）时，按三阶正交投影只压补偿器补不掉的残差。实测搭配「中视场强化」时权重调到 0.008~0.012（老模式 0.013~0.017），标准/中长焦装配后 MTF 稳定 +1~4 个点、中/心 sigma 比显著下降',
    },
    {
      key: 'midWty', label: '同步抬升中视场子午权重 WTY × 1.3（压一次项，可选）', type: 'bool', default: false,
      help: '在 AUT 内自动对相对视场 0.42H~0.92H 施加 WTY = WTF × 1.3（不改镜头 WTF），拉平名义中视场子午场曲与残余离轴彗差，削弱一次项 sB；三镜头实测搭配「中视场强化 + 补偿器投影」可进一步抬高装配后中视场 MTF',
    },
    {
      key: 'report', label: '优化前后打印逐视场与逐条敏感度报告', type: 'bool', default: true,
      help: '打印元件清单、逐视场 T3(H) 分布（含中/心比）以及逐条敏感度表，方便对照优化前后变化',
    },

    // ===================== 高级 / 历史选项（默认折叠，老项目 100% 兼容） =====================
    { key: 'thk', label: '厚度公差也算', type: 'bool', default: true, advanced: true },
    { key: 'wedge', label: '单面楔角也算（可选）', type: 'bool', default: false, advanced: true, help: '每个面一条；默认不算' },
    { key: 'roll', label: '胶合面滚动也算（可选）', type: 'bool', default: false, advanced: true, help: '每个胶合面一条；默认不算' },
    {
      key: 'crv', label: '曲率（光圈 DLF）也算（可选）', type: 'bool', default: false, advanced: true,
      help: '每个折射面的光圈误差，默认关；强度 1 时只占 0.1%~0.5%，要起作用得把「强度：曲率」调到 5~15',
    },
    { key: 'wDS', label: '强度：元件偏心', type: 'number', default: 1, step: 0.5, advanced: true, help: '乘在该类的统计量上；0 = 这一类不进惩罚' },
    { key: 'wBT', label: '强度：元件倾斜', type: 'number', default: 1, step: 0.5, advanced: true },
    { key: 'wTR', label: '强度：单面楔角', type: 'number', default: 1, step: 0.5, advanced: true, showIf: { wedge: true } },
    { key: 'wRL', label: '强度：胶合滚动', type: 'number', default: 1, step: 0.5, advanced: true, showIf: { roll: true } },
    { key: 'wTHK', label: '强度：厚度', type: 'number', default: 1, step: 0.5, advanced: true, showIf: { thk: true }, help: '一般保持 1（中视场强化已自动抬高离轴场曲权重）；有两个轴向补偿器且中视场仍受厚度主导时可试 1.5~2' },
    { key: 'wCRV', label: '强度：曲率', type: 'number', default: 1, step: 0.5, advanced: true, showIf: { crv: true } },
    {
      key: 'focus', label: '厚度类的轴向补偿器', type: 'select', default: 'auto', advanced: true, showIf: { thk: true },
      options: [
        { value: 'auto', label: '自动：补偿器表和手写 CMP 行里的 DLT / DSZ / DLZ（最多两个）；没有就按像面' },
        { value: 'image', label: '像面调焦（相当于 CMP DLZ SI）' },
        { value: 'surf', label: '指定面的厚度' },
      ],
      help: '要和公差宏的补偿器一致，否则厚度这一类和 TOR 对不上',
    },
    { key: 'focS', label: '调焦用的面号', type: 'number', default: 0, step: 1, advanced: true, showIf: { focus: 'surf' } },
    { key: 'focS2', label: '第二个轴向补偿器的面号', type: 'number', default: 0, step: 1, advanced: true, showIf: { focus: 'surf' }, help: '0 = 没有' },
    { key: 'skipComp', label: '元件补偿器自己的偏心 / 倾斜不算', type: 'bool', default: true, advanced: true, help: 'TOR 里补偿元件自己的偏心 / 倾斜被完全补偿，敏感度是 0；压它只会削弱它的补偿能力' },
    {
      key: 'mode', label: '统计方式', type: 'select', default: 'sum', advanced: true,
      options: [
        { value: 'sum', label: '求和：各条都变小（试跑里比标准差好）' },
        { value: 'std', label: '标准差：同类各条"一样大"' },
      ],
    },
    {
      key: 'form', label: '公式的形式', type: 'select', default: '1', advanced: true,
      options: [
        { value: '1', label: '物侧形式（和实光线结果的三阶极限一致）' },
        { value: '2', label: '像侧形式（专利的四项式）' },
      ],
    },
    {
      key: 'stat', label: '敏感度用什么量', type: 'select', default: 'wave', advanced: true,
      options: [
        { value: 'wave', label: 'RMS 波前（和 TOR 的 RMS 模式对应）' },
        { value: 'tan', label: '切向横向像差（报告多一列 50 lp/mm 切向 MTF 变化；优化效果同 RMS）' },
      ],
    },
    {
      key: 'pupil', label: '光瞳模型', type: 'select', default: 'stop', advanced: true, showIf: { stat: 'wave' },
      options: [
        { value: 'stop', label: '光阑坐标下的椭圆光瞳（默认；和 TOR 对得更准）' },
        { value: 'round', label: '圆光瞳：半径 1 − (VUY + VLY)/2（2026-12-15 之前的旧版）' },
      ],
    },
    {
      key: 'split', label: '拆成多条约束（仅原版 L2 求和）', type: 'select', default: 'none', advanced: true,
      options: [
        { value: 'none', label: '不拆：一条约束（默认）' },
        { value: 'elem', label: '按元件：每个元件一条、每个空气间隔一条' },
        { value: 'entry', label: '按条目：每条公差一条' },
        { value: 'comp', label: '按像差分量：彗差、像散、色差各一条' },
      ],
      help: '三镜头实测无 MTF 增益，默认不拆；「中视场强化」（L4）下自动按一条约束生成',
    },
    { key: 'chr', label: '加上偏心带来的倍率色差', type: 'bool', default: false, advanced: true, help: '对报告里的胶合组排序有帮助，优化无增益' },
    {
      key: 'two', label: '先强后弱：AUT 分两段跑', type: 'bool', default: false, advanced: true,
      help: '第一段把权重乘上"首段倍数"跑"首段轮数"轮，第二段按原权重照常跑；三镜头实测无独立增益',
    },
    { key: 'twoFac', label: '首段权重倍数', type: 'number', default: 3, step: 0.5, advanced: true, showIf: { two: true } },
    { key: 'twoCyc', label: '首段轮数', type: 'number', default: 25, step: 1, advanced: true, showIf: { two: true } },
    { key: 's1', label: '面范围：起', type: 'number', default: 0, step: 1, advanced: true, help: '0 = 自动' },
    { key: 's2', label: '面范围：止', type: 'number', default: 0, step: 1, advanced: true, help: '0 = 自动（自动排除末尾保护玻璃）' },
  ],
  describe(p) {
    const cls = ['偏心', '倾斜', p.wedge ? '楔角' : null, p.roll ? '滚动' : null, p.thk ? '厚度' : null, p.crv ? '曲率' : null].filter(Boolean).join(' / ');
    const spl = { elem: '，按元件拆成多条', entry: '，按条目拆成多条', comp: '，按像差分量拆成多条' }[p.split] ?? '';
    const fwStr = p.fw === 'mid' ? '，中视场强化' : p.fw === 'wide' ? '，广角均衡' : '';
    return `降敏 3：三阶公差敏感度 @TOL_T3（${cls}${p.chr ? '，含倍率色差' : ''}，${p.mode === 'std' ? '标准差' : '求和'}${spl}${p.stat === 'tan' ? '，切向横向像差' : p.pupil === 'round' ? '，圆光瞳' : '，椭圆光瞳'}${fwStr}${p.proj ? '，减掉元件补偿器能补的部分' : ''}${p.midWty ? '，中视场 WTY×1.3' : ''}），权重 ${p.wt}${twoOn(p) ? '，先强后弱分两段' : ''}`;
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
    const fringe = Math.abs(num(tol.fringe, 3));
    const perSurf = tol.tirMode === 'surf';

    // 补偿器：轴向的给厚度类（和曲率类）用，元件的用来去掉它自己的偏心 / 倾斜条目（打开投影时还用来减掉别的条目里它能补的部分）
    const { list, bad } = compList(ctx);
    reportBadComps(ctx, bad, '三阶公差项');
    let ax = [];
    let focNote = '像面调焦';
    if (p.thk || p.crv) {
      if (p.focus === 'surf') {
        const s1 = Math.max(0, Math.round(num(p.focS, 0)));
        const s2 = Math.max(0, Math.round(num(p.focS2, 0)));
        if (s1) ax.push({ kind: 'DLT', a: s1 });
        if (s1 && s2 && s2 !== s1) ax.push({ kind: 'DLT', a: s2 });
        if (ax.length) focNote = ax.map(axialNote).join(' + ') + '（手工指定）';
      } else if (p.focus !== 'image') {
        ax = axialComps(list, (w) => ctx.warn(`三阶公差项：${w}`));
        if (ax.length > 2) {
          ctx.warn(`三阶公差项：有 ${ax.length} 个轴向补偿器，厚度类最多按两个算，用了前两个（${ax.slice(0, 2).map(axialNote).join('、')}）。`);
          ax = ax.slice(0, 2);
        }
        if (ax.length) focNote = ax.map(axialNote).join(' + ') + '（补偿器表 / 手写 CMP）';
      }
    }
    const [a1, b1] = axPair(ax[0], 0);
    const [a2, b2] = axPair(ax[1], -1);
    const proj = !!p.proj;
    let ecs = p.skipComp === false && !proj ? [] : elementRanges(list, (w) => ctx.warn(`三阶公差项：${w}`));
    if (ecs.length > 4) {
      ctx.warn('三阶公差项：元件补偿器多于 4 个，只处理前 4 个。');
      ecs = ecs.slice(0, 4);
    }
    const sta = p.stat === 'tan' ? 1 : 0;
    const pup = p.pupil !== 'round' || sta ? 1 : 0;
    const isMid = p.fw === 'mid' && pup === 1 && p.mode !== 'std';
    const isWide = p.fw === 'wide' && pup === 1 && p.mode !== 'std';
    const midWty = !!p.midWty;

    if (proj && !ecs.length) ctx.warn('三阶公差项：打开了元件补偿器的三阶投影，但补偿器表和手写的 CMP 行里没有元件补偿器（CMP DSX/DSY/BTX/BTY），这一项不起作用。');
    const hasDecPen = num(p.wDS, 1) > 0 || num(p.wBT, 1) > 0 || (p.wedge && num(p.wTR, 1) > 0) || (p.roll && num(p.wRL, 1) > 0);
    if (!proj && num(p.wt, 0) > 0 && hasDecPen) {
      const multiEcs = ecs.filter((e) => e.b - e.a >= 3);
      if (multiEcs.length) {
        ctx.warn(`三阶公差项：检测到跨多面/多元件的组补偿器（${multiEcs.map((e) => `S${e.a}..${e.b}`).join('、')}），未开投影（proj）时不会参与扣除或跳过；注：当元件补偿自由度 ≥2（尤其强非球面超广角）时，纯三阶单色投影可能退化，请结合实光线 @TOL_DT 或报告决定是否开启 proj。`);
      }
    }
    if (proj && ecs.length && num(p.wt, 0) > 0) {
      if (isMid && num(p.wt, 0) < 0.006) {
        ctx.warn('三阶公差项：打开元件补偿器投影 + 中视场强化后，返回值约是原版的 0.4 倍；建议权重调到 0.008~0.012，否则惩罚偏轻。');
      } else if (!isMid && num(p.wt, 0) < 0.01) {
        ctx.warn('三阶公差项：打开元件补偿器的三阶投影以后，偏心 / 倾斜条目只剩补偿不掉的那一小部分，这一项的数值大约是原来的 1/4~1/5。权重要跟着放大 4~5 倍（试过 0.013~0.017）；不放大的话等于几乎没加降敏项。');
      }
    }
    if (proj && p.split === 'comp' && p.mode !== 'std' && !isMid) ctx.warn('三阶公差项：按像差分量拆分和元件补偿器的投影不能同用，运行时会改成按条目拆。');
    if (p.crv && !fringe) ctx.warn('三阶公差项：公差宏里的面形光圈 DLF 是 0，曲率类不会生成条目。');
    if (ctx.cv === '11.5') ctx.warn('三阶公差项 @TOL_T3 只在 CODE V 2026 里跑过，11.5 没有验证。');

    // 拆成多条约束：只在 L2 求和方式下有意义
    let spl = { elem: 1, entry: 2, comp: 3 }[p.split] ?? 0;
    if (spl && p.mode === 'std') {
      ctx.warn('三阶公差项：拆成多条约束只在"求和"方式下有效，这里选的是标准差，按一条约束生成。');
      spl = 0;
    }
    if (spl && isMid) {
      ctx.warn('三阶公差项：「中视场强化」使用 L4 Soft-Max 聚合，与拆成多条约束互斥，按一条约束生成。');
      spl = 0;
    }

    // 先强后弱：AUT 跑两段
    let two = !!p.two;
    const twoFac = num(p.twoFac, 3);
    const twoCyc = Math.round(num(p.twoCyc, 25));
    if (two && !twoOn(p)) {
      ctx.warn('三阶公差项：先强后弱要"首段权重倍数"大于 0 且不等于 1、"首段轮数"至少 1，现在的数不对，按一段生成。');
      two = false;
    }

    // 降敏用的视场权重
    let fwm = p.fw === 'wide' ? 4 : p.fw === 'mid' ? 3 : p.fw === 'equal' ? 1 : p.fw === 'list' ? 2 : 0;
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
      ...(two
        ? [
            '! 先强后弱：AUT 跑两段。第 1 段权重 = t3_wt × t3_pf，只跑 t3_pc 轮；第 2 段按 t3_wt 和 AUT 控制里的循环数照常跑',
            `^t3_pf == ${fmt(twoFac)}`,
            `^t3_pc == ${fmt(twoCyc)}`,
          ]
        : []),
      '! 1 = 优化前、后各打印一次元件清单、逐视场分布和逐条敏感度   0 = 不打印',
      `^t3_rep == ${p.report ? 1 : 0}`,
      '! 统计方式：1 = 求和（各条都变小）   2 = 标准差（同类各条"一样大"）',
      `^TF_MODE == ${p.mode === 'std' ? 2 : 1}`,
      '! 公式的形式：1 = 物侧形式（实光线结果的三阶极限）   2 = 像侧形式（专利的四项式）',
      `^T3_FORM == ${String(p.form) === '2' ? 2 : 1}`,
      ...(pup
        ? ['! 光瞳模型：0 = 圆光瞳，半径 1 - (VUY + VLY)/2   1 = 光阑坐标下的椭圆光瞳（R2 ~ R5 在光阑面上的落点）', `^T3_PUP == ${pup}`]
        : []),
      ...(sta
        ? ['! 敏感度用的量：0 = RMS 波前   1 = 切向横向像差（波前的斜率；逐条报告里多一列 50 lp/mm 切向 MTF 的变化）', `^T3_STA == ${sta}`]
        : []),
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
      ...(p.crv
        ? [
            '! 曲率类：每个折射面的光圈数（取自公差宏的 DLF；条纹波长 546.1 nm、通光口径 MAP，和 CODE V 的 DLF 同一个定义；0 = 不算）和这一类的强度',
            `^TF_TFR == ${fmt(fringe)}`,
            `^TF_W6 == ${fmt(num(p.wCRV, 1))}`,
          ]
        : []),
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
      `! 厚度类${p.crv ? '、曲率类' : ''}的轴向补偿器（最多两个，要和公差宏的一致）：${focNote}`,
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
      ...(proj
        ? [
            '! 1 = 偏心类条目按三阶减掉元件补偿器能补掉的部分（每个补偿器的偏心、倾斜各一个自由度；每个组态各自取最优的补偿量）',
            '^T3_PRJ == 1',
          ]
        : []),
      '! 降敏用的视场权重：0 = 镜头的 WTF；1 = 各视场相同；2 = 下面逐个视场给的数；3 = 中视场钟形权重（0.65H 峰值）；4 = 广角均衡宽钟形（0.48 实像高）',
      `^T3_FWM == ${fwm}`,
      ...(isMid
        ? [
            '! 中视场强化：L4 Soft-Max 聚合防中视场尖峰 + 离轴像差 (S3~, S4~, r3, r4) 倍率 1.35',
            '^T3_AGG == 1',
            '^T3_OFX == 1.35',
          ]
        : []),
      ...(midWty
        ? [
            `! 同步抬升中视场子午权重（AUT 内对实像高 ${isWide ? '0.32~0.92' : '0.42~0.92'} 视场设置 WTY = WTF × t3_mw，不改镜头 WTF；0 = 关）`,
            '^t3_mw == 1.3',
          ]
        : []),
      ...(fwm === 2 ? ['FOR ^t3_i 1 25', '   ^T3_FWL(^t3_i) == 0', 'END FOR', ...fwl.map((v, i) => `^T3_FWL(${i + 1}) == ${fmt(v)}`)] : []),
      '! 面范围：0 = 自动（元件自动识别；镜头末尾的保护玻璃自动排除）',
      `^TF_S1 == ${fmt(Math.max(0, Math.round(num(p.s1, 0))))}`,
      `^TF_S2 == ${fmt(Math.max(0, Math.round(num(p.s2, 0))))}`,
    ];
    const pre = [
      '! 定义函数、自动识别元件并生成公差条目表、打印优化前的逐视场与逐条结果',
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
      ...(pup ? ['   ^T3_PUP == 0'] : []),
      ...(sta ? ['   ^T3_STA == 0'] : []),
      ...(proj ? ['   ^T3_PRJ == 0'] : []),
      ...(isMid ? ['   ^T3_AGG == 0', '   ^T3_OFX == 0'] : []),
      ...(p.crv ? ['   ^TF_TFR == 0'] : []),
      'END IF',
    ];
    const midLo = isWide ? '0.32' : '0.42';
    const wtyAut = midWty
      ? [
          `! 同步抬升中视场（实像高 ${midLo}~0.92）子午权重，压平名义中视场场曲与离轴彗差底座、削减一次项 sB`,
          'IF (^t3_wt <> 0) AND (^t3_mw > 0) AND (^T3_NF >= 1)',
          '   FOR ^t3_i 1 ^T3_NF',
          `      IF (^T3_HIM(^t3_i) >= ${midLo}) AND (^T3_HIM(^t3_i) <= 0.92)`,
          '         FOR ^t3_z 1 (NUM Z)',
          '            WTY F^t3_i Z^t3_z ((WTF F^t3_i Z^t3_z) * ^t3_mw)',
          '         END FOR',
          '      END IF',
          '   END FOR',
          'END IF',
        ]
      : [];
    const aut = [
      ...wtyAut,
      ...(!spl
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
          ]),
    ];
    // TOL_T3_SETUP 把这些输入量读走以后清零；第 2 段之前重新跑 SETUP，得先把它们重新给上
    const reRead = /^\^(TF_FOCS|TF_FOCB|TF_FOC2|TF_FO2B|TF_NEC|T3_CHR|T3_SPL|T3_PUP|T3_STA|T3_FWM|T3_AGG|T3_OFX|T3_PRJ|TF_TFR) == /;
    const head = !two
      ? []
      : [
          '! >>> 降敏项 3 先强后弱：下面的 AUT … GO 跑两段（权重是 0 时只跑第 2 段）',
          '^t3_w0 == ^t3_wt',
          '^t3_c0 == ^ncyc',
          '^t3_m0 == ^mnc',
          '^t3_s1 == 2',
          'IF (^t3_wt <> 0) AND (^t3_pc >= 1)',
          '   ^t3_s1 == 1',
          'END IF',
          'FOR ^t3_stg ^t3_s1 2',
          'IF ^t3_stg = 1',
          '   ^t3_wt == ^t3_w0 * ^t3_pf',
          '   ^ncyc == ^t3_pc',
          '   ^mnc == ^t3_pc',
          `   WRI Q"TOL_T3  stage 1 of 2: weight 'd.6d', 'd' cycles" ^t3_wt ^ncyc`,
          'ELS',
          '   ^t3_wt == ^t3_w0',
          '   ^ncyc == ^t3_c0',
          '   ^mnc == ^t3_m0',
          '   IF ^t3_s1 = 1',
          '      ! 第 1 段把镜头改了不少：条目表、光瞳、渐晕重新取一遍',
          ...settings.filter((l) => reRead.test(l)).map((l) => '      ' + l),
          '      IN TOL_T3_SETUP',
          `      WRI Q"TOL_T3  stage 2 of 2: weight 'd.6d', 'd' cycles" ^t3_wt ^ncyc`,
          '   END IF',
          'END IF',
        ];
    const tail = !two ? [] : ['END FOR   ! 先强后弱的两段到这里结束'];
    const post = [
      '! 优化后的逐视场与逐条结果（和优化前那张表对照着看）',
      'IF (^t3_wt <> 0) AND (^t3_rep = 1)',
      '   IN TOL_T3_REPORT',
      'END IF',
    ];
    return {
      decl: [
        'LCL NUM ^t3_wt ^t3_rep ^t3_i',
        ...(midWty ? ['LCL NUM ^t3_mw ^t3_z'] : []),
        'GBL NUM ^TF_S1 ^TF_S2 ^TF_TDS ^TF_TBT ^TF_TTIR ^TF_TRL ^TF_TGL ^TF_TAIR',
        'GBL NUM ^TF_W(5) ^TF_MODE ^TF_FOCS ^TF_FOCB ^TF_FOC2 ^TF_FO2B ^T3_FORM',
        'GBL NUM ^TF_NEC ^TF_EA(4) ^TF_EB(4) ^TF_ED(4) ^TF_ET(4) ^T3_FWM ^T3_FWL(25)',
        ...(p.chr || spl ? ['GBL NUM ^T3_CHR ^T3_SPL'] : []),
        ...(pup ? ['GBL NUM ^T3_PUP'] : []),
        ...(sta ? ['GBL NUM ^T3_STA'] : []),
        ...(proj ? ['GBL NUM ^T3_PRJ'] : []),
        ...(isMid ? ['GBL NUM ^T3_AGG ^T3_OFX'] : []),
        ...(midWty ? ['GBL NUM ^T3_NF ^T3_HIM(25)'] : []),
        ...(p.crv ? ['GBL NUM ^TF_TFR ^TF_W6'] : []),
        ...(spl ? ['GBL NUM ^T3_SPM ^T3_NR ^T3_R(600)', 'LCL STR ^t3_n ^t3_c'] : []),
        ...(two ? ['LCL NUM ^t3_pf ^t3_pc ^t3_w0 ^t3_c0 ^t3_m0 ^t3_s1 ^t3_stg ^ncyc ^mnc'] : []),
      ],
      settings,
      pre,
      head,
      aut,
      tail,
      post,
    };
  },
};
