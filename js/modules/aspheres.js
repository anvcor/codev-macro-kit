// aspheres — 自动识别非球面（TYP SUR 不是 SPH / CON / CYL），结果放在 ^AS_N / ^AS_SURF(k)
// 不反曲约束、SNA 上限都用这张表；顶点为平面的非球面单独记在 ^AS_FLAT，不参与"同向"判据。
import { parseSurfList } from '../core/seq.js';

export default {
  id: 'aspheres',
  title: '非球面识别',
  summary: '宏开头自动找出所有非球面并打印清单；需要时可排除个别面。',
  category: 'shape',
  version: '1.0.0',
  auto: true, // 被 noinfl / sna_cap 需要时自动打开
  params: [
    { key: 'excl', label: '排除的面', type: 'text', default: '', help: '这些面不当作非球面处理，如 "5 9"' },
  ],
  emit(p) {
    const ex = parseSurfList(p.excl);
    const pre = [
      '! 自动识别非球面：TYP SUR 不是 SPH / CON / CYL 的面',
      '^AS_N == 0',
      '^as_ns == (NUM S) - 1',
      'FOR ^as_i 1 ^as_ns',
      '   ^as_t == (TYP SUR S^as_i)',
      '   ^as_ok == 0',
      '   IF (^as_t <> "SPH") AND (^as_t <> "CON") AND (^as_t <> "CYL")',
      '      ^as_ok == 1',
      '   END IF',
      ...ex.flatMap((s) => [`   IF ^as_i = ${s}`, '      ^as_ok == 0', '   END IF']),
      '   IF ^as_ok = 1',
      '      IF ABSF((CUY S^as_i)) > 1E-10',
      '         ^AS_N == ^AS_N + 1',
      '         ^AS_SURF(^AS_N) == ^as_i',
      '      ELS',
      '         WRI Q"ASPH: S\'d\' has a flat vertex, no R direction to compare - skipped" ^as_i',
      '      END IF',
      '   END IF',
      'END FOR',
      'WRI Q"ASPH: \'d\' aspheric surfaces found" ^AS_N',
    ];
    return {
      decl: ['LCL NUM ^as_i ^as_ns ^as_ok', 'LCL STR ^as_t', 'GBL NUM ^AS_N ^AS_SURF(40)'],
      pre,
    };
  },
};
