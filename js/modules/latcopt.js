// latcopt — 离轴垂轴色差优化约束 @LATC / @LATCA：基于渐晕光瞳中点（CRA）或椭圆光瞳几何质心
//
// 相比 CODE V 自带的 LAT（仅约束一对波长、基于未渐晕光阑中心 R1）：
//   1. centroid 模式（默认）：对每个有效波长在渐晕椭圆光瞳内做 3 环 × 4 方位半圆高斯求积（12 条 RAYTRA），
//      直接算各波长的几何光斑质心 y_bar(w)，同时计入渐晕偏移和色彗差重心漂移，用于拉齐多色 Spot 中心、消除离轴彩带拖长。
//   2. mid 模式：只追渐晕光瞳中点 ((VLX-VUX)/2, (VLY-VUY)/2) 单光线（1 条 RAYTRA / 波长），等价于 CRA / R6 垂轴色差。
//
// 写法与 @SPHCHR 相同：默认"逐项"软约束（每个轴外视场、每个有效波长一条软约束 = y(w) - 加权平均，目标 0），
// 由一条 DSP 的 @LATRUN == @LATCA(^LA_ZM) 一次算完填进全局数组 ^LA_D，其余约束只读数组，轴上视场自动跳过。
import { fmt } from '../core/seq.js';

const MAXF = 12;
const tokens = (text) => String(text ?? '').split(/[\s,;，、]+/).map((t) => t.trim()).filter(Boolean);

function parseFields(text, ctx) {
  const toks = tokens(text);
  if (!toks.length || toks.some((t) => /^all$/i.test(t))) {
    if (toks.length > 1) ctx.warn('垂轴色差约束：视场里写了 all，其余视场号不用再写，已按全部轴外视场处理。');
    return { all: true, list: [] };
  }
  const out = [];
  for (const t of toks) {
    if (/^max$/i.test(t)) out.push('^FMAX');
    else if (/^\d+$/.test(t) && Number(t) >= 1) out.push(String(Number(t)));
    else ctx.error(`垂轴色差约束：视场 "${t}" 看不懂，写视场号、max（最大视场）或 all（全部轴外视场），用空格分开。`);
  }
  const uniq = [...new Set(out)];
  if (!uniq.length) return { all: true, list: [] };
  if (uniq.length > MAXF) {
    ctx.warn(`垂轴色差约束：最多 ${MAXF} 个视场，只用了前 ${MAXF} 个。`);
    uniq.length = MAXF;
  }
  return { all: false, list: uniq };
}

