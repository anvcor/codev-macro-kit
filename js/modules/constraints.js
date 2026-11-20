// constraints — 基本约束：EFL / 畸变 / 总长 / 厚度 / 口径 / 半径 等，一行一条 CODE V 约束
// 每个分组是一张表：{ on, text, note }。关掉的行写成 "!..." 注释行保留在宏里（你的习惯）。

const COLS = [
  { key: 'on', label: '用', type: 'bool', default: true },
  { key: 'text', label: 'CODE V 约束', type: 'text', default: '', width: 28, mono: true },
  { key: 'note', label: '备注', type: 'text', default: '' },
];

export const GROUPS = [
  {
    key: 'spec', label: '焦距 / 畸变 / 总长',
    default: [
      { on: true, text: 'EFL Z1 < 35', note: '' },
      { on: false, text: 'EFL Z1 > 34', note: '' },
      { on: true, text: 'DIY F^FMAX Z1 < 0.03', note: '最大视场畸变（分数）' },
      { on: true, text: 'DIY F^FMAX Z1 > -0.03', note: '' },
      { on: true, text: 'OAL S1..I Z1 < 120', note: '总长' },
    ],
  },
  {
    key: 'thick', label: '中心厚 / 边厚 / 间隔',
    default: [
      { on: true, text: 'ET SS > 1.4', note: '光阑前后' },
      { on: true, text: 'ET SS-1 > 1.4', note: '' },
      { on: true, text: 'CT SS-1 > 2.5', note: '' },
      { on: true, text: 'CT SS > 2.5', note: '' },
    ],
  },
  {
    key: 'ray', label: '光线角 / 口径',
    default: [
      { on: false, text: 'SD S1 < 26', note: '第一面半口径' },
      { on: false, text: 'AOI R1 SS W^WREF F^FMAX Z1 < 40', note: '主光线在光阑面的入射角' },
    ],
  },
  { key: 'radius', label: '曲率半径', default: [] },
  { key: 'other', label: '其他', default: [] },
];

export function rowLine(r) {
  const t = String(r.text || '').trim();
  if (!t) return null;
  const note = String(r.note || '').trim();
  return (r.on === false ? '!' : '') + t + (note ? '   ! ' + note : '');
}

export default {
  id: 'constraints',
  title: '基本约束',
  summary: '一行一条 CODE V 约束。关掉的行在宏里写成注释，方便以后再打开。F^FMAX / W^WREF 由宏自动读取。',
  category: 'constraints',
  version: '1.0.0',
  alwaysOn: true,
  params: GROUPS.map((g) => ({ key: g.key, label: g.label, type: 'table', columns: COLS, default: g.default })),
  emit(p) {
    const aut = [];
    for (const g of GROUPS) {
      const lines = (p[g.key] || []).map(rowLine).filter(Boolean);
      if (!lines.length) continue;
      if (aut.length) aut.push('');
      aut.push(`! >>> ${g.label}`);
      aut.push(...lines);
    }
    return { aut };
  },
};
