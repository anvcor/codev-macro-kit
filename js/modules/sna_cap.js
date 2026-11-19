// sna_cap — 非球面 SNA 硬上限：E11 写的是 SNA S1/S2/SI-4/SI-3 < 20，这里自动对所有非球面各加一条
import { fmt } from '../core/seq.js';

export default {
  id: 'sna_cap',
  title: '非球面 SNA 上限（仅 2026）',
  summary: '对每个识别出的非球面加 SNA Sk < 上限。个别面要不同上限时，在"基本约束"里另写一行。',
  category: 'shape',
  version: '1.0.0',
  defaultOn: true,
  // 11.5 没有 SNA 约束，这时不需要非球面识别
  requires: (p, cfg) => (String(cfg.modules.lens?.p?.cv) === '11.5' ? [] : ['aspheres']),
  params: [
    { key: 'max', label: 'SNA 上限', type: 'number', default: 20, step: 1, help: 'E11 用 20，35LAB 用 50' },
  ],
  describe(p) {
    return `非球面 SNA 上限：每个非球面 SNA < ${p.max}`;
  },
  emit(p, ctx) {
    if (ctx.cv === '11.5') {
      ctx.warn('CODE V 11.5 的 AUT 没有 SNA 约束，"非球面 SNA 上限"已略去。');
      return {};
    }
    return {
      decl: ['LCL NUM ^sna_k ^sna_s', 'LCL NUM ^SNA_MAX'],
      settings: ['! 每个非球面的 SNA 上限', `^SNA_MAX == ${fmt(p.max)}`],
      aut: [
        '! >>> 非球面 SNA 上限（面号来自 ^AS_SURF）',
        'FOR ^sna_k 1 ^AS_N',
        '   ^sna_s == ^AS_SURF(^sna_k)',
        '   SNA S^sna_s < ^SNA_MAX',
        'END FOR',
      ],
    };
  },
};
