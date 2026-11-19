// noinfl — 非球面不反曲：口径内各环带的局部曲率和顶点 R 同向（(d2z/dy2)/c > 下限）
// 自动对所有识别出的非球面各加一条约束；不会像 E11（官方例子 d2z/dy2 = 0）那样把边缘掰平。
// 约束方式默认"自动"：起点不反曲的面用硬约束（保证不会长出反曲）；起点已经反曲的面用软约束
// （硬约束会让第一轮跳得太大、光线追不过去，见 lib/NOINFL_DEF.SEQ 文件头的实测）。
import { fmt } from '../core/seq.js';

export default {
  id: 'noinfl',
  title: '非球面不反曲',
  summary: '每个非球面取 N 个环带，要求 (d²z/dy²)/c 的最小值 > 下限（默认 0：只要不反向）。面、符号、硬/软全自动。',
  category: 'shape',
  version: '1.2.0',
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
    { key: 'wt', label: '软约束权重 WTC', type: 'number', default: 0.05, step: 0.01, showIf: { mode: ['auto', 'soft'] }, help: '贡献 = (WTC×1000×违反量)²' },
    { key: 'nz', label: '每面检查的环带数', type: 'number', default: 10, step: 1, min: 2 },
    { key: 'yf', label: '检查到通光口径的倍数', type: 'number', default: 1.0, step: 0.05, help: '1.0 = MAP（最大通光半口径）' },
    { key: 'slots', label: '最多约束几个非球面', type: 'number', default: 12, step: 1, min: 1, max: 40 },
    { key: 'report', label: '优化后也打印每面的最小比值', type: 'bool', default: true },
  ],
  describe(p) {
    const m = { auto: '自动硬/软', hard: '硬约束', soft: `软约束 WTC ${p.wt}` }[p.mode] || p.mode;
    return `非球面不反曲 @NOINFL：自动识别非球面，${p.nz} 个环带 (d²z/dy²)/c > ${p.min}，${m}`;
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
