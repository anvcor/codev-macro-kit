// rdy_bounds — 专利还原用的半径边界（CN120215088_Ex02_opt.seq 的写法）
//   球面：起点半径 ±pct%；非球面：顶点 R 与起点同号，|R| 在 [amin, amax]（500 = 加工极限）
import { fmt } from '../core/seq.js';

/** 从 CODE V 镜头 .seq 文本读出每个面的半径和是否非球面 */
export function parseLensSeq(text) {
  const rows = [];
  let s = -1;
  let cur = null;
  for (const raw of String(text).replace(/\r/g, '').split('\n')) {
    const line = raw.replace(/!.*$/, '');
    const t = line.trim();
    if (!t) continue;
    const head = t.split(/\s+/)[0].toUpperCase();
    if (/^\S/.test(line) && (head === 'SO' || head === 'S' || head === 'SI' || /^S\d+$/.test(head))) {
      if (head === 'SO') { s = 0; cur = null; continue; }
      if (head === 'SI') { cur = null; continue; }
      s += 1;
      const r = Number((t.split(/\s+/)[1] || '0').replace(/[dD]/, 'E'));
      cur = { on: true, s, r: Number.isFinite(r) ? r : 0, asph: false };
      rows.push(cur);
      continue;
    }
    if (cur && /^(ASP|SPS)\b/i.test(t)) cur.asph = true;
  }
  return rows.filter((r) => r.r !== 0);
}

const r4 = (v) => fmt(Number(v.toFixed(4)));

export default {
  id: 'rdy_bounds',
  title: '半径边界（专利还原）',
  summary: '球面半径限制在起点 ±5%；非球面顶点 R 同号、|R| 30~500。可从镜头 .seq 一键读入。',
  category: 'constraints',
  version: '1.0.0',
  defaultOn: false,
  params: [
    { key: 'pct', label: '球面允许变化 (%)', type: 'number', default: 5, step: 0.5 },
    { key: 'amin', label: '非球面 |R| 下限', type: 'number', default: 30, step: 5 },
    { key: 'amax', label: '非球面 |R| 上限', type: 'number', default: 500, step: 10 },
    {
      key: 'rows', label: '各面起点半径', type: 'table',
      columns: [
        { key: 'on', label: '用', type: 'bool', default: true },
        { key: 's', label: '面', type: 'number', default: 1, width: 4 },
        { key: 'r', label: '起点 R', type: 'number', default: 0, width: 10 },
        { key: 'asph', label: '非球面', type: 'bool', default: false },
      ],
      default: [],
    },
  ],
  tools: [
    {
      id: 'fromSeq', label: '从镜头 .seq 读入半径', input: 'text',
      prompt: '粘贴（或拖入）镜头 .seq 的内容：',
      run(text, p) {
        return { ...p, rows: parseLensSeq(text) };
      },
    },
  ],
  emit(p) {
    const rows = (p.rows || []).filter((r) => r.on !== false && Number(r.r) !== 0);
    const k = Number(p.pct) / 100;
    const sph = [];
    const asp = [];
    for (const r of rows) {
      const R = Number(r.r);
      if (r.asph) {
        if (R > 0) asp.push(`RDY S${r.s} > ${fmt(p.amin)}`, `RDY S${r.s} < ${fmt(p.amax)}`);
        else asp.push(`RDY S${r.s} < -${fmt(p.amin)}`, `RDY S${r.s} > -${fmt(p.amax)}`);
      } else {
        const a = R * (1 + k);
        const b = R * (1 - k);
        sph.push(`RDY S${r.s} < ${r4(Math.max(a, b))}`, `RDY S${r.s} > ${r4(Math.min(a, b))}`);
      }
    }
    const aut = [];
    if (asp.length) aut.push(`! >>> 非球面顶点半径：与起点同号，|R| ${fmt(p.amin)}..${fmt(p.amax)}`, ...asp);
    if (sph.length) aut.push(...(aut.length ? [''] : []), `! >>> 球面半径：起点 ±${fmt(p.pct)}%`, ...sph);
    return { aut };
  },
};
