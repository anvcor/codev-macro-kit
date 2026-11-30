// sphchr — 色球差收拢 @SPHCHR：指定光瞳环带上，各波长纵向焦点（LSA 图上各条曲线）拢到一起
//
// FIE 选项的 LSA 图只能看，不能进 AUT。@SPHCHR 用实光线算同一个量（轴上和 FIE 的 LSA 表逐位一致），
// 并推广到轴外视场：子午用上下一对光线的交点，弧矢用一条弧矢光线回到子午面的位置。
//
// 默认写法是"逐项"：每个视场、每个环带、每个方向（子午 / 弧矢）、每个波长各一条软约束，
// 值 = 该波长的焦点 − 各波长平均。各条都接近线性，短试跑里比合成一个数收敛好；分开写，符号相反的偏差不会互相抵消。
// 所有项由 @SPHCHRA 一次算完放进全局数组 ^SC_D，一条只显示不约束的 @SPHRUN（DSP）带着它重算，其余约束只读数组
// ——官方 SDERIVF / MTF_1FLD / @FIFTH 例子的套路。约束的名字和条数在运行时按镜头的视场数、波长数生成
// （官方 fit_dnc.seq 的写法：把一行命令拼成字符串，用 $变量 执行），所以宏里不用按最大数量留位置。
//
// 视场可以写 all：运行时取镜头的全部视场（最多 12 个）。权重按视场数折算（实际 WTC = 权重 / √视场数），
// 所以加视场不会让这一项整体变重，一个权重管到底。
import { fmt } from '../core/seq.js';

const MAXF = 12;
const tokens = (text) => String(text ?? '').split(/[\s,;，、]+/).map((t) => t.trim()).filter(Boolean);

/** 视场列表：数字、max（= 最大视场 ^FMAX）或 all（全部视场，运行时确定）。返回 { all, list } */
function parseFields(text, ctx) {
  const toks = tokens(text);
  if (toks.some((t) => /^all$/i.test(t))) {
    if (toks.length > 1) ctx.warn('色球差收拢：视场里写了 all，其余的视场号不用再写，已按全部视场处理。');
    return { all: true, list: [] };
  }
  const out = [];
  for (const t of toks) {
    if (/^max$/i.test(t)) out.push('^FMAX');
    else if (/^\d+$/.test(t) && Number(t) >= 1) out.push(String(Number(t)));
    else ctx.error(`色球差收拢：视场 "${t}" 看不懂，写视场号、max（最大视场）或 all（全部视场），用空格分开。`);
  }
  const uniq = [...new Set(out)];
  if (!uniq.length) uniq.push('1');
  if (uniq.length > MAXF) {
    ctx.warn(`色球差收拢：最多 ${MAXF} 个视场，只用了前 ${MAXF} 个。`);
    uniq.length = MAXF;
  }
  return { all: false, list: uniq };
}

/** lo < 数 <= hi 的列表 */
function parseNums(text, ctx, what, lo, hi) {
  const out = [];
  for (const t of tokens(text)) {
    const v = Number(t);
    if (!Number.isFinite(v) || v <= lo || v > hi) ctx.error(`色球差收拢：${what} "${t}" 应该是大于 ${lo}、不超过 ${hi} 的数。`);
    else out.push(v);
  }
  return out;
}

