// custom — 自己手写的代码块。重新生成时会原样保留（写在 project.json 里），
// 所以手改的东西放这里，不要直接改生成出来的宏，否则下次生成会丢。
import { linesOf } from '../core/seq.js';

const SLOTS = [
  { key: 'decl', label: '声明（LCL / GBL）' },
  { key: 'settings', label: '设置区' },
  { key: 'pre', label: 'AUT 之前' },
  { key: 'aut', label: 'AUT 约束（放在最后）' },
  { key: 'control', label: 'AUT 控制（GO 之前）' },
  { key: 'post', label: 'GO 之后' },
];

export default {
  id: 'custom',
  title: '手写代码',
  summary: '想加生成器里没有的约束或命令，写在这里；每次重新生成都会保留。',
  category: 'custom',
  version: '1.0.0',
  defaultOn: true,
  params: SLOTS.map((s) => ({ key: s.key, label: s.label, type: 'code', default: '' })),
  emit(p) {
    const out = {};
    for (const s of SLOTS) {
      const lines = linesOf(p[s.key]);
      if (lines.some((l) => l.trim())) out[s.key] = lines;
    }
    return out;
  },
};
