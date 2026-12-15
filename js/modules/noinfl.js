// noinfl — 非球面不反曲：口径内各环带的局部曲率和顶点 R 同向（(d2z/dy2)/c > 下限）
// 自动对所有识别出的非球面各加一条约束；不会像 E11（官方例子 d2z/dy2 = 0）那样把边缘掰平。
// 约束方式默认"自动"：起点不反曲的面用硬约束（保证不会长出反曲）；起点已经反曲的面用软约束
// （硬约束会让第一轮跳得太大、光线追不过去，见 lib/NOINFL_DEF.SEQ 文件头的实测）。
// 约束写法（2026-12-15）：'min' = 每个面一条，取各环带的最小值（原来的写法）；'zone' = 每个环带一条（@NOINFLZ）。
// 'min' 在两个环带同时贴着 0 时按不住（最小值在两个环带之间换，约束值来回跳），顶点近乎平面的面上比值还会爆掉、换号；
// 'zone' 的值对变量是光滑的：参考方向和归一曲率在 AUT 之前按起点定好。原因和实测见 README 的「非球面不反曲」一节。
import { fmt } from '../core/seq.js';

export default {
  id: 'noinfl',
  title: '非球面不反曲',
  summary: '每个非球面取 N 个环带，要求 (d²z/dy²)/c 的最小值 > 下限（默认 0：只要不反向）。面、符号、硬/软全自动。',
  category: 'shape',
  version: '1.3.0',
  defaultOn: true,
  requires: ['aspheres'],
  libs: ['NOINFLDEF.SEQ', 'NOINFL_DEF.SEQ'],
  params: [
    { key: 'min', label: '下限 (d²z/dy²)/c', type: 'number', default: 0, step: 0.05, help: '0 = 只要求不反向；0.1 = 局部曲率至少保留顶点的 10%' },
    {
      key: 'mode', label: '约束方式', type: 'select', default: 'auto',
      options: [
        { value: 'auto', label: '自动：起点不反曲的面硬约束，已反曲的面软约束' },
        { value: 'hard', label: '全部硬约束：@NOINF > 下限' },
        { value: 'soft', label: '全部软约束：违反时才计入误差函数' },
      ],
    },
    {
      key: 'form', label: '约束写法', type: 'select', default: 'min',
      options: [
        { value: 'min', label: '每个面一条：各环带的最小值' },
        { value: 'zone', label: '每个环带一条：几个环带同时贴着 0 也按得住' },
      ],
      help: '「每个面一条」取各环带的最小值，有两种情况按不住：① 两个环带同时贴着 0 时，最小值在它们之间来回换，约束值隔一轮跳一次，结束时面可能是反曲的（一只广角定焦的最后一片：−0.001 和 −0.25 之间来回）；② 顶点近乎平面的面，比值的分母接近 0，顶点曲率一换号所有环带的比值一起变号，软约束时误差函数会跳到 10⁷ 以上。「每个环带一条」把顶点和每个环带各写成一条约束，值 = ±(d²z/dy² − 下限·c) / 归一曲率，正负号和归一曲率在 AUT 之前按起点定好：几个环带可以同时起作用，顶点曲率在一次运行里过不了 0（面不会翻到另一边）。代价：约束表每轮多出 非球面数 ×（环带数 + 1）行。对照见 README 的「非球面不反曲」一节',
    },
    { key: 'flat', label: '顶点近乎平面的界限 |c|×口径', type: 'number', default: 0.02, step: 0.005, min: 0, showIf: { form: 'zone' }, help: '只在「每个环带一条」时用。顶点曲率 × 半口径小于这个数（0.02 ≈ |R| 大于半口径的 50 倍），而且顶点方向和口径内大部分相反时，这个面的方向按口径内 d²z/dy² 的总和定，不按顶点 R 的符号' },
    { key: 'wt', label: '软约束权重 WTC', type: 'number', default: 0.05, step: 0.01, showIf: { mode: ['auto', 'soft'] }, help: '贡献 = (WTC×1000×违反量)²' },
    { key: 'nz', label: '每面检查的环带数', type: 'number', default: 10, step: 1, min: 2 },
    { key: 'yf', label: '检查到通光口径的倍数', type: 'number', default: 1.0, step: 0.05, help: '1.0 = MAP（最大通光半口径）' },
    { key: 'slots', label: '最多约束几个非球面', type: 'number', default: 12, step: 1, min: 1, max: 40 },
    { key: 'report', label: '优化后也打印每面的最小比值', type: 'bool', default: true },
  ],
  describe(p) {
    const m = { auto: '自动硬/软', hard: '硬约束', soft: `软约束 WTC ${p.wt}` }[p.mode] || p.mode;
    return `非球面不反曲 @NOINFL：自动识别非球面，${p.nz} 个环带 (d²z/dy²)/c > ${p.min}，${m}${p.form === 'zone' ? '，每个环带一条约束' : ''}`;
  },
  emit(p, ctx) {
    const Zn = ctx.zoom;
    const slots = Math.max(1, Math.min(40, Number(p.slots) || 12));
    const modeNum = { auto: 0, hard: 1, soft: 2 }[p.mode] ?? 0;
    const settings = [
      '! 不反曲判据：(d2z/dy2)/c 在 ^NI_NZ 个环带上的最小值 > ^NI_MIN（0 = 只要求不反向）',
      `^NI_MIN == ${fmt(p.min)}`,
      `^NI_NZ == ${fmt(p.nz)}`,
      `^NI_YF == ${fmt(p.yf)}`,
      '! 约束方式：0 = 自动（起点已反曲的面用软约束，其余硬约束）  1 = 全硬  2 = 全软',
      `^NI_MODE == ${modeNum}`,
      '! 软约束权重',
      `^NI_WT == ${fmt(p.wt)}`,
    ];
    if (p.form === 'zone') return emitZone(p, ctx, Zn, slots, settings);
    const pre = [
      'IN NOINFLDEF',
      '! 起点诊断：每个非球面的最小比值，并决定用硬约束还是软约束（^NI_SM(k) = 1 软）',
      'FOR ^ni_k 1 ^AS_N',
      '   ^ni_s == ^AS_SURF(^ni_k)',
      `   ^ni_v == @NOINFL(^ni_s, ${Zn}, 0)`,
      '   ^NI_SM(^ni_k) == 0',
      '   IF ^NI_MODE = 2',
      '      ^NI_SM(^ni_k) == 1',
      '   END IF',
      '   IF (^NI_MODE = 0) AND (^ni_v <= ^NI_MIN)',
      '      ^NI_SM(^ni_k) == 1',
      '   END IF',
      `   WRI Q"NOINFL before S'd'  R='d.4d'  MAP='d.3d'  min(d2z/dy2 / c)='d.4d'  at y='d.3d'  soft='d'" ^ni_s (RDY S^ni_s) (MAP S^ni_s Z${Zn}) ^ni_v ^NI_YMIN ^NI_SM(^ni_k)`,
      'END FOR',
      `IF ^AS_N > ${slots}`,
      `   WRI Q"NOINFL: 'd' aspheres but only ${slots} constrained - raise the slot count" ^AS_N`,
      'END IF',
    ];
    const aut = ['! >>> 非球面不反曲（每个非球面一条，面号来自 ^AS_SURF；^NI_SM(k) = 1 用软约束）'];
    for (let k = 1; k <= slots; k++) {
      aut.push(
        `IF ^AS_N >= ${k}`,
        `   IF ^NI_SM(${k}) = 1`,
        `      @NOINF_${k} == @NOINFL(^AS_SURF(${k}), ${Zn}, 1)`,
        `      @NOINF_${k} = 0`,
        '      WTC ^NI_WT',
        '   ELS',
        `      @NOINF_${k} == @NOINFL(^AS_SURF(${k}), ${Zn}, 0)`,
        `      @NOINF_${k} > ^NI_MIN`,
        '   END IF',
        'END IF',
      );
    }
    const post = p.report
      ? [
          'FOR ^ni_k 1 ^AS_N',
          '   ^ni_s == ^AS_SURF(^ni_k)',
          `   ^ni_v == @NOINFL(^ni_s, ${Zn}, 0)`,
          `   WRI Q"NOINFL after  S'd'  R='d.4d'  MAP='d.3d'  min(d2z/dy2 / c)='d.4d'  at y='d.3d'" ^ni_s (RDY S^ni_s) (MAP S^ni_s Z${Zn}) ^ni_v ^NI_YMIN`,
          'END FOR',
        ]
      : [];
    return {
      decl: ['LCL NUM ^ni_k ^ni_s ^ni_v', 'GBL NUM ^NI_MIN ^NI_NZ ^NI_YF ^NI_MODE ^NI_WT ^NI_VMIN ^NI_YMIN ^NI_SM(40)'],
      settings,
      pre,
      aut,
      post,
    };
  },
};

