// 测试用例：预设 + 改动。expect = [[宏里应有/不应有的文字, true|false], ...]
export const CASES = [
  {
    id: 'e11_default',
    preset: 'e11',
    project: { name: 'T35F14', title: '测试 35mm F1.4', lens: 'T35F14_E1.len' },
    expect: [
      ['@UNIFORM_EX("TAS", ^UNI_S1, ^UNI_S2)', true],
      ['@SENS_EX("SNS", ^UNI_S1, ^UNI_S2)', true],
      ['AOI R1 SI W^WREF F^FMAX Z1 < ^CRA_MAX', true],
      ['@NOINF_1 == @NOINFL(^AS_SURF(1), 1, 0)', true],
      ['SNA S^sna_s < ^SNA_MAX', true], ['IF ^sna_ok = 1', true],
      ['^UNI_S2 == (NUM S) - 1', true],
      ['^ZM_N == 1\r\n^ZM_LIST(1) == 1', true],
      ['FOR ^zi 1 (NUM Z)', false],
      ['F10', false],
      [' ABS)', false],
    ],
  },
  {
    id: 'e11_cv115',
    preset: 'e11',
    project: { name: 'T35F14' },
    modules: {
      lens: { p: { cv: '11.5' } },
      constraints: { p: { spec: [
        { on: true, text: 'EFL Z1 < 35', note: '' },
        { on: true, text: 'DIY F^FMAX Z1 < 0.03', note: '' },
        { on: true, text: 'DIY F^FMAX Z1 > -0.03', note: '' },
        { on: true, text: 'OAL S1..I Z1 < 130', note: '' },
      ] } },
    },
    expect: [['SNA S', false], ['@NOINFL', true]],
  },
  {
    id: 'e11_cv115_noinfl_off',
    preset: 'e11',
    project: { name: 'T35F14' },
    modules: { lens: { p: { cv: '11.5' } }, noinfl: { on: false } },
    expect: [['@NOINFL', false], ['ASPH:', false]],
  },
  {
    id: 'cv115_soft_r6_sum',
    preset: 'e11',
    project: { name: 'TZY34' },
    modules: {
      lens: { p: { cv: '11.5' } },
      constraints: { p: { spec: [
        { on: true, text: 'EFL Z1 < 35', note: '' },
        { on: true, text: 'DIY F^FMAX Z1 < 0.03', note: '' },
        { on: true, text: 'DIY F^FMAX Z1 > -0.03', note: '' },
        { on: true, text: 'OAL S1..I Z1 < 130', note: '' },
      ] } },
      noinfl: { p: { mode: 'soft', wt: 0.05 } },
      cra: { p: { ray: 'R6', f1: 2, f2: 0, min: 7 } },
      sns: { p: { mode: 'sum', excl: true } },
      ray_axis: { on: true, p: { surf: 28, ang: 30, field: 1 } },
      comp: { p: { rows: [
        { on: true, kind: 'DS+BT', s1: '27', s2: '28', note: '' },
        { on: true, kind: 'DLT', s1: '14', s2: '', note: '' },
        { on: true, kind: 'DLZ', s1: 'SI', s2: '', note: '' },
      ] } },
      tolerance: { p: { tirMode: 'surf' } },
    },
    expect: [['@NOINF_1 = 0', true], ['^NI_MODE == 2', true], ['(IND S^ra_s)', true], ['SNS S^i Z^zm = 0; WTC ^sns_wt1', true]],
  },
  {
    id: 'e11_comp_r6',
    preset: 'e11',
    project: { name: 'TP85', title: '85 F2' },
    modules: {
      comp: { p: { rows: [
        { on: true, kind: 'DS+BT', s1: '16', s2: '17', note: 'L8' },
        { on: true, kind: 'DLT', s1: '5', s2: '', note: '' },
        { on: true, kind: 'DLZ', s1: 'SI', s2: '', note: '' },
      ] } },
      cra: { p: { ray: 'R6', f1: 2, f2: 0, min: 7 } },
      sns: { p: { excl: true } },
      ray_axis: { on: true },
      tolerance: { p: { grade: 'fine', tirMode: 'surf' } },
    },
    expect: [['^CMP1_S1 == 16', true], ['RAY R6 F^cf Z1 ^CRA_PX(^cf) ^CRA_PY(^cf)', true], ['(IND S^ra_s ABS)', true]],
  },
  {
    id: 'sns_pure_list',
    preset: 'sns_pure',
    project: { name: 'T25AIR' },
    modules: { sns: { p: { mode: 'list', list: '3 7 10 12' } } },
    expect: [['@UNIFORM_EX', false], ['SNS S^i Z^zm = 0; WTC ^sns_wt1', true], ['^SNS_LIST(4) == 12', true]],
  },
  {
    id: 'restore',
    preset: 'restore',
    project: { name: 'CN120215088_Ex02' },
    modules: {
      rdy_bounds: { p: { rows: [
        { on: true, s: 1, r: 63.4831, asph: false },
        { on: true, s: 7, r: -41.2993, asph: false },
        { on: true, s: 16, r: 71.9386, asph: true },
        { on: true, s: 17, r: -40.3287, asph: true },
      ] } },
    },
    expect: [['RDY S7 < -39.2343', true], ['RDY S7 > -43.3643', true], ['RDY S17 < -30', true], ['EFT TA', true], ['@SENS_EX', false]],
  },
  {
    id: 'desens_two_zooms',
    preset: 'e11',
    project: { name: 'TZOOM' },
    modules: { desens_common: { p: { zooms: '1 2' } } },
    expect: [['^ZM_N == 2', true], ['^ZM_LIST(2) == 2', true]],
  },
  {
    id: 'tolt3_comp_dlt',
    preset: 'e11',
    project: { name: 'T25T3', title: '25 F1.8' },
    modules: {
      tolt3: { on: true },
      comp: { p: { rows: [
        { on: true, kind: 'DS+BT', s1: '20', s2: '21', note: '' },
        { on: true, kind: 'DLT', s1: '11', s2: '', note: '对焦间隔' },
      ] } },
    },
    expect: [
      ['@TOLT3 == @TOL_T3(0)', true], ['IN TOL_T3_SETUP', true], ['^TF_FOCS == 11', true],
      ['^TF_TTIR == 0', true], ['^TF_TRL == 0', true], ['^TF_TDS == 0.03', true], ['^TF_TGL == 0.03', true], ['^TF_TAIR == 0.04', true], ['^TF_S2 == 0', true],
      ['^TF_W(3) == 0', true], ['偏心 / 倾斜 / 厚度', true],
      ['@UNIFORM_EX("TAS", ^UNI_S1, ^UNI_S2)', true],
    ],
  },
  {
    id: 'tol_manual_cmp',
    preset: 'e11',
    project: { name: 'T25CMP', title: '25 F1.8' },
    modules: {
      tolt3: { on: true },
      tolgl: { on: true },
      comp: { p: { rows: [{ on: true, kind: 'DLT', s1: '13', s2: '', note: '对焦间隔' }] } },
      tolerance: { p: { cmp: 'CMP DSZ S3..4\ndlt s13   ! 和表里重复，只留一条\ncmp dsx s6..7\nDSY S6..7\nCMP BTX S6..7\nCMP BTY S6..7\n! 注释行\nCMP DLT S17 0.5' } },
    },
    expect: [
      // 表里的 DLT S13 在前，手写的 DSZ S3..4（整组移动）第二，DLT S17 是第三个（松居 / 材料项只用前两个）
      ['^TF_FOCS == 13', true], ['^TF_FOCB == 0', true], ['^TF_FOC2 == 3', true], ['^TF_FO2B == 4', true],
      ['^TF_NEC == 1', true], ['^TF_EA(1) == 6', true], ['^TF_EB(1) == 7', true], ['^TF_ED(1) == 1', true], ['^TF_ET(1) == 1', true],
      ['^TG_FOCS == 13', true], ['^TG_FOCB == 0', true], ['^TG_FOC2 == 3', true], ['^TG_FO2B == 4', true],
      ['^CMP1_S1 == 6', true], ['^CMP1_S2 == 7', true],
    ],
    expectFiles: { 'set_tol.seq': [
      ['CMP DLT S13   ! 对焦间隔', false], ['CMP DLT S13 ! 对焦间隔', true], ['CMP DSZ S3..4', true], ['CMP DSX S6..7', true], ['CMP DSY S6..7', true],
      ['CMP BTX S6..7', true], ['CMP BTY S6..7', true], ['CMP DLT S17 0.5', true], ['注释行', false],
    ] },
  },
  {
    // 公差宏：DEF TOL 之前 GCT NO（有拾取的面不生成耦合条目）、结束前 GCT YES；IRR 之后不再用 CYD / CYN 把不规则度改回 0.0001
    id: 'tol_gct_irr',
    preset: 'e11',
    project: { name: 'T25GCT' },
    modules: {},
    expectFiles: { 'set_tol.seq': [
      ['GCT NO', true], ['DEF TOL S^s1..^s2', true], ['GCT YES', true], ['IRR S^s1..^s2  ^t_irr', true], ['^t_irr    == 0.5 ', true],
      ['CYD S^s1', false], ['CYN S^s1', false], ['DLR S^s1..^s2  0.0001', true],
    ] },
  },
  {
    // 不规则度填 0 = 不计入（CODE V 不接受 0，写成极小值）
    id: 'tol_irr_off',
    preset: 'e11',
    project: { name: 'T25IRR0' },
    modules: { tolerance: { p: { irr: 0 } } },
    expectFiles: { 'set_tol.seq': [['^t_irr    == 0.0001', true], ['IRR S^s1..^s2  ^t_irr', true], ['GCT NO', true]] },
  },
  {
    id: 'tol_manual_cmp_dlz_image',
    preset: 'e11',
    project: { name: 'T25CMPB' },
    modules: {
      tolt3: { on: true, p: { skipComp: false } },
      tolerance: { p: { cmp: 'CMP DSZ S12..21\nCMP DLZ SI\nCMP DSX S6..7' } },
    },
    expect: [
      ['^TF_FOCS == 12', true], ['^TF_FOCB == 21', true], ['^TF_FOC2 == -1', true], ['^TF_FO2B == 0', true], ['^TF_NEC == 0', true],
    ],
    expectFiles: { 'set_tol.seq': [['CMP DSZ S12..21', true], ['CMP DLZ S^si', true]] },
  },
  {
    // CODE V 的 DLZ Sa..b = 每个面各自移动：展开成两个单面补偿器
    id: 'tol_manual_cmp_dlz_each',
    preset: 'e11',
    project: { name: 'T25CMPD' },
    modules: { tolt3: { on: true }, tolgl: { on: true }, tolerance: { p: { cmp: 'CMP DLZ S3..4' } } },
    expect: [
      ['^TF_FOCS == 3', true], ['^TF_FOCB == 3', true], ['^TF_FOC2 == 4', true], ['^TF_FO2B == 4', true],
      ['^TG_FOCS == 3', true], ['^TG_FOCB == 3', true], ['^TG_FOC2 == 4', true], ['^TG_FO2B == 4', true],
    ],
    expectFiles: { 'set_tol.seq': [['CMP DLZ S3..4', true]] },
  },
  {
    id: 'tol_manual_cmp_bad',
    preset: 'e11',
    project: { name: 'T25CMPC' },
    modules: { tolerance: { p: { cmp: 'CMP DSZ 3..4' } } },
    expectErrors: true,
  },
  {
    id: 'tolt3_field_weights',
    preset: 'e11',
    project: { name: 'T25FW' },
    modules: { tolt3: { on: true, p: { fw: 'list', fwList: '1 1 1 1 1 1 1.5 2 3 3' } } },
    expect: [['^T3_FWM == 2', true], ['^T3_FWL(7) == 1.5', true], ['^T3_FWL(10) == 3', true], ['^T3_FWL(^t3_i) == 0', true]],
  },
  {
    id: 'tolt3_field_weights_equal',
    preset: 'e11',
    project: { name: 'T25FWB' },
    modules: { tolt3: { on: true, p: { fw: 'equal' } } },
    expect: [['^T3_FWM == 1', true], ['^T3_FWL(1)', false], ['@T3RUN', false], ['^T3_CHR', false], ['^T3_SPL', false], ['^T3_PUP == 1', true], ['椭圆光瞳', true], ['^T3_STA', false]],
  },
  {
    // 拆成多条约束 + 倍率色差（L2 模式下）：驱动约束在前，其余约束运行时生成
    id: 'tolt3_split_chr',
    preset: 'e11',
    project: { name: 'T25T3S' },
    modules: { tolt3: { on: true, p: { fw: 'wtf', split: 'elem', chr: true } } },
    expect: [
      ['^T3_SPL == 1', true], ['^T3_CHR == 1', true], ['@T3RUN == @TOL_T3(0)', true], ['DSP @T3RUN', true], ['$t3_c', true],
      ['^T3_R(600)', true], ['LCL STR ^t3_n ^t3_c', false], ['含倍率色差', true], ['按元件拆成多条', true],
    ],
  },
  {
    id: 'tolt3_split_comp',
    preset: 'e11',
    project: { name: 'T25T3P' },
    modules: { tolt3: { on: true, p: { fw: 'wtf', split: 'comp' } } },
    expect: [['^T3_SPL == 3', true], ['^T3_CHR == 0', true], ['FOR ^t3_i 1 ^T3_NR', true]],
  },
  {
    // 中视场强化（v2.0.0 默认）：钟形权重 + L4 Soft-Max + 离轴倍率 1.35，并在 ELS 中清零
    id: 'tolt3_mid_default',
    preset: 'e11',
    project: { name: 'T25MID' },
    modules: { tolt3: { on: true } },
    expect: [
      ['^T3_FWM == 3', true], ['^T3_AGG == 1', true], ['^T3_OFX == 1.35', true],
      ['   ^T3_AGG == 0', true], ['   ^T3_OFX == 0', true], ['，中视场强化', true],
      ['^t3_mw', false],
    ],
  },
  {
    // 中视场强化 + 元件补偿器投影 + 中视场子午权重抬升（动态按相对视场 0.42..0.92 选择，不写死 F5..F9）
    id: 'tolt3_mid_proj_wty',
    preset: 'e11',
    project: { name: 'T25MIDW' },
    modules: {
      tolt3: { on: true, p: { wt: 0.01, fw: 'mid', proj: true, midWty: true } },
      tolerance: { p: { cmp: 'CMP DLT S13\nCMP DSX S6..7\nCMP DSY S6..7\nCMP BTX S6..7\nCMP BTY S6..7' } },
    },
    expect: [
      ['^t3_wt == 0.01', true], ['^T3_FWM == 3', true], ['^T3_AGG == 1', true], ['^T3_OFX == 1.35', true],
      ['^T3_PRJ == 1', true], ['^t3_mw == 1.3', true],
      ['WTY F^t3_i Z^t3_z ((WTF F^t3_i Z^t3_z) * ^t3_mw)', true],
      ['^T3_NF', true], ['^T3_HIM(25)', true], ['，中视场 WTY×1.3', true],
      ['F10', false],
    ],
  },
  {
    // 中视场强化（L4）与拆分互斥：自动退回一条约束
    id: 'tolt3_mid_split_guard',
    preset: 'e11',
    project: { name: 'T25MIDS' },
    modules: { tolt3: { on: true, p: { fw: 'mid', split: 'elem' } } },
    expect: [['@T3RUN', false], ['^T3_SPL', false], ['@TOLT3 == @TOL_T3(0)', true], ['^T3_AGG == 1', true]],
  },
  {
    // 标准差方式不能拆：按一条约束生成
    id: 'tolt3_split_std',
    preset: 'e11',
    project: { name: 'T25T3Q' },
    modules: { tolt3: { on: true, p: { split: 'entry', mode: 'std' } } },
    expect: [['@T3RUN', false], ['^T3_SPL', false], ['@TOLT3 == @TOL_T3(0)', true]],
  },
  {
    // 圆光瞳（2026-12-15 之前的默认）：宏里不出现 ^T3_PUP，和旧宏相同
    id: 'tolt3_pupil_round',
    preset: 'e11',
    project: { name: 'T25T3Q' },
    modules: { tolt3: { on: true, p: { pupil: 'round' } } },
    expect: [['^T3_PUP', false], ['，圆光瞳', true], ['^T3_STA', false]],
  },
  {
    // 先强后弱：AUT … GO 包在一个两段的循环里；第 2 段之前重新给输入量、重跑 SETUP。默认（不开）时宏里没有这些
    id: 'tolt3_two_stage',
    preset: 'e11',
    project: { name: 'T25T3W' },
    modules: { tolt3: { on: true, p: { two: true, twoFac: 3, twoCyc: 25 } } },
    expect: [
      ['^t3_pf == 3', true], ['^t3_pc == 25', true], ['FOR ^t3_stg ^t3_s1 2', true], ['      IN TOL_T3_SETUP', true],
      ['      ^T3_PUP == 1', true], ['      ^TF_FOCS == ', true], ['END FOR   ! 先强后弱', true], ['先强后弱分两段', true],
    ],
  },
  {
    // 倍数填 1 = 没有意义：按一段生成并给警告
    id: 'tolt3_two_stage_off',
    preset: 'e11',
    project: { name: 'T25T3X' },
    modules: { tolt3: { on: true, p: { two: true, twoFac: 1 } } },
    expect: [['^t3_stg', false], ['^t3_pf', false], ['先强后弱', false]],
  },
  {
    // 不反曲「每个环带一条」：约束在运行时生成（@NIRUN<k> 带着 @NOINFLZ 重算，@NI<k>_<j> 读数组），原来每面一条的 @NOINF_k 不出现
    id: 'noinfl_zone',
    preset: 'e11',
    project: { name: 'T35NIZ' },
    modules: { noinfl: { p: { form: 'zone' } } },
    expect: [
      ['^NI_FLT == 0.02', true], ['^ni_g == @NOINFLZ(^ni_k, ^ni_s, 1)', true], ['FOR ^ni_k 1 ^ni_na', true],
      ['CONCAT("@NIRUN", NUM_TO_STR(^ni_k))', true], ['CONCAT(^ni_n, " > 0")', true], ['WTC ^NI_WT', true],
      ['^NI_ZG(1640)', true], ['$ni_t', true], ['@NOINF_1 ==', false], ['每个环带一条约束', true],
    ],
  },
  {
    // 「每个环带一条」和 tolt3 的「先强后弱」一起用：运行时生成约束的循环在两段的 FOR 里面，硬 / 软、参考方向只在 AUT 之前定一次
    id: 'noinfl_zone_two_stage',
    preset: 'e11',
    project: { name: 'T35NIW' },
    modules: { noinfl: { p: { form: 'zone', nz: 12, flat: 0.01 } }, tolt3: { on: true, p: { two: true } } },
    expect: [['^NI_NZ == 12', true], ['^NI_FLT == 0.01', true], ['FOR ^t3_stg ^t3_s1 2', true], ['FOR ^ni_k 1 ^ni_na', true], ['@NOINF_1 ==', false]],
  },
  {
    // 默认写法没有变：每面一条，宏里没有新写法的任何量
    id: 'noinfl_min_default',
    preset: 'e11',
    project: { name: 'T35NIM' },
    expect: [['@NOINF_1 == @NOINFL(^AS_SURF(1), 1, 0)', true], ['@NOINFLZ', false], ['^NI_FLT', false], ['^NI_SG', false], ['每个环带一条约束', false]],
  },
  {
    // 椭圆光瞳：只多一个输入量；圆光瞳（默认）时宏里不出现 ^T3_PUP
    id: 'tolt3_pupil_stop',
    preset: 'e11',
    project: { name: 'T25T3U' },
    modules: { tolt3: { on: true, p: { pupil: 'stop' } } },
    expect: [['^T3_PUP == 1', true], ['   ^T3_PUP == 0', true], ['椭圆光瞳', true], ['^T3_CHR', false], ['^T3_STA', false]],
  },
  {
    // 元件补偿器的三阶投影：多一个输入量 ^T3_PRJ（两段循环里也要重新给）；默认（不开）时宏里不出现
    id: 'tolt3_proj',
    preset: 'e11',
    project: { name: 'T25T3P' },
    modules: {
      tolt3: { on: true, p: { proj: true, skipComp: false, two: true } },
      tolerance: { p: { cmp: 'CMP DLT S13\nCMP DSX S6..7\nCMP DSY S6..7\nCMP BTX S6..7\nCMP BTY S6..7\nCMP BTY S16..17' } },
    },
    expect: [
      ['^T3_PRJ == 1', true], ['      ^T3_PRJ == 1', true], ['   ^T3_PRJ == 0', true], ['^TF_NEC == 2', true],
      ['^TF_EA(1) == 6', true], ['^TF_ED(1) == 1', true], ['^TF_ET(1) == 1', true], ['^TF_EA(2) == 16', true], ['^TF_ED(2) == 0', true], ['^TF_ET(2) == 1', true],
      ['减掉元件补偿器能补的部分', true], ['^TF_TFR', false], ['^TF_W6', false],
    ],
  },
  {
    // 曲率类：光圈数取自公差宏的 DLF；轴向补偿器即使不算厚度也要读
    id: 'tolt3_curvature',
    preset: 'e11',
    project: { name: 'T25T3C' },
    modules: {
      tolt3: { on: true, p: { crv: true, wCRV: 2, thk: false } },
      tolerance: { p: { fringe: 4, cmp: 'CMP DLT S13' } },
    },
    expect: [
      ['^TF_TFR == 4', true], ['^TF_W6 == 2', true], ['   ^TF_TFR == 0', true], ['^TF_FOCS == 13', true],
      ['偏心 / 倾斜 / 曲率', true], ['^T3_PRJ', false], ['^TF_W(5) == 0', true],
    ],
  },
  {
    // 两个新选项默认都关：宏里没有它们的输入量
    id: 'tolt3_proj_crv_off',
    preset: 'e11',
    project: { name: 'T25T3D' },
    modules: { tolt3: { on: true }, tolerance: { p: { cmp: 'CMP DLT S13\nCMP DSX S6..7\nCMP DSY S6..7' } } },
    expect: [['^T3_PRJ', false], ['^TF_TFR', false], ['^TF_W6', false], ['^TF_NEC == 1', true]],
  },
  {
    // 切向横向像差：自动带上椭圆光瞳
    id: 'tolt3_stat_tan',
    preset: 'e11',
    project: { name: 'T25T3V' },
    modules: { tolt3: { on: true, p: { stat: 'tan' } } },
    expect: [['^T3_STA == 1', true], ['^T3_PUP == 1', true], ['   ^T3_STA == 0', true], ['切向横向像差', true]],
  },
  {
    id: 'tor_mtf',
    preset: 'e11',
    project: { name: 'T25TOR' },
    modules: { tor: { p: { doTor: true, metric: 'mtf', fre: 30, azi: 'both' } } },
    expect: [['^do_tor == 1', true], ['^tor_fre == 30', true], ['FRE ^tor_fre', true], ['AZI RAD', true], ['AZI TAN', true], ['PDD UNI', true]],
  },
  {
    // 默认方向 = 切向（设了元件补偿器以后用切向 MTF 50 lp/mm 看）
    id: 'tor_mtf_default_tan',
    preset: 'e11',
    project: { name: 'T25TORC' },
    modules: { tor: { p: { doTor: true, metric: 'mtf' } } },
    expect: [['^tor_fre == 50', true], ['AZI TAN', true], ['AZI RAD', false]],
  },
  {
    id: 'tor_rms_default',
    preset: 'e11',
    project: { name: 'T25TORB' },
    expect: [['^do_tor == 0', true], ['FRE ^tor_fre', false], ['^tor_fre', false], ['PDD UNI', true]],
  },
  {
    // 多于两个轴向补偿器：范围展开出来的逐面补偿器排在后面，像面和整组移动优先
    id: 'tol_cmp_many_axial',
    preset: 'e11',
    project: { name: 'T25CMPE' },
    modules: { tolt3: { on: true }, tolerance: { p: { cmp: 'CMP DLZ S3..4\nCMP DLZ SI\nCMP DSZ SI\nCMP DLT S9..10\nCMP DSZ S^a..^b' } } },
    expect: [['^TF_FOCS == 0', true], ['^TF_FOC2 == 3', true], ['^TF_FO2B == 3', true]],
    expectFiles: { 'set_tol.seq': [['CMP DLZ S3..4', true], ['CMP DLZ S^si', true], ['CMP DSZ S^a..^b', true], ['CMP DLT S9..10', true]] },
  },
  {
    id: 'tol_cmp_surface_zero_bad',
    preset: 'e11',
    project: { name: 'T25CMPF' },
    modules: { tolerance: { p: { cmp: 'CMP DLT S0' } } },
    expectErrors: true,
  },
  {
    id: 'tolt3_surf_image',
    preset: 'sns_pure',
    project: { name: 'T25T3B' },
    modules: {
      tolt3: { on: true, p: { thk: false, mode: 'std', wt: 0.008, wedge: true, roll: true } },
      tolerance: { p: { tirMode: 'surf' } },
      comp: { p: { rows: [{ on: true, kind: 'DLZ', s1: 'SI', s2: '', note: '' }] } },
    },
    expect: [
      ['^TF_FOCS == 0', true], ['^TF_TTIR == -60 * 4.84813681E-6', true], ['^TF_TRL == 0.005', true], ['^TF_TGL == 0', true],
      ['^TF_MODE == 2', true], ['^t3_wt == 0.008', true], ['^TF_W(5) == 0', true],
    ],
  },
  {
    id: 'tolt3_wedge_global',
    preset: 'e11',
    project: { name: 'T25T3C' },
    modules: { tolt3: { on: true, p: { wedge: true } }, aut_control: { p: { del: '0.385' } } },
    expect: [['DEL 0.385', true], ['^TF_TTIR == 60 * 4.84813681E-6 * 20', true], ['^TF_TRL == 0', true], ['^TF_W(3) == 1', true], ['偏心 / 倾斜 / 楔角 / 厚度', true]],
  },
  {
    id: 'tolt3_off_by_default',
    preset: 'e11',
    project: { name: 'T35F14B' },
    expect: [['@TOL_T3', false], ['IN TOLT3DEF', false], ['DEL 0', false]],
  },
  {
    id: 'sphchr_wave_axis',
    preset: 'e11',
    project: { name: 'T25SC' },
    modules: { sphchr: { on: true } },
    expect: [
      ['IN SPHCHRDEF', true], ['IN SPHCHR_REPORT', true], ['^sc_wt == 0.1', true], ['^sc_wte == ^sc_wt / SQRTF(^SC_NF)', true],
      ['@SPHRUN == @SPHCHRA(^SC_ZM)', true], ['DSP @SPHRUN', true], ['^sc_k == @SPHCHRA(^SC_ZM)', true],
      ['FOR ^sc_w 1 ^SC_NW', true], ['$sc_c', true], ['WTC ^sc_wte', true], ['" == ^SC_D("', true], ['"@SPH"', true],
      ['^SC_NZ == 1', true], ['^SC_RHO(1) == 1', true], ['^SC_NF == 1', true], ['^SC_FLD(1) == 1', true], ['^SC_WMODE == 0', true],
      ['^SC_NORM == 1', true], ['^SC_D(12,144)', true], ['^sc_dn(2) == "S"', true],
    ],
  },
  {
    id: 'sphchr_wave_all',
    preset: 'e11',
    project: { name: 'T25SCA' },
    modules: { sphchr: { on: true, p: { fields: 'all', norm: false } } },
    expect: [
      ['^SC_NF == 0', true], ['^SC_NF == ^FMAX', true], ['^SC_FLD(^sc_i) == ^sc_i', true], ['IF ^SC_NF = 0', true], ['is not in this lens', true],
      ['FOR ^sc_i 1 ^SC_NF', true], ['^SC_NORM == 0', true], ['^SC_FLD(2) ==', false],
    ],
  },
  {
    id: 'sphchr_rms_fields',
    preset: 'e11',
    project: { name: 'T25SCB' },
    modules: { sphchr: { on: true, p: { form: 'rms', wt: 0.2, fields: '1 5 max', zones: '0.85 1', zw: '0.5 1', wmode: 'wtw', ts: 't' } } },
    expect: [
      ['"@SPHC_F"', true], ['" == @SPHCHR(^SC_FLD("', true], ['^SC_FLD(2) == 5', true], ['^SC_FLD(3) == ^FMAX', true],
      ['^SC_NZ == 2', true], ['^SC_RHO(1) == 0.85', true], ['^SC_ZW(1) == 0.5', true], ['^SC_WMODE == 1', true], ['^SC_TS == 1', true],
      ['^sc_wt == 0.2', true], ['@SPHRUN', false], ['WTC ^sc_wte', true],
    ],
  },
  {
    id: 'sphchr_max',
    preset: 'sns_pure',
    project: { name: 'T25SCC' },
    modules: { sphchr: { on: true, p: { form: 'max', max: 0.008, report: false } } },
    expect: [['" < ^SC_MAX"', true], ['^SC_MAX == 0.008', true], ['IF ^SC_MAX > 0', true], ['WTC ^sc_wt', false], ['^sc_rep == 0', true]],
  },
  {
    id: 'sphchr_max_all',
    preset: 'e11',
    project: { name: 'T25SCD' },
    modules: { sphchr: { on: true, p: { form: 'max', fields: 'all' } } },
    expect: [['^SC_NF == ^FMAX', true], ['" < ^SC_MAX"', true], ['^sc_wte ==', false]],
  },
  {
    id: 'sphchr_off_by_default',
    preset: 'e11',
    project: { name: 'T35F14C' },
    expect: [['@SPHCHR', false], ['IN SPHCHRDEF', false], ['$sc_c', false]],
  },
  {
    id: 'tolgl_comp_dlt',
    preset: 'e11',
    project: { name: 'T58GL', title: '58 F1.2' },
    modules: {
      tolgl: { on: true },
      tolerance: { p: { index: 0.0003, abbe: 0.003 } },
      comp: { p: { rows: [
        { on: true, kind: 'DS+BT', s1: '15', s2: '16', note: '' },
        { on: true, kind: 'DLT', s1: '4', s2: '', note: '调焦' },
      ] } },
    },
    expect: [
      ['@TOLGL == @TOL_GL(0)', true], ['WTC ^gl_wt', true], ['IN TOLGLDEF', true], ['IN TOL_GL_SETUP', true], ['IN TOL_GL_REPORT', true],
      ['^TG_FOCS == 4', true], ['^TG_FOC2 == 0', true], ['^TG_TN == 0.0003', true], ['^TG_TV == 0.003', true], ['^TG_W(1) == 1', true], ['^TG_W(2) == 1', true],
      ['^TG_NF == 0', true], ['^TG_FLD(1)', false], ['^TG_NR == 0', true], ['^TG_NA == 0', true], ['^gl_wt == 0.03', true],
    ],
  },
  {
    id: 'tolgl_two_axial_comps',
    preset: 'e11',
    project: { name: 'T25GL', title: '25 F1.8' },
    modules: {
      tolgl: { on: true, p: { rays: 'fine', fields: '1 4 7 max' } },
      tolerance: { p: { index: 0.0003, abbe: 0.005 } },
      comp: { p: { rows: [
        { on: true, kind: 'DLT', s1: '13', s2: '', note: '调焦' },
        { on: true, kind: 'DS+BT', s1: '6', s2: '7', note: '' },
        { on: true, kind: 'DLT', s1: '17', s2: '', note: '后组间隔' },
      ] } },
    },
    expect: [
      ['^TG_FOCS == 13', true], ['^TG_FOC2 == 17', true], ['^TG_TV == 0.005', true], ['^TG_NF == 4', true],
      ['^TG_FLD(3) == 7', true], ['^TG_FLD(4) == ^FMAX', true], ['^TG_NR == 5', true], ['^TG_NA == 4', true],
    ],
  },
  {
    id: 'tolgl_vd_only_image',
    preset: 'sns_pure',
    project: { name: 'T58GLB' },
    modules: { tolgl: { on: true, p: { nd: false, wt: 0.008, wV: 2, focus: 'image', fields: '1 max', report: false } } },
    expect: [
      ['^TG_TN == 0', true], ['^TG_W(1) == 0', true], ['^TG_W(2) == 2', true], ['^TG_FOCS == 0', true], ['^gl_wt == 0.008', true],
      ['^TG_FOC2 == 0', true], ['^TG_NF == 2', true], ['^TG_FLD(2) == ^FMAX', true], ['^gl_rep == 0', true], ['^TG_TV == 0.005', true],
    ],
  },
  {
    id: 'toldt_comp_table_and_cmp',
    preset: 'e11',
    project: { name: 'T25DT', title: '25 F1.8' },
    modules: {
      toldt: { on: true },
      tolerance: { p: { dec: 0.03, tilt: 3, cmp: 'CMP DSX S16..17\nCMP DSY S16..17\nCMP DLT S17' } },
      comp: { p: { rows: [
        { on: true, kind: 'DLT', s1: '13', s2: '', note: '调焦' },
        { on: true, kind: 'DS+BT', s1: '6', s2: '7', note: '' },
      ] } },
    },
    expect: [
      ['@TOLDT == @TOL_DT(0)', true], ['WTC ^dt_wt', true], ['IN TOLDTDEF', true], ['IN TOL_DT_SETUP', true], ['IN TOL_DT_REPORT', true],
      ['^TD_TDS == 0.03', true], ['^TD_TBT == 3 * 2.90888209E-4', true], ['^TD_TTIR == 0', true], ['^TD_W(1) == 1', true], ['^TD_W(3) == 0', true],
      ['^TD_NEC == 2', true], ['^TD_EA(1) == 6', true], ['^TD_EB(1) == 7', true], ['^TD_ED(1) == 1', true], ['^TD_ET(1) == 1', true],
      ['^TD_EA(2) == 16', true], ['^TD_ED(2) == 1', true], ['^TD_ET(2) == 0', true], ['^TD_NF == 0', true], ['^TD_FLD(1)', false],
      ['^TD_WL == 0', true], ['^TD_CMPM == 0', true], ['^TD_FWM == 0', true], ['^dt_wt == 0.004', true], ['FOCS', false],
    ],
  },
  {
    id: 'toldt_options',
    preset: 'sns_pure',
    project: { name: 'T58DT' },
    modules: {
      toldt: { on: true, p: { wt: 0.006, tilt: false, wedge: true, wW: 0.5, wl: 4, cmpm: 'lsq', fields: '1 3 5 7 9 max', fw: 'list', fwList: '1 1 1 1 2 3', report: false } },
      tolerance: { p: { cmp: 'CMP BTX S5..6\nCMP BTY S5..6' } },
    },
    expect: [
      ['^TD_TBT == 0', true], ['^TD_W(2) == 0', true], ['^TD_W(3) == 0.5', true], ['^TD_WL == 4', true], ['^TD_CMPM == 1', true],
      ['^TD_NF == 6', true], ['^TD_FLD(6) == ^FMAX', true], ['^TD_FWM == 2', true], ['^TD_FWL(6) == 3', true], ['^dt_rep == 0', true],
      ['^TD_NEC == 1', true], ['^TD_ED(1) == 0', true], ['^TD_ET(1) == 1', true], ['^dt_wt == 0.006', true],
    ],
  },
  {
    id: 'toldt_no_comp',
    preset: 'e11',
    project: { name: 'T35DT' },
    modules: { toldt: { on: true, p: { useComp: false, fw: 'equal' } }, tolerance: { p: { cmp: 'CMP DSX S6..7\nCMP DSY S6..7' } } },
    expect: [['^TD_NEC == 0', true], ['^TD_EA(1)', false], ['^TD_FWM == 1', true]],
  },
  {
    id: 'toldt_off_by_default',
    preset: 'e11',
    project: { name: 'T35F14E' },
    expect: [['@TOL_DT', false], ['IN TOLDTDEF', false]],
  },
  {
    id: 'tolgl_off_by_default',
    preset: 'e11',
    project: { name: 'T35F14D' },
    expect: [['@TOL_GL', false], ['IN TOLGLDEF', false]],
  },
  {
    id: 'rel_s2_cg',
    preset: 'e11',
    project: { name: 'T18CG', title: '18 F2.8 with CG' },
    modules: {
      desens_common: { p: { s1: 1, s2: -3 } },
      tolerance: { p: { s1: 1, s2: -3 } },
    },
    expect: [
      ['^UNI_S2 == (NUM S) - 3', true],
      ['^UNI_S2 == -3', false],
    ],
    expectFiles: {
      'set_tol.seq': [
        ['^s2  == (NUM S) - 3', true],
        ['SI-3', true],
      ],
    },
  },
  {
    id: 'latcolor_off_by_default',
    preset: 'e11',
    project: { name: 'T35LC0' },
    expect: [['^do_latc', false], ['LATCOLOR_ALL', false]],
  },
  {
    id: 'latcolor_cmp_all',
    preset: 'e11',
    project: { name: 'T35LCA', title: '35 F1.4' },
    modules: {
      latcolor: {
        on: true,
        p: { mode: 'CMP_ALL', zoom: 0, samples: 21, output: 'BOTH', airy: 'field', pixel: 2.4, tgr: 512, nrd: 256 },
      },
    },
    expect: [['^do_latc', false]],
    expectFiles: {
      'latcolor_run.seq': [
        ['^lc_zoom  == 0', true],
        ['^lc_nsamp == 21', true],
        ['^LC_AIRY  == 2', true],
        ['^LC_PIX   == 2.4', true],
        ['^LC_PLOT  == 1', true],
        ['IN LATCOLOR_ALL ^lc_zoom ^lc_nsamp "BOTH" ^lc_scale "CMP_ALL" ^lc_frac ^lc_tgr ^lc_nrd ^lc_gri', true],
      ],
    },
  },
  {
    id: 'latcolor_post_cv115',
    preset: 'e11',
    project: { name: 'T35LCB' },
    modules: {
      lens: { p: { cv: '11.5' } },
      latcolor: {
        on: true,
        p: { mode: 'CRA', zoom: 1, samples: 51, output: 'YES', scale: 5, airy: 'axial', pixel: 3.76, plot: false, runPost: true, doPost: true },
      },
    },
    expect: [['^do_latc == 1', true], ['IF ^do_latc = 1', true], ['IN latcolor_run', true]],
    expectFiles: {
      'latcolor_run.seq': [
        ['^lc_zoom  == 1', true],
        ['^LC_AIRY  == 1', true],
        ['^LC_PIX   == 3.76', true],
        ['^LC_PLOT  == 0', true],
        ['"YES" ^lc_scale "CRA"', true],
      ],
    },
  },
  {
    id: 'latcolor_bad_psf',
    preset: 'e11',
    project: { name: 'T35LCC' },
    modules: { latcolor: { on: true, p: { mode: 'PSF_CRA', tgr: 300, nrd: 128, gri: 1 } } },
    expectErrors: true,
  },
  {
    id: 'latcopt_off_by_default',
    preset: 'e11',
    project: { name: 'T35LA0' },
    expect: [['@LATC', false], ['IN LATCDEF', false]],
  },
  {
    id: 'latcopt_wave_centroid',
    preset: 'e11',
    project: { name: 'T35LA1' },
    modules: { latcopt: { on: true } },
    expect: [
      ['IN LATCDEF', true],
      ['@LATRUN == @LATCA(^LA_ZM)', true],
      ['DSP @LATRUN', true],
      ['^LA_MODE == 2', true],
      ['^LA_NR == 3', true],
      ['^LA_NF == 0', true],
      ['IN LATC_REPORT', true],
    ],
  },
  {
    id: 'latcopt_mid_max',
    preset: 'sns_pure',
    project: { name: 'T35LA2' },
    modules: { latcopt: { on: true, p: { mode: 'mid', form: 'max', max: 0.002, fields: '3 max', wmode: 'wtw', report: false } } },
    expect: [
      ['^LA_MODE == 1', true],
      ['^LA_MAX == 0.002', true],
      ['^LA_WMODE == 1', true],
      ['^LA_FLD(1) == 3', true],
      ['^LA_FLD(2) == ^FMAX', true],
      ['< ^LA_MAX', true],
      ['^la_rep == 0', true],
    ],
  },
  {
    id: 'macro_name_fixed_and_legacy',
    preset: 'e11',
    project: { name: 'T35FIX', version: 3 },
    expect: [['T35FIX_opt.seq', true], ['版本 v3', true]],
  },
  {
    id: 'macro_name_legacy_ver',
    preset: 'e11',
    project: { name: 'T35VER', version: 3, macroPattern: '{name}_opt_v{ver}' },
    expect: [['T35VER_opt_v3.seq', true], ['版本 v3', true]],
  },
  {
    // 耦合厚度补偿器（18E7 内对焦形式）：CMP DLT S18 C -0.875 + CMP DLT S21 0.875 等效为 DSZ S19..21
    id: 'tol_coupled_dlt_18e7',
    preset: 'e11',
    project: { name: 'T18CPL', title: '18 F2.8' },
    modules: {
      tolt3: { on: true },
      tolgl: { on: true },
      tolerance: {
        p: {
          cmp: 'CMP DLT S18 C -0.875\nCMP DLT S21 0.875\nCMP DLT S2 0.6\nCMP DLT S10 0.6\nCMP DSX S14..16 0.35\nCMP DSY S14..16 0.35\nCMP BTX S1..9 0.035\nCMP BTY S1..9 0.035',
        },
      },
    },
    expect: [
      ['^TF_FOCS == 19', true], ['^TF_FOCB == 21', true], ['^TF_FOC2 == 2', true], ['^TF_FO2B == 0', true],
      ['^TG_FOCS == 19', true], ['^TG_FOCB == 21', true], ['^TG_FOC2 == 2', true], ['^TG_FO2B == 0', true],
      ['^TF_NEC == 2', true], ['^TF_EA(1) == 14', true], ['^TF_EB(1) == 16', true], ['^TF_EA(2) == 1', true], ['^TF_EB(2) == 9', true],
      ['由耦合 DLT S18 / S21 等效', true],
    ],
    expectFiles: {
      'set_tol.seq': [
        ['CMP DLT S18 C -0.875', true],
        ['CMP DLT S21 0.875', true],
        ['CMP DLT S2 0.6', true],
        ['CMP DLT S10 0.6', true],
      ],
    },
  },
  {
    // 相邻面耦合厚度补偿器：DLT S18 C -0.5 + DLT S19 0.5 → 单面移动 DSZ S19..19
    id: 'tol_coupled_dlt_adjacent',
    preset: 'e11',
    project: { name: 'T18ADJ' },
    modules: {
      tolt3: { on: true },
      tolerance: { p: { cmp: 'CMP DLT S18 C -0.5\nCMP DLT S19 0.5' } },
    },
    expect: [
      ['^TF_FOCS == 19', true], ['^TF_FOCB == 19', true], ['^TF_FOC2 == 0', true], ['^TF_FO2B == 0', true],
      ['由耦合 DLT S18 / S19 等效', true],
    ],
    expectFiles: { 'set_tol.seq': [['CMP DLT S18 C -0.5', true], ['CMP DLT S19 0.5', true]] },
  },
  {
    // 非常规耦合 DLT（同号、不等幅、三行耦合）：降敏项跳过并警告，set_tol.seq 原样保留
    id: 'tol_coupled_dlt_fallback',
    preset: 'e11',
    project: { name: 'T18FBK' },
    modules: {
      tolt3: { on: true },
      tolerance: {
        p: {
          cmp: 'CMP DLT S18 C 0.5\nCMP DLT S21 0.5\nCMP DLT S2 C -0.5\nCMP DLT S3 0.6\nCMP DLT S5 C -0.5\nCMP DLT S6 C 0.2\nCMP DLT S7 0.3\nCMP DLT S10 0.4',
        },
      },
    },
    expect: [['^TF_FOCS == 10', true], ['^TF_FOCB == 0', true], ['^TF_FOC2 == 0', true]],
    expectFiles: {
      'set_tol.seq': [
        ['CMP DLT S18 C 0.5', true],
        ['CMP DLT S21 0.5', true],
        ['CMP DLT S2 C -0.5', true],
        ['CMP DLT S3 0.6', true],
        ['CMP DLT S5 C -0.5', true],
        ['CMP DLT S6 C 0.2', true],
        ['CMP DLT S7 0.3', true],
        ['CMP DLT S10 0.4', true],
      ],
    },
    expectWarns: [
      ['两行同号', true],
      ['两行幅值不等', true],
      ['超出两行同幅反号 DLT 范围', true],
    ],
  },
  {
    // 表里独立 DLT S18 与手写耦合组 DLT S18 C -0.5 / DLT S21 0.5 同时存在：去重不断链
    id: 'tol_coupled_dedup_safe',
    preset: 'e11',
    project: { name: 'T18DDP' },
    modules: {
      tolt3: { on: true },
      comp: { p: { rows: [{ on: true, kind: 'DLT', s1: '18', s2: '', note: '' }] } },
      tolerance: { p: { cmp: 'CMP DLT S18 C -0.5\nCMP DLT S21 0.5' } },
    },
    expect: [['^TF_FOCS == 18', true], ['^TF_FOCB == 0', true], ['^TF_FOC2 == 19', true], ['^TF_FO2B == 21', true]],
    expectFiles: {
      'set_tol.seq': [
        ['CMP DLT S18\r\n', true],
        ['CMP DLT S18 C -0.5', true],
        ['CMP DLT S21 0.5', true],
      ],
    },
  },
  {
    // 广角全视场均衡模式：^T3_FWM == 4 + L2（不启 L4 / OFX），midWty 实像高下限降至 0.32
    id: 'tolt3_wide_mode',
    preset: 'e11',
    project: { name: 'T18WID' },
    modules: { tolt3: { on: true, p: { fw: 'wide', midWty: true } } },
    expect: [
      ['^T3_FWM == 4', true],
      ['^T3_HIM(25)', true],
      ['^T3_HIM(^t3_i) >= 0.32', true],
      ['，广角均衡', true],
      ['^T3_AGG', false],
      ['^T3_OFX', false],
    ],
  },
  {
    // 多元件组补偿器在未开 proj 时给中性提醒；开启 proj 时不再触发该提醒
    id: 'tolt3_multi_elem_warn',
    preset: 'e11',
    project: { name: 'T18MEW' },
    modules: {
      tolt3: { on: true, p: { proj: false } },
      tolerance: { p: { cmp: 'CMP BTX S1..9 0.035\nCMP BTY S1..9 0.035' } },
    },
    expectWarns: [['跨多面/多元件的组补偿器（S1..9）', true]],
  },
  {
    id: 'tolt3_multi_elem_proj_ok',
    preset: 'e11',
    project: { name: 'T18MEP' },
    modules: {
      tolt3: { on: true, p: { proj: true, wt: 0.01 } },
      tolerance: { p: { cmp: 'CMP BTX S1..9 0.035\nCMP BTY S1..9 0.035' } },
    },
    expectWarns: [['跨多面/多元件的组补偿器', false]],
  },
  {
    // toldt 与 tolt3 同时开启且均罚偏心/倾斜时提醒重复惩罚；分工清零 wDS/wBT 后不再报警
    id: 'toldt_tolt3_overlap_warn',
    preset: 'e11',
    project: { name: 'T18OVL' },
    modules: {
      tolt3: { on: true },
      toldt: { on: true },
    },
    expectWarns: [['会重复惩罚', true]],
  },
  {
    id: 'toldt_tolt3_split_clean',
    preset: 'e11',
    project: { name: 'T18SPL' },
    modules: {
      tolt3: { on: true, p: { wDS: 0, wBT: 0 } },
      toldt: { on: true },
    },
    expectWarns: [['会重复惩罚', false]],
  },
  {
    id: 'bad_name',
    preset: 'e11',
    project: { name: '中文项目' },
    expectErrors: true,
  },
];
