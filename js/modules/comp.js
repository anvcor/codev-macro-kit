// comp — 补偿器：只在这里填一次，公差宏的 CMP 行和优化宏降敏项的 ^CMP1/^CMP2 都从这里生成
export const COMP_KINDS = [
  { value: 'DS+BT', label: '元件偏心 + 倾斜 (DSX/DSY/BTX/BTY)' },
  { value: 'DS', label: '元件偏心 (DSX/DSY)' },
  { value: 'BT', label: '元件倾斜 (BTX/BTY)' },
  { value: 'DLT', label: '厚度/间隔 (DLT)' },
  { value: 'DLZ', label: '像面离焦 (DLZ)' },
];

/** 偏心/倾斜类（元件组）补偿器 */
export function elementComps(rows) {
  return (rows || []).filter((r) => r && r.on !== false && ['DS+BT', 'DS', 'BT'].includes(r.kind));
}

export default {
  id: 'comp',
  title: '补偿器',
  summary: '公差宏（CMP）和降敏项（跳过补偿元件的面）共用这一张表。',
  category: 'project',
  version: '1.0.0',
  alwaysOn: true,
  params: [
    {
      key: 'rows', label: '补偿器', type: 'table',
      columns: [
        { key: 'on', label: '用', type: 'bool', default: true },
        { key: 'kind', label: '类型', type: 'select', options: COMP_KINDS, default: 'DS+BT' },
        { key: 's1', label: '起始面', type: 'text', default: '', width: 5, help: '面号，或 SI 表示像面' },
        { key: 's2', label: '结束面', type: 'text', default: '', width: 5, help: '元件补偿器的最后一个面；DLT/DLZ 留空' },
        { key: 'note', label: '备注', type: 'text', default: '' },
      ],
      default: [],
      help: '降敏项最多跳过前两个元件补偿器（^CMP1 / ^CMP2）。',
    },
  ],
  emit() {
    return {};
  },
};
