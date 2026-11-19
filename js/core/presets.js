// presets.js — 一键预设。每个预设只写和模块默认值（= E11）不同的部分。
import { newConfig } from './generator.js';

export const PRESETS = [
  {
    id: 'e11',
    label: '降敏优化（E11，默认）',
    help: '三阶均匀化 0.0007 + SNS 标准差 0.035 + 非球面不反曲 + SNA 上限 + CRA R1 < 30°，AUT 200/35 循环。',
    modules: {},
  },
  {
    id: 'sns_pure',
    label: '纯 SNS 实验（E12）',
    help: '去掉三阶均匀化，只用 SNS。SNS 写法可切换（标准差 / 官方逐面 / 只压列表）。',
    modules: { uniform: { on: false } },
  },
  {
    id: 'restore',
    label: '专利还原（短宏）',
    help: 'CN120215088_Ex02_opt 的写法：EFL / 畸变 / 半径 ±5% / 非球面 |R| 30~500，不降敏，30 循环，EFT TA。',
    modules: {
      constraints: {
        p: {
          spec: [
            { on: true, text: 'EFL Z1 > 33.8', note: '' },
            { on: true, text: 'EFL Z1 < 35', note: '' },
            { on: true, text: 'DIY F^FMAX Z1 < 0.009', note: '按专利畸变图' },
            { on: true, text: 'DIY F^FMAX Z1 > 0.002', note: '' },
          ],
          thick: [{ on: true, text: 'THI SI-1 > 0.3', note: '像距' }],
          ray: [],
        },
      },
      cra: { on: false },
      rdy_bounds: { on: true },
      uniform: { on: false },
      sns: { on: false },
      noinfl: { on: false },
      sna_cap: { on: false },
      tor: { on: false },
      tolerance: { on: false },
      aut_control: {
        p: { ncyc: 30, mnc: 30, rou: false, eft: 'TA', mxt: '', mnt: 0.8, mne: 1.5, mna: 0.05, glaRange: 'S1..I', gla: 'HFK95N HLAK53B TAFD30L TAFD55W HZF52' },
      },
    },
  },
];

export function presetConfig(id, project = {}) {
  const pr = PRESETS.find((p) => p.id === id) || PRESETS[0];
  return newConfig({ project: { ...project, preset: pr.id }, modules: pr.modules });
}