// 每个环带一条约束：@NIRUNk（只显示）带着 @NOINFLZ 把第 k 个非球面各环带的值算进数组，@NIk_j 只读数组。
// 约束的名字和条数在运行时生成（非球面个数、环带数都是运行时的量）。
function emitZone(p, ctx, Zn, slots, settings) {
  let nz = Math.round(Number(p.nz) || 10);
  if (nz > 40) {
    ctx.warn('非球面不反曲：「每个环带一条」最多 40 个环带，按 40 算。');
    nz = 40;
  }
  if (nz < 2) nz = 2;
  const flat = Math.max(0, Number(p.flat ?? 0.02) || 0);
  const st = settings.map((l) => (/^\^NI_NZ == /.test(l) ? `^NI_NZ == ${fmt(nz)}` : l));
  st.push(
    '! 约束写法：每个环带一条（顶点也算一条）。参考方向 ^NI_SG、归一曲率 ^NI_CN 在 AUT 之前按起点定，优化过程中不变',
    '! 顶点近乎平面（|c| × 半口径 < ^NI_FLT）而且顶点方向和口径内大部分相反的面：方向按口径内 d2z/dy2 的总和定',
    `^NI_FLT == ${fmt(flat)}`,
  );
  const pre = [
    'IN NOINFLDEF',
    '! 起点诊断：每个非球面定参考方向和归一曲率，算各环带的值，并决定用硬约束还是软约束（^NI_SM(k) = 1 软）',
    'FOR ^ni_k 1 ^AS_N',
    '   ^ni_s == ^AS_SURF(^ni_k)',
    `   ^ni_v == @NOINFL(^ni_s, ${Zn}, 0)`,
    '   ^ni_y == ^NI_YMIN',
    `   ^ni_c == (CUY S^ni_s Z${Zn})`,
    `   ^ni_m == (MAP S^ni_s Z${Zn}) * ^NI_YF`,
    '   ^ni_b == 0',
    '   FOR ^ni_j 1 ^NI_NZ',
    `      ^ni_r == SDERIVF(^ni_s, ${Zn}, 0, ^ni_m * ^ni_j / ^NI_NZ, ^ni_o)`,
    '      IF (^ni_r = 0) AND (ABSF(^ni_o(5) - 999) > 1E-6)',
    '         ^ni_b == ^ni_b + ^ni_o(5)',
    '      END IF',
    '   END FOR',
    '   ^NI_SG(^ni_k) == 1',
    '   IF ^ni_c < 0',
    '      ^NI_SG(^ni_k) == -1',
    '   END IF',
    '   ^NI_CN(^ni_k) == ABSF(^ni_c)',
    '   ^ni_f == 0',
    '   IF ABSF(^ni_c) * ^ni_m < ^NI_FLT',
    '      ^ni_f == 1',
    '      ^NI_CN(^ni_k) == ^NI_FLT / ^ni_m',
    '      IF ^ni_b * ^ni_c <= 0',
    '         ^NI_SG(^ni_k) == 1',
    '         IF ^ni_b < 0',
    '            ^NI_SG(^ni_k) == -1',
    '         END IF',
    '      END IF',
    '   END IF',
    `   ^ni_g == @NOINFLZ(^ni_k, ^ni_s, ${Zn})`,
    '   ^NI_SM(^ni_k) == 0',
    '   IF ^NI_MODE = 2',
    '      ^NI_SM(^ni_k) == 1',
    '   END IF',
    '   IF (^NI_MODE = 0) AND (^ni_g <= 0)',
    '      ^NI_SM(^ni_k) == 1',
    '   END IF',
    `   WRI Q"NOINFL before S'd'  R='d.4d'  MAP='d.3d'  min(d2z/dy2 / c)='d.4d'  at y='d.3d'  soft='d'  ref='d'  gmin='d.4d'  flat='d'" ^ni_s (RDY S^ni_s) (MAP S^ni_s Z${Zn}) ^ni_v ^ni_y ^NI_SM(^ni_k) ^NI_SG(^ni_k) ^ni_g ^ni_f`,
    'END FOR',
    '^ni_na == ^AS_N',
    `IF ^AS_N > ${slots}`,
    `   ^ni_na == ${slots}`,
    `   WRI Q"NOINFL: 'd' aspheres but only ${slots} constrained - raise the slot count" ^AS_N`,
    'END IF',
  ];
  const aut = [
    '! >>> 非球面不反曲（每个环带一条；约束在运行时按镜头生成，名字 @NIRUN<k>、@NI<k>_<j>，k = 第几个非球面，j = 环带，0 是顶点）',
    '! @NIRUN<k> 只显示不约束：它每次把这个面各环带的值算进 ^NI_ZG / ^NI_ZP，后面各条只读数组，所以必须排在它们前面',
    'FOR ^ni_k 1 ^ni_na',
    '   ^ni_n == CONCAT("@NIRUN", NUM_TO_STR(^ni_k))',
    `   ^ni_t == CONCAT(^ni_n, CONCAT(" == @NOINFLZ(", CONCAT(NUM_TO_STR(^ni_k), CONCAT(", ^AS_SURF(", CONCAT(NUM_TO_STR(^ni_k), "), ${Zn})")))))`,
    '   $ni_t',
    '   ^ni_t == CONCAT("DSP ", ^ni_n)',
    '   $ni_t',
    '   FOR ^ni_j 0 ^NI_NZ',
    '      ^ni_i == (^ni_k - 1) * 41 + 1 + ^ni_j',
    '      ^ni_n == CONCAT("@NI", CONCAT(NUM_TO_STR(^ni_k), CONCAT("_", NUM_TO_STR(^ni_j))))',
    '      IF ^NI_SM(^ni_k) = 1',
    '         ^ni_t == CONCAT(^ni_n, CONCAT(" == ^NI_ZP(", CONCAT(NUM_TO_STR(^ni_i), ")")))',
    '         $ni_t',
    '         ^ni_t == CONCAT(^ni_n, " = 0")',
    '         $ni_t',
    '         WTC ^NI_WT',
    '      ELS',
    '         ^ni_t == CONCAT(^ni_n, CONCAT(" == ^NI_ZG(", CONCAT(NUM_TO_STR(^ni_i), ")")))',
    '         $ni_t',
    '         ^ni_t == CONCAT(^ni_n, " > 0")',
    '         $ni_t',
    '      END IF',
    '   END FOR',
    'END FOR',
  ];
  const post = p.report
    ? [
        'FOR ^ni_k 1 ^AS_N',
        '   ^ni_s == ^AS_SURF(^ni_k)',
        `   ^ni_v == @NOINFL(^ni_s, ${Zn}, 0)`,
        '   ^ni_y == ^NI_YMIN',
        `   ^ni_g == @NOINFLZ(^ni_k, ^ni_s, ${Zn})`,
        '   ^ni_f == 0',
        `   IF ABSF((CUY S^ni_s Z${Zn})) * (MAP S^ni_s Z${Zn}) * ^NI_YF < ^NI_FLT`,
        '      ^ni_f == 1',
        '   END IF',
        `   WRI Q"NOINFL after  S'd'  R='d.4d'  MAP='d.3d'  min(d2z/dy2 / c)='d.4d'  at y='d.3d'  gmin='d.4d'  flat='d'" ^ni_s (RDY S^ni_s) (MAP S^ni_s Z${Zn}) ^ni_v ^ni_y ^ni_g ^ni_f`,
        'END FOR',
      ]
    : [];
  return {
    decl: [
      'LCL NUM ^ni_k ^ni_s ^ni_v ^ni_y ^ni_c ^ni_m ^ni_b ^ni_j ^ni_r ^ni_g ^ni_i ^ni_f ^ni_na ^ni_o(6)',
      'LCL STR ^ni_n ^ni_t',
      'GBL NUM ^NI_MIN ^NI_NZ ^NI_YF ^NI_MODE ^NI_WT ^NI_VMIN ^NI_YMIN ^NI_SM(40)',
      'GBL NUM ^NI_FLT ^NI_SG(40) ^NI_CN(40) ^NI_ZG(1640) ^NI_ZP(1640)',
    ],
    settings: st,
    pre,
    aut,
    post,
  };
}
