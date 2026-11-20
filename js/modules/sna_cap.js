// sna_cap — 非球面 SNA 硬上限：E11 写的是 SNA S1/S2/SI-4/SI-3 < 20，这里自动对所有非球面各加一条
//
// CODE V 11.5 能识别 AUT 里的 "SNA Sk < x" 语法，但算不出 SNA（值 = -9999），
// 求导时报 "Invalid data" 并中止整个宏（2026-11-20 56AIR_II 实测）。
// 所以宏在运行时读 (CVV) 版本号：10.x / 11.x 自动跳过这一段并打印提示，同一个宏两个版本都能跑。
import { fmt } from '../core/seq.js';

export default {
  id: 'sna_cap',
  title: '非球面 SNA 上限（仅 2026）',
  summary: '对每个识别出的非球面加 SNA Sk < 上限；在 CODE V 11.5 里运行时自动跳过（11.5 算不出 SNA）。',
  category: 'shape',
  version: '1.1.0',
  defaultOn: true,
  // 目标选 11.5 时整段不写，也就不需要非球面识别
  requires: (p, cfg) => (String(cfg.modules.lens?.p?.cv) === '11.5' ? [] : ['aspheres']),
  params: [
    { key: 'max', label: 'SNA 上限', type: 'number', default: 20, step: 1, help: 'E11 用 20，35LAB 用 50' },
  ],
  describe(p) {
    return `非球面 SNA 上限：每个非球面 SNA < ${p.max}（11.5 运行时自动跳过）`;
  },
  emit(p, ctx) {
    if (ctx.cv === '11.5') {
      ctx.warn('目标是 CODE V 11.5：11.5 算不出 SNA（-9999，会 Invalid data 中止），"非球面 SNA 上限"已略去。');
      return {};
    }
    return {
      decl: ['LCL NUM ^sna_k ^sna_s ^SNA_MAX ^sna_ok', 'LCL STR ^sna_cv'],
      settings: ['! 每个非球面的 SNA 上限', `^SNA_MAX == ${fmt(p.max)}`],
      pre: [
        '! CODE V 10.x / 11.x 能识别 SNA 约束但算不出（-9999），会 Invalid data 中止：这些版本自动跳过',
        '^sna_cv == (CVV)',
        '^sna_ok == 1',
        'IF (SUBSTR(^sna_cv,1,3) = "11.") OR (SUBSTR(^sna_cv,1,3) = "10.")',
        '   ^sna_ok == 0',
        '   WRI "SNA cap skipped: this CODE V version cannot evaluate SNA in AUT"',
        'END IF',
      ],
      aut: [
        '! >>> 非球面 SNA 上限（面号来自 ^AS_SURF；11.5 自动跳过）',
        'IF ^sna_ok = 1',
        '   FOR ^sna_k 1 ^AS_N',
        '      ^sna_s == ^AS_SURF(^sna_k)',
        '      SNA S^sna_s < ^SNA_MAX',
        '   END FOR',
        'END IF',
      ],
    };
  },
};
