// uniform — 降敏项 1：三阶像差逐面均匀化 @UNIFORM_EX（E11：SA + TCO + TAS，权重 0.0007）
import { fmt } from '../core/seq.js';

const TYPES = [
  { value: 'SA', label: 'SA 球差' },
  { value: 'TCO', label: 'TCO 子午彗差' },
  { value: 'TAS', label: 'TAS 子午像散' },
  { value: 'SAS', label: 'SAS 弧矢像散' },
  { value: 'PTB', label: 'PTB 佩兹伐' },
  { value: 'DST', label: 'DST 畸变' },
];

export default {
  id: 'uniform',
  title: '降敏：三阶像差逐面均匀化',
  summary: '逐面三阶贡献平方后求标准差，让各面"一样大"。补偿元件的面和哑面不参与。权重 0 = 关。',
  category: 'desens',
  version: '1.0.0',
  defaultOn: true,
  requires: ['desens_common'],
  libs: ['UNIFORMEXDEF.SEQ', 'UNIFORM_EX_DEF.SEQ'],
  params: [
    { key: 'wt', label: '权重 uniform_wt', type: 'number', default: 0.0007, step: 0.0001, help: '你用过 0.0007 / 0.0010 / 0.0012' },
    { key: 'types', label: '参与的三阶项', type: 'multi', options: TYPES, default: ['SA', 'TCO', 'TAS'] },
  ],
  describe(p) {
    return `降敏 1：三阶逐面均匀化 @UNIFORM_EX（${(p.types || []).join('/')}），权重 ${p.wt}`;
  },
  emit(p) {
    const types = (p.types && p.types.length ? p.types : ['SA', 'TCO', 'TAS']);
    const aut = ['! >>> 降敏项 1：三阶像差逐面均匀化', 'IF ^uniform_wt <> 0'];
    types.forEach((t, i) => {
      if (i) aut.push('');
      aut.push(
        `   @UNIF_${t} == @UNIFORM_EX("${t}", ^UNI_S1, ^UNI_S2)`,
        `   @UNIF_${t} = 0`,
        '   WTC ^uniform_wt',
      );
    });
    aut.push('END IF');
    return {
      decl: ['LCL NUM ^uniform_wt', 'GBL NUM ^UX_NUSED'],
      settings: [
        `! 权重，0 = 关闭。参与：${types.join(' / ')}`,
        `^uniform_wt == ${fmt(p.wt)}`,
      ],
      pre: ['IN UNIFORMEXDEF'],
      aut,
    };
  },
};