export default {
  id: 'latcopt',
  title: '垂轴色差约束（渐晕中点 / 光瞳质心 @LATC）',
  summary: '把离轴各波长的渐晕椭圆光瞳几何质心（含色彗差，拉圆多色 Spot）或渐晕光瞳中点（CRA）拉齐到一起；自动跳过轴上视场。权重 0 = 关。',
  category: 'constraints',
  version: '1.0.0',
  defaultOn: false,
  libs: ['LATCDEF.SEQ', 'LATC_DEF.SEQ', 'LATC_REPORT.SEQ'],
  params: [
    {
      key: 'mode', label: '像高定义', type: 'select', default: 'centroid',
      options: [
        { value: 'centroid', label: '渐晕椭圆光瞳质心（默认，计入渐晕与色彗差，直接拉齐多色 Spot）' },
        { value: 'mid', label: '渐晕光瞳中点单光线（CRA / R6 垂轴色差，最快）' },
      ],
      help: 'centroid 模式在渐晕椭圆光瞳内做高斯求积算光斑重心，接近 PSF_CRA 衍射质心；mid 模式只追渐晕中心单光线，接近 CRA。',
    },
    {
      key: 'form', label: '写法', type: 'select', default: 'wave',
      options: [
        { value: 'wave', label: '逐项：每个有效波长一条软约束（收敛好，推荐）' },
        { value: 'rms', label: '每个视场合成一个数（RMS 离散）做软约束' },
        { value: 'max', label: '每个视场的 RMS 离散 < 上限（硬约束）' },
      ],
    },
    {
      key: 'wt', label: '权重 la_wt', type: 'number', default: 0.2, step: 0.05,
      showIf: { form: ['wave', 'rms'] },
      help: '贡献 = (权重×1000×偏差 mm)²，按非轴上视场数均摊（视场多了总力度不变）。0 = 关；建议从 0.1~0.5 试起。',
    },
    {
      key: 'max', label: 'RMS 离散上限 (mm)', type: 'number', default: 0.002, step: 0.0005,
      showIf: { form: 'max' },
      help: '各波长质心相对平均值的 RMS 上限 [mm]（0.002 mm = 2 um，3 波长等权时约对应 4.9 um 总跨度）；0 = 关。',
    },
    {
      key: 'fields', label: '视场', type: 'text', default: 'all',
      help: '视场号（空格分开）、max（最大视场）或 all（全部轴外视场，自动跳过轴上）。例：all 或 5 8 max。',
    },
    {
      key: 'nr', label: '质心求积环带数', type: 'select', default: '3',
      showIf: { mode: 'centroid' },
      options: [
        { value: '3', label: '3 环 × 4 方位（12 光线/波长，推荐）' },
        { value: '2', label: '2 环 × 4 方位（8 光线/波长，更快）' },
      ],
    },
    {
      key: 'wmode', label: '波长权重', type: 'select', default: 'equal',
      options: [
        { value: 'equal', label: '全部有效波长等权（WTW > 0）' },
        { value: 'wtw', label: '用镜头的 WTW' },
      ],
    },
    { key: 'report', label: '优化前后打印各视场垂轴色差表', type: 'bool', default: true },
  ],
  describe(p) {
    const m = p.mode === 'mid' ? '渐晕中点' : '光瞳质心';
    const how = p.form === 'max' ? `RMS < ${p.max} mm` : `${p.form === 'rms' ? '每视场一条' : '每波长一条'}软约束，权重 ${p.wt}`;
    const fl = !tokens(p.fields).length || tokens(p.fields).some((t) => /^all$/i.test(t)) ? '全部轴外' : tokens(p.fields).join(' ');
    return `垂轴色差约束 @LATC（${m}）：视场 ${fl}，${how}`;
  },
  emit(p, ctx) {
    const mode = p.mode === 'mid' ? 1 : 2;
    const form = ['wave', 'rms', 'max'].includes(p.form) ? p.form : 'wave';
    const fields = parseFields(p.fields, ctx);
    const nr = Number(p.nr) === 2 ? 2 : 3;
    const on = form === 'max' ? '^LA_MAX > 0' : '^la_wt <> 0';

    if (ctx.cv === '11.5') ctx.warn('垂轴色差约束 @LATC 只在 CODE V 2026 里实测过，11.5 没有验证（仅用 RAYRSI/RAYTRA，语法兼容）。');

    const settings = [];
    if (form === 'max') {
      settings.push(
        '! 各波长质心/中点像高相对平均值的 RMS 离散上限 [mm]，0 = 关闭',
        `^LA_MAX == ${fmt(Number(p.max) || 0)}`,
      );
    } else {
      settings.push(
        '! 权重，0 = 关闭。调大 = 离轴多色中心拢得更紧（多色 Spot 更圆），其余像质让得更多',
        '! 误差函数贡献 = (la_wt * 1000)^2 × 有效波长数 × 轴外视场平均的 (各波长像高 RMS 离散 mm)^2',
        '! （实际 WTC = la_wt / SQRTF(非轴上视场数)：增减视场不改总力度）',
        `^la_wt == ${fmt(Number(p.wt) || 0)}`,
      );
    }
    settings.push(
      '! 1 = 优化前、后各打印一次各视场垂轴色差表   0 = 不打印',
      `^la_rep == ${p.report ? 1 : 0}`,
      '! 在哪个组态上算',
      `^LA_ZM == ${ctx.zoom}`,
      '! 像高定义：1 = 渐晕光瞳中点 (CRA/R6)   2 = 渐晕椭圆光瞳几何质心 (对应多色 Spot / PSF_CRA)',
      `^LA_MODE == ${mode}`,
      '! 质心模式径向高斯环带数（2 = 8 光线/波长，3 = 12 光线/波长）',
      `^LA_NR == ${nr}`,
      '! 波长权重：0 = 全部有效波长等权 (WTW > 0)   1 = 用镜头的 WTW',
      `^LA_WMODE == ${p.wmode === 'wtw' ? 1 : 0}`,
    );
    if (fields.all) {
      settings.push(`! 参与的视场个数：0 = 全部视场（运行时读镜头并自动跳过轴上视场，最多 ${MAXF} 个）`, '^LA_NF == 0');
    } else {
      settings.push('! 参与的视场个数和视场号（自动跳过轴上视场、越界与重复视场）', `^LA_NF == ${fields.list.length}`);
      fields.list.forEach((f, i) => settings.push(`^LA_FLD(${i + 1}) == ${f}`));
    }

    const pre = [
      '! 定义 @LATC / @LATCA、整理视场清单并打印优化前垂轴色差表',
      `IF ${on}`,
      '   IN LATCDEF',
      '   ^LA_NW == (NUM W)',
      '   IF ^LA_NW > 12',
      '      WRI Q"LATC: \'d\' wavelengths but only the first 12 are used" ^LA_NW',
      '      ^LA_NW == 12',
      '   END IF',
      '   ! 记录哪些波长权重非零（若全为 0 则全部参与）',
      '   ^la_nwa == 0',
      '   FOR ^la_w 1 ^LA_NW',
      '      ^LA_WOK(^la_w) == 0',
      '      IF (WTW W^la_w Z^LA_ZM) > 0',
      '         ^LA_WOK(^la_w) == 1',
      '         ^la_nwa == ^la_nwa + 1',
      '      END IF',
      '   END FOR',
      '   IF ^la_nwa = 0',
      '      FOR ^la_w 1 ^LA_NW',
      '         ^LA_WOK(^la_w) == 1',
      '      END FOR',
      '   END IF',
      '   ! ^LA_NF = 0：全部视场',
      '   IF ^LA_NF = 0',
      '      ^LA_NF == ^FMAX',
      `      IF ^LA_NF > ${MAXF}`,
      `         WRI Q"LATC: 'd' fields but only the first ${MAXF} are checked" ^LA_NF`,
      `         ^LA_NF == ${MAXF}`,
      '      END IF',
      '      FOR ^la_i 1 ^LA_NF',
      '         ^LA_FLD(^la_i) == ^la_i',
      '      END FOR',
      '   END IF',
      '   ! 去掉镜头里没有的和重复的视场',
      '   ^la_j == 0',
      '   FOR ^la_i 1 ^LA_NF',
      '      ^la_u == 1',
      '      IF (^LA_FLD(^la_i) < 1) OR (^LA_FLD(^la_i) > ^FMAX)',
      '         WRI Q"LATC: field \'d\' is not in this lens (\'d\' fields) - skipped" ^LA_FLD(^la_i) ^FMAX',
      '         ^la_u == 0',
      '      END IF',
      '      IF ^la_j >= 1',
      '         FOR ^la_q 1 ^la_j',
      '            IF ^LA_FLD(^la_q) = ^LA_FLD(^la_i)',
      '               ^la_u == 0',
      '            END IF',
      '         END FOR',
      '      END IF',
      '      IF ^la_u = 1',
      '         ^la_j == ^la_j + 1',
      '         ^LA_FLD(^la_j) == ^LA_FLD(^la_i)',
      '      END IF',
      '   END FOR',
      '   ^LA_NF == ^la_j',
      '   ! 先算一次：识别轴上视场 ^LA_FAX（轴上垂轴色差恒 0，不建约束）',
      '   ^la_k == @LATCA(^LA_ZM)',
      '   ^la_noff == 0',
      '   FOR ^la_i 1 ^LA_NF',
      '      IF ^LA_FAX(^la_i) = 0',
      '         ^la_noff == ^la_noff + 1',
      '      END IF',
      '   END FOR',
    ];
    if (form !== 'max') {
      pre.push(
        '   ^la_wte == 0',
        '   IF ^la_noff > 0',
        '      ^la_wte == ^la_wt / SQRTF(^la_noff)',
        '   END IF',
      );
    }
    pre.push(
      '   IF ^la_rep = 1',
      '      IN LATC_REPORT',
      '   END IF',
      'END IF',
    );

    const N = (v) => `NUM_TO_STR(${v})`;
    const cat = (...parts) => parts.reduceRight((acc, x) => (acc === null ? x : `CONCAT(${x}, ${acc})`), null);
    const aut = [];
    if (form === 'wave') {
      aut.push(
        '! >>> 垂轴色差约束（逐项）：每个轴外视场、每个有效波长一条软约束 = (y(w) - 加权平均) × 系数，目标 0',
        '! @LATRUN 只显示不约束：一次算完所有视场填进 ^LA_D，下面各条只读数组，必须排在最前面',
        `IF (${on}) AND (^la_noff > 0)`,
        '   @LATRUN == @LATCA(^LA_ZM)',
        '   DSP @LATRUN',
        '   FOR ^la_i 1 ^LA_NF',
        '      IF ^LA_FAX(^la_i) = 0',
        '         FOR ^la_w 1 ^LA_NW',
        '            IF ^LA_WOK(^la_w) = 1',
        `               ^la_n == ${cat('"@LATC_F"', N('^LA_FLD(^la_i)'), '"_W"', N('^la_w'))}`,
        `               ^la_c == ${cat('^la_n', '" == ^LA_D("', N('^la_i'), '","', N('^la_w'), '")"')}`,
        '               $la_c',
        '               ^la_c == CONCAT(^la_n, " = 0")',
        '               $la_c',
        '               WTC ^la_wte',
        '            END IF',
        '         END FOR',
        '      END IF',
        '   END FOR',
        'END IF',
      );
    } else {
      aut.push(
        form === 'rms'
          ? '! >>> 垂轴色差约束：每个轴外视场一条软约束（各波长像高 RMS 离散 = 0）；名字 @LATC_F视场'
          : '! >>> 垂轴色差约束：每个轴外视场各波长像高 RMS 离散 < ^LA_MAX（硬约束）；名字 @LATC_F视场',
        `IF (${on}) AND (^la_noff > 0)`,
        '   FOR ^la_i 1 ^LA_NF',
        '      IF ^LA_FAX(^la_i) = 0',
        `         ^la_n == CONCAT("@LATC_F", ${N('^LA_FLD(^la_i)')})`,
        `         ^la_c == ${cat('^la_n', '" == @LATC(^LA_FLD("', N('^la_i'), '"), ^LA_ZM, 0)"')}`,
        '         $la_c',
        form === 'rms' ? '         ^la_c == CONCAT(^la_n, " = 0")' : '         ^la_c == CONCAT(^la_n, " < ^LA_MAX")',
        '         $la_c',
        ...(form === 'rms' ? ['         WTC ^la_wte'] : []),
        '      END IF',
        '   END FOR',
        'END IF',
      );
    }

    const post = [
      '! 优化后各视场垂轴色差表（与优化前对照）',
      `IF (${on}) AND (^la_rep = 1)`,
      '   IN LATC_REPORT',
      'END IF',
    ];
    const decl = [
      'LCL NUM ^la_wt ^la_wte ^la_rep ^la_i ^la_j ^la_q ^la_w ^la_k ^la_u ^la_nwa ^la_noff',
      'LCL STR ^la_n ^la_c',
      'GBL NUM ^LA_MODE ^LA_WMODE ^LA_NR ^LA_NF ^LA_FLD(12) ^LA_ZM ^LA_NW ^LA_MAX ^LA_WOK(12)',
      'GBL NUM ^LA_D(12,12) ^LA_R(12) ^LA_S(12) ^LA_FAX(12)',
    ];
    return { decl, settings, pre, aut, post };
  },
};