export default {
  id: 'sphchr',
  title: '色球差收拢（LSA 各波长拢到一起）',
  summary: '指定光瞳环带（默认光瞳边缘）上，各波长的纵向焦点相对平均值的偏差作惩罚；轴上就是 LSA 图末端收拢，也可以加轴外视场或全部视场。权重 0 = 关。',
  category: 'constraints',
  version: '1.2.1',
  defaultOn: false,
  libs: ['SPHCHRDEF.SEQ', 'SPHCHR_DEF.SEQ', 'SPHCHR_REPORT.SEQ'],
  params: [
    {
      key: 'form', label: '写法', type: 'select', default: 'wave',
      options: [
        { value: 'wave', label: '逐项：每个波长一条软约束（收敛好，推荐）' },
        { value: 'rms', label: '每个视场合成一个数（RMS 离散）做软约束' },
        { value: 'max', label: '每个视场的 RMS 离散 < 上限（硬约束）' },
      ],
    },
    { key: 'wt', label: '权重 sc_wt', type: 'number', default: 0.1, step: 0.01, showIf: { form: ['wave', 'rms'] }, help: '贡献 = (权重×1000×偏差 mm)²，对视场取平均（视场多了不用改权重）。一只 F1.8 定焦（玻璃是变量）的 30 轮短试跑，只管轴上：0.1 → 末端离散 −25%，像质项 +9%，玻璃变化很大。0 = 关' },
    { key: 'max', label: 'RMS 离散上限 (mm)', type: 'number', default: 0.01, step: 0.001, showIf: { form: 'max' }, help: '各波长焦点相对平均值的 RMS；0 = 关。轴外视场在"按会聚角折算"打开时比的是折算后的 RMS' },
    { key: 'fields', label: '视场', type: 'text', default: '1', help: '视场号，空格分开；max = 最大视场；all = 全部视场。只写 1 = 只管轴上（LSA 图）。例：1 5 max' },
    { key: 'norm', label: '轴外按光束会聚角折算', type: 'bool', default: true, help: '渐晕大的视场光束窄，同样的弥散对应的纵向离焦更大；折算后各视场按同样的横向弥散计，边缘视场不会被放大。轴上不受影响' },
    { key: 'zones', label: '相对光瞳高度', type: 'text', default: '1', help: '0~1，空格分开，最多 6 个。1 = 光瞳边缘（末端收拢）；0.7071 = 0.7 带。例：0.85 1' },
    { key: 'zw', label: '各环带的权重', type: 'text', default: '', help: '和上一栏一一对应；留空 = 都是 1' },
    {
      key: 'wmode', label: '波长权重', type: 'select', default: 'equal',
      options: [
        { value: 'equal', label: '各波长一样重（LSA 图上看到的）' },
        { value: 'wtw', label: '用镜头的 WTW' },
      ],
    },
    {
      key: 'ts', label: '轴外视场算哪个方向', type: 'select', default: 'both',
      options: [
        { value: 'both', label: '子午和弧矢都算' },
        { value: 't', label: '只算子午' },
        { value: 's', label: '只算弧矢' },
      ],
    },
    { key: 'report', label: '优化前后打印各波长的焦点表', type: 'bool', default: true },
  ],
  describe(p) {
    const how = p.form === 'max' ? `RMS 离散 < ${p.max} mm` : `${p.form === 'rms' ? '每个视场一条' : '每个波长一条'}软约束，权重 ${p.wt}`;
    const fl = tokens(p.fields).some((t) => /^all$/i.test(t)) ? '全部' : tokens(p.fields).join(' ') || '1';
    return `色球差收拢 @SPHCHR：视场 ${fl}，相对光瞳高度 ${tokens(p.zones).join(' ') || '1'}，${how}`;
  },
  emit(p, ctx) {
    const form = ['wave', 'rms', 'max'].includes(p.form) ? p.form : 'wave';
    const fields = parseFields(p.fields, ctx);
    let zones = parseNums(p.zones, ctx, '相对光瞳高度', 0, 1);
    if (!zones.length) zones = [1];
    if (zones.length > 6) {
      ctx.warn('色球差收拢：最多 6 个环带，只用了前 6 个。');
      zones.length = 6;
    }
    const zwIn = parseNums(p.zw, ctx, '环带权重', 0, 1e6);
    if (zwIn.length && zwIn.length !== zones.length) ctx.warn(`色球差收拢：环带权重有 ${zwIn.length} 个，环带有 ${zones.length} 个；没对上的按 1 算。`);
    if (ctx.cv === '11.5') ctx.warn('色球差收拢 @SPHCHR 只在 CODE V 2026 里跑过，11.5 没有验证。');

    const on = form === 'max' ? '^SC_MAX > 0' : '^sc_wt <> 0';
    const settings = [];
    if (form === 'max') {
      settings.push(
        '! 各波长纵向焦点的 RMS 离散上限 [mm]，0 = 关闭',
        '! （轴外视场在折算打开时比的是折算后的 RMS：没折算的纵向量可以大到 1 / 折算系数 倍；要按原始纵向量设上限就把 ^SC_NORM 设成 0）',
        `^SC_MAX == ${fmt(Number(p.max) || 0)}`,
      );
    } else {
      settings.push(
        '! 权重，0 = 关闭。调大 = 各波长的焦点拢得更紧，其余像质让得更多',
        form === 'wave'
          ? '! 误差函数贡献 = (sc_wt * 1000)^2 × 波长数 × 各视场平均的 (各波长焦点的 RMS 离散 mm)^2'
          : '! 误差函数贡献 = (sc_wt * 1000)^2 × 各视场平均的 (各波长焦点的 RMS 离散 mm)^2',
        '! （实际用的 WTC = sc_wt / SQRTF(视场数)：视场多了这一项不会整体变重）',
        `^sc_wt == ${fmt(Number(p.wt) || 0)}`,
      );
    }
    settings.push(
      '! 1 = 优化前、后各打印一次各波长的纵向焦点表   0 = 不打印',
      `^sc_rep == ${p.report ? 1 : 0}`,
      '! 在哪个组态上算',
      `^SC_ZM == ${ctx.zoom}`,
      '! 相对光瞳高度（渐晕后光瞳，1 = R2 / R3 所在的光瞳边缘）和各自的权重',
      `^SC_NZ == ${zones.length}`,
    );
    zones.forEach((z, i) => {
      settings.push(`^SC_RHO(${i + 1}) == ${fmt(z)}`, `^SC_ZW(${i + 1}) == ${fmt(zwIn[i] ?? 1)}`);
    });
    settings.push(
      '! 波长权重：0 = 各波长一样重（LSA 图上看到的）   1 = 用镜头的 WTW',
      `^SC_WMODE == ${p.wmode === 'wtw' ? 1 : 0}`,
      '! 轴外视场：0 = 子午和弧矢都算   1 = 只算子午   2 = 只算弧矢',
      `^SC_TS == ${{ both: 0, t: 1, s: 2 }[p.ts] ?? 0}`,
      '! 轴外视场：1 = 按光束会聚角折算到轴上（边缘视场不被放大）   0 = 直接用纵向量',
      `^SC_NORM == ${p.norm === false ? 0 : 1}`,
    );
    if (fields.all) {
      settings.push(`! 参与的视场个数：0 = 全部视场（运行时从镜头读，最多 ${MAXF} 个）`, '^SC_NF == 0');
    } else {
      settings.push('! 参与的视场个数和视场号（1 = 轴上；个数填 0 = 全部视场）。镜头里没有的视场、重复的视场运行时自动去掉', `^SC_NF == ${fields.list.length}`);
      fields.list.forEach((f, i) => settings.push(`^SC_FLD(${i + 1}) == ${f}`));
    }

    const pre = [
      '! 定义函数、整理视场清单、打印优化前各波长的纵向焦点表',
      `IF ${on}`,
      '   IN SPHCHRDEF',
      '   ^SC_NW == (NUM W)',
      '   IF ^SC_NW > 12',
      `      WRI Q"SPHCHR: 'd' wavelengths but only the first 12 are used" ^SC_NW`,
      '      ^SC_NW == 12',
      '   END IF',
      '   ! ^SC_NF = 0：全部视场',
      '   IF ^SC_NF = 0',
      '      ^SC_NF == ^FMAX',
      `      IF ^SC_NF > ${MAXF}`,
      `         WRI Q"SPHCHR: 'd' fields but only the first ${MAXF} are constrained" ^SC_NF`,
      `         ^SC_NF == ${MAXF}`,
      '      END IF',
      '      FOR ^sc_i 1 ^SC_NF',
      '         ^SC_FLD(^sc_i) == ^sc_i',
      '      END FOR',
      '   END IF',
      '   ! 镜头里没有的视场去掉（函数会把它当成视场 1 来算）；重复的只留一个（max 和写明的视场号可能是同一个）',
      '   ^sc_j == 0',
      '   FOR ^sc_i 1 ^SC_NF',
      '      ^sc_u == 1',
      '      IF (^SC_FLD(^sc_i) < 1) OR (^SC_FLD(^sc_i) > ^FMAX)',
      `         WRI Q"SPHCHR: field 'd' is not in this lens ('d' fields) - skipped" ^SC_FLD(^sc_i) ^FMAX`,
      '         ^sc_u == 0',
      '      END IF',
      '      IF ^sc_j >= 1',
      '         FOR ^sc_s 1 ^sc_j',
      '            IF ^SC_FLD(^sc_s) = ^SC_FLD(^sc_i)',
      '               ^sc_u == 0',
      '            END IF',
      '         END FOR',
      '      END IF',
      '      IF ^sc_u = 1',
      '         ^sc_j == ^sc_j + 1',
      '         ^SC_FLD(^sc_j) == ^SC_FLD(^sc_i)',
      '      END IF',
      '   END FOR',
      '   ^SC_NF == ^sc_j',
      '   IF ^SC_NF = 0',
      '      WRI "SPHCHR: no valid field in the list - field 1 is used"',
      '      ^SC_NF == 1',
      '      ^SC_FLD(1) == 1',
      '   END IF',
    ];
    if (form !== 'max') pre.push('   ^sc_wte == ^sc_wt / SQRTF(^SC_NF)');
    if (form === 'wave') pre.push('   ! 先算一次：填好 ^SC_FAX（哪些视场是轴上视场，它们的弧矢项不加约束）', '   ^sc_k == @SPHCHRA(^SC_ZM)');
    pre.push('   IF ^sc_rep = 1', '      IN SPHCHR_REPORT', '   END IF', 'END IF');

    const N = (v) => `NUM_TO_STR(${v})`;
    const cat = (...parts) => parts.reduceRight((acc, x) => (acc === null ? x : `CONCAT(${x}, ${acc})`), null);
    const aut = [];
    if (form === 'wave') {
      aut.push(
        '! >>> 色球差收拢（逐项）：每个视场、每个环带、每个方向、每个波长一条软约束，目标 0',
        '!     值 = (该波长的纵向焦点 − 各波长平均) × 系数；名字 @SPHT_F视场_Z环带_W波长（T 子午 / S 弧矢），运行时按镜头生成',
        '!     系数：只管轴上、1 个环带、各波长等权时 = 1；轴外含方向占比（T、S 各 0.707）和会聚角折算，多个环带含环带占比',
        '! @SPHRUN 只显示不约束：它每次把所有项算一遍放进 ^SC_D，下面各条只读数组，所以必须排在最前面',
        `IF ${on}`,
        '   @SPHRUN == @SPHCHRA(^SC_ZM)',
        '   DSP @SPHRUN',
        '   FOR ^sc_i 1 ^SC_NF',
        '      FOR ^sc_j 1 ^SC_NZ',
        '         FOR ^sc_s 1 2',
        '            ! 这一组用不用：轴上视场只有 T；只算一个方向时另一个方向不用',
        '            ^sc_u == 1',
        '            IF (^sc_s = 2) AND ((^SC_FAX(^sc_i) = 1) OR (^SC_TS = 1))',
        '               ^sc_u == 0',
        '            END IF',
        '            IF (^sc_s = 1) AND (^SC_FAX(^sc_i) = 0) AND (^SC_TS = 2)',
        '               ^sc_u == 0',
        '            END IF',
        '            IF ^sc_u = 1',
        '               FOR ^sc_w 1 ^SC_NW',
        '                  ^sc_k == ((^sc_j - 1) * 2 + ^sc_s - 1) * 12 + ^sc_w',
        `                  ^sc_n == ${cat('"@SPH"', '^sc_dn(^sc_s)', '"_F"', N('^SC_FLD(^sc_i)'), '"_Z"', N('^sc_j'), '"_W"', N('^sc_w'))}`,
        `                  ^sc_c == ${cat('^sc_n', '" == ^SC_D("', N('^sc_i'), '","', N('^sc_k'), '")"')}`,
        '                  $sc_c',
        '                  ^sc_c == CONCAT(^sc_n, " = 0")',
        '                  $sc_c',
        '                  WTC ^sc_wte',
        '               END FOR',
        '            END IF',
        '         END FOR',
        '      END FOR',
        '   END FOR',
        'END IF',
      );
    } else {
      aut.push(
        form === 'rms'
          ? '! >>> 色球差收拢：每个视场一条软约束（各波长纵向焦点的 RMS 离散），目标 0；名字 @SPHC_F视场，运行时生成'
          : '! >>> 色球差收拢：每个视场各波长纵向焦点的 RMS 离散 < ^SC_MAX（硬约束）；名字 @SPHC_F视场，运行时生成',
        `IF ${on}`,
        '   FOR ^sc_i 1 ^SC_NF',
        `      ^sc_n == CONCAT("@SPHC_F", ${N('^SC_FLD(^sc_i)')})`,
        `      ^sc_c == ${cat('^sc_n', '" == @SPHCHR(^SC_FLD("', N('^sc_i'), '"), ^SC_ZM, 0)"')}`,
        '      $sc_c',
      );
      if (form === 'rms') aut.push('      ^sc_c == CONCAT(^sc_n, " = 0")', '      $sc_c', '      WTC ^sc_wte');
      else aut.push('      ^sc_c == CONCAT(^sc_n, " < ^SC_MAX")', '      $sc_c');
      aut.push('   END FOR', 'END IF');
    }

    const post = [
      '! 优化后各波长的纵向焦点表（和优化前那张对照着看）',
      `IF (${on}) AND (^sc_rep = 1)`,
      '   IN SPHCHR_REPORT',
      'END IF',
    ];
    const decl = [
      'LCL NUM ^sc_wt ^sc_wte ^sc_rep ^sc_i ^sc_j ^sc_s ^sc_w ^sc_k ^sc_u',
      'LCL STR ^sc_n ^sc_c ^sc_dn(2)',
      'GBL NUM ^SC_NZ ^SC_RHO(6) ^SC_ZW(6) ^SC_WMODE ^SC_TS ^SC_NORM ^SC_NF ^SC_FLD(12) ^SC_ZM ^SC_NW ^SC_MAX',
      'GBL NUM ^SC_D(12,144) ^SC_R(12) ^SC_FAX(12)',
    ];
    settings.push('^sc_dn(1) == "T"', '^sc_dn(2) == "S"');
    return { decl, settings, pre, aut, post };
  },
};
