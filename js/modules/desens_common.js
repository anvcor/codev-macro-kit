// desens_common — 降敏项公共设置：参与计算的组态、统计面范围、补偿器面范围（来自"补偿器"表）
import { fmt } from '../core/seq.js';
import { elementComps } from './comp.js';

export default {
  id: 'desens_common',
  title: '降敏公共设置',
  summary: '均匀化和 SNS 共用：组态列表、面范围（默认到最后一个面，不再写死 30）、补偿元件的面。',
  category: 'desens',
  version: '1.0.0',
  auto: true, // 被 uniform / sns 需要时自动打开
  params: [
    { key: 'zooms', label: '参与计算的组态', type: 'text', default: '1', help: '空格分隔，如 "1" 或 "1 2"；写 all = 全部组态。' },
    { key: 's1', label: '统计面范围：起', type: 'number', default: 1, step: 1 },
    { key: 's2', label: '统计面范围：止', type: 'number', default: 0, step: 1, help: '0 = (NUM S)-1，即像面前最后一个面' },
  ],
  emit(p, ctx) {
    const comps = elementComps(ctx.p('comp').rows);
    if (comps.length > 2) ctx.warn('降敏项只能跳过前两个元件补偿器，其余的会参与统计。');
    const c = [comps[0] || {}, comps[1] || {}];
    const num = (v) => (/^\d+$/.test(String(v ?? '').trim()) ? String(v).trim() : '0');

    const settings = [
      '! 降敏项统计的面范围（均匀化和敏感度项共用）；范围内的哑面（光阑）自动跳过',
      `^UNI_S1 == ${fmt(p.s1 || 1)}`,
      `^UNI_S2 == ${Number(p.s2) > 0 ? fmt(p.s2) : '(NUM S) - 1'}`,
      '! 补偿元件的面范围（来自补偿器表；不用的填 0）',
      `^CMP1_S1 == ${num(c[0].s1)}`,
      `^CMP1_S2 == ${num(c[0].s2 || c[0].s1)}`,
      `^CMP2_S1 == ${num(c[1].s1)}`,
      `^CMP2_S2 == ${num(c[1].s2 || c[1].s1)}`,
    ];

    const z = String(p.zooms || '1').trim();
    settings.push('! 参与降敏项计算的组态');
    if (/^all$/i.test(z)) {
      settings.push('^ZM_N == (NUM Z)', 'FOR ^zi 1 (NUM Z)', '   ^ZM_LIST(^zi) == ^zi', 'END FOR');
    } else {
      const list = z.split(/[\s,]+/).filter((s) => /^\d+$/.test(s));
      if (!list.length) list.push(String(ctx.zoom));
      settings.push(`^ZM_N == ${list.length}`, ...list.map((v, i) => `^ZM_LIST(${i + 1}) == ${v}`));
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
