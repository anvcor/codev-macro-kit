// aut_control — AUT 控制段：循环数、通用厚度边界、玻璃替换表（E11 默认值）
import { fmt } from '../core/seq.js';

export default {
  id: 'aut_control',
  title: 'AUT 控制',
  summary: 'INT / MXC / MNC / ROU / DRA / EFP / MXT MNT MNE MNA / GLA。循环数放在设置区，改一个数就行。',
  category: 'control',
  version: '1.0.0',
  alwaysOn: true,
  params: [
    { key: 'ncyc', label: '最大循环数 MXC', type: 'number', default: 200, step: 1 },
    { key: 'mnc', label: '最小循环数 MNC', type: 'number', default: 35, step: 1 },
    { key: 'rou', label: 'ROU YES（圆整）', type: 'bool', default: true },
    { key: 'dra', label: 'DRA S1..I YES（画图）', type: 'bool', default: true },
    { key: 'efp', label: 'EFP ALL Y', type: 'bool', default: true },
    {
      key: 'eft', label: '误差函数类型 EFT', type: 'select', default: '',
      options: [
        { value: '', label: '不写（CODE V 默认）' },
        { value: 'TA', label: 'EFT TA（横向像差）' },
        { value: 'WFR', label: 'EFT WFR（波前）' },
      ],
    },
    { key: 'mxt', label: 'MXT 最大中心厚', type: 'number', default: 8, step: 0.1 },
    { key: 'mnt', label: 'MNT 最小中心厚', type: 'number', default: 0.7, step: 0.1 },
    { key: 'mne', label: 'MNE 最小边厚', type: 'number', default: 1.5, step: 0.1 },
    { key: 'mna', label: 'MNA 最小空气间隔', type: 'number', default: 0.2, step: 0.05 },
    { key: 'glaRange', label: '玻璃替换面范围', type: 'text', default: 'S0..I' },
    {
      key: 'gla', label: '玻璃替换表 GLA', type: 'text',
      default: 'HFK95N HLAK53B HZLAF68B HZLAF96 EFDS1W',
      help: '空格分隔；留空则不写 GLA 行。',
    },
  ],
  emit(p) {
    const settings = [
      '! 最大 / 最小优化循环数',
      `^ncyc == ${fmt(p.ncyc)}`,
      `^mnc == ${fmt(p.mnc)}`,
    ];
    const control = ['INT NO', 'MXC ^ncyc', 'MNC ^mnc'];
    if (p.rou) control.push('ROU YES');
    if (p.dra) control.push('DRA S1..I YES');
    if (p.eft) control.push(`EFT ${p.eft}`);
    if (p.efp) control.push('EFP ALL Y');
    for (const k of ['mxt', 'mnt', 'mne', 'mna']) {
      if (p[k] !== '' && p[k] != null) control.push(`${k.toUpperCase()} ${fmt(p[k])}`);
    }
    const gla = String(p.gla || '').trim().split(/\s+/).filter(Boolean);
    if (gla.length) control.push(`GLA ${p.glaRange || 'S0..I'} ${gla.join(' ')}`);
    return { decl: ['LCL NUM ^ncyc ^mnc'], settings, control };
  },
};
