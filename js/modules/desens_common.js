// desens_common — 降敏项公共设置：参与计算的组态、统计面范围、补偿器面范围（来自"补偿器"表）
//
// 组态：默认只用优化组态（Z1 = INF）。三阶均匀化和 SNS 在多个组态上一起算，会把 INF 的像质拖下来
// （用户的经验，E11 起一直只用 Z1），所以只有明确填了别的组态才会多算，并且会给提示。
import { fmt } from '../core/seq.js';
import { compList, elementRanges } from '../core/comps.js';

export default {
  id: 'desens_common',
  title: '降敏公共设置',
  summary: '均匀化和 SNS 共用：只在优化组态 Z1 上算；面范围默认到最后一个面（不再写死 30）；跳过补偿元件的面。',
  category: 'desens',
  version: '1.1.0',
  auto: true, // 被 uniform / sns 需要时自动打开
  params: [
    {
      key: 'zooms', label: '降敏用的组态', type: 'text', default: '',
      help: '留空 = 只用优化组态（Z1）。多个组态一起降敏会拖累像质，一般不要填；确实要时写 "1 2" 或 all。',
    },
    { key: 's1', label: '统计面范围：起', type: 'number', default: 1, step: 1 },
    { key: 's2', label: '统计面范围：止', type: 'number', default: 0, step: 1, help: '0 = (NUM S)-1（像面前最后一面）；负数 -k = (NUM S)-k（如 -3 = SI-3，自动排除 2 面保护玻璃）' },
  ],
  emit(p, ctx) {
    const comps = elementRanges(compList(ctx).list);
    if (comps.length > 2) ctx.warn('降敏项只能跳过前两个元件补偿器，其余的会参与统计。');
    const c = [comps[0] || {}, comps[1] || {}];
    const num = (v) => (Number.isFinite(v) ? String(v) : '0');

    const s2v = Number(p.s2) || 0;
    const s2Expr = s2v > 0 ? fmt(s2v) : s2v < 0 ? `(NUM S) - ${Math.abs(Math.round(s2v))}` : '(NUM S) - 1';

    const settings = [
      '! 降敏项统计的面范围（均匀化和敏感度项共用）；范围内的哑面（光阑）自动跳过',
      `^UNI_S1 == ${fmt(p.s1 || 1)}`,
      `^UNI_S2 == ${s2Expr}`,
      '! 补偿元件的面范围（来自补偿器表和手写的 CMP 行；不用的填 0）',
      `^CMP1_S1 == ${num(c[0].a)}`,
      `^CMP1_S2 == ${num(c[0].b)}`,
      `^CMP2_S1 == ${num(c[1].a)}`,
      `^CMP2_S2 == ${num(c[1].b)}`,
    ];

    const z = String(p.zooms ?? '').trim();
    const list = z.split(/[\s,]+/).filter((s) => /^\d+$/.test(s));
    if (/^all$/i.test(z)) {
      ctx.warn('降敏项设成了全部组态一起算：会拖累 INF 的像质，一般只用 Z1。');
      settings.push(
        '! 降敏项在全部组态上一起算（注意：会拖累 INF 像质）',
        '^ZM_N == (NUM Z)',
        'FOR ^zi 1 (NUM Z)',
        '   ^ZM_LIST(^zi) == ^zi',
        'END FOR',
      );
    } else if (list.length > 1 || (list.length === 1 && Number(list[0]) !== ctx.zoom)) {
      if (list.length > 1) ctx.warn(`降敏项用了 ${list.length} 个组态（Z${list.join(' Z')}）：会拖累 INF 的像质，一般只用 Z${ctx.zoom}。`);
      settings.push(
        `! 降敏项计算的组态：Z${list.join(' Z')}`,
        `^ZM_N == ${list.length}`,
        ...list.map((v, i) => `^ZM_LIST(${i + 1}) == ${v}`),
      );
    } else {
      settings.push(
        `! 降敏项只在 Z${ctx.zoom}（优化组态）上算；多个组态一起降敏会拖累像质`,
        '^ZM_N == 1',
        `^ZM_LIST(1) == ${ctx.zoom}`,
      );
    }

    return {
      decl: [
        'LCL NUM ^zi',
        'GBL NUM ^ZM_LIST(20) ^ZM_N ^UNI_S1 ^UNI_S2',
        'GBL NUM ^CMP1_S1 ^CMP1_S2 ^CMP2_S1 ^CMP2_S2',
      ],
      settings,
    };
  },
};
