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
    id: 'bad_name',
    preset: 'e11',
    project: { name: '中文项目' },
    expectErrors: true,
  },
];
