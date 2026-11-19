// sns — 降敏项 2：面倾斜敏感度 SNS（E11 = 标准差 @SENS_EX，权重 0.035）
// 另外两种写法来自 E12：官方逐面平方和、只压列表里的面。生成器只写选中的那一种。
import { fmt, parseSurfList } from '../core/seq.js';

const SKIP_BLOCK = (ind) => [
  `${ind}^skip == 0`,
  `${ind}IF ^SN_EXCL = 1`,
  `${ind}   IF (^i >= ^CMP1_S1) AND (^i <= ^CMP1_S2)`,
  `${ind}      ^skip == 1`,
  `${ind}   END IF`,
  `${ind}   IF (^i >= ^CMP2_S1) AND (^i <= ^CMP2_S2)`,
  `${ind}      ^skip == 1`,
  `${ind}   END IF`,
  `${ind}END IF`,
  `${ind}! 哑面（前后折射率相同，如光阑）跳过`,
  `${ind}^im == ^i - 1`,
  `${ind}IF (IND S^i Z^zm) = (IND S^im Z^zm)`,
  `${ind}   ^skip == 1`,
  `${ind}END IF`,
];

export default {
  id: 'sns',
  title: '降敏：SNS 面倾斜敏感度',
  summary: 'E11 默认：各面 SNS² 的标准差（只要求各面一样大）。也可选官方逐面写法，或只压几个最敏感的面。',
  category: 'desens',
  version: '1.0.0',
  defaultOn: true,
  requires: ['desens_common'],
  params: [
    {
      key: 'mode', label: '写法', type: 'select', default: 'std',
      options: [
        { value: 'std', label: '标准差 @SENS_EX（E11）' },
        { value: 'sum', label: '逐面平方和：每面 SNS = 0 ; WTC（官方写法）' },
        { value: 'list', label: '只约束列表里的面（官方例子 AUT_SN2_SNS）' },
      ],
    },
    { key: 'wt', label: '标准差权重 sns_wt', type: 'number', default: 0.035, step: 0.005, help: '实测 0.035~0.06；0 = 关', showIf: { mode: 'std' } },
    { key: 'wt1', label: '逐面权重 sns_wt1', type: 'number', default: 0.014, step: 0.001, showIf: { mode: ['sum', 'list'] } },
    { key: 'list', label: '要约束的面', type: 'text', default: '', help: '如 "3 7 10 12"', showIf: { mode: 'list' } },
    { key: 'excl', label: '跳过补偿元件的面', type: 'bool', default: false, help: '实测差别很小，E11 不跳过' },
    { key: 'pow', label: '偶次方 SN_POW', type: 'select', default: 2, options: [2, 4, 6].map((v) => ({ value: v, label: String(v) })), showIf: { mode: 'std' } },
    { key: 'sn2', label: '同时加 SN2 通用敏感度项', type: 'bool', default: false, help: 'AF2 上实测无益（厚度公差变敏感）', showIf: { mode: 'std' } },
    { key: 'sn2wt', label: 'SN2 权重', type: 'number', default: 0.001, step: 0.0005, showIf: { sn2: true } },
    { key: 'sna', label: '同时加 SNA 非球面敏感度项（仅 2026）', type: 'bool', default: false, showIf: { mode: 'std' } },
    { key: 'snawt', label: 'SNA 权重', type: 'number', default: 0.001, step: 0.0005, showIf: { sna: true } },
  ],
  describe(p) {
    if (p.mode === 'std') return `降敏 2：SNS 标准差 @SENS_EX，权重 ${p.wt}` + (p.sn2 ? ` + SN2 ${p.sn2wt}` : '') + (p.sna ? ` + SNA ${p.snawt}` : '');
    if (p.mode === 'sum') return `降敏 2：SNS 官方逐面写法，每面权重 ${p.wt1}`;
    return `降敏 2：SNS 只约束面 ${p.list}，每面权重 ${p.wt1}`;
  },
  libs(p) {
    return p.mode === 'std' ? ['SENSEXDEF.SEQ', 'SENS_EX_DEF.SEQ'] : [];
  },
  emit(p, ctx) {
    const decl = ['GBL NUM ^SN_EXCL'];
    const settings = [];
    const pre = [];
    const aut = [];
    const sna = p.sna && p.mode === 'std';
    if (sna && ctx.cv === '11.5') ctx.warn('CODE V 11.5 没有 SNA 数据库项，SNA 敏感度项已略去。');
    const useSna = sna && ctx.cv !== '11.5';

    if (p.mode === 'std') {
      decl.push('LCL NUM ^sns_wt' + (p.sn2 ? ' ^sn2_wt' : '') + (useSna ? ' ^sna_wt' : ''), 'GBL NUM ^SN_POW ^SN_MODE ^SX_NUSED');
      settings.push(
        '! SNS 面倾斜敏感度，各面 SNS^POW 的标准差（只要求各面一样大）；0 = 关',
        `^sns_wt == ${fmt(p.wt)}`,
      );
      if (p.sn2) settings.push(`^sn2_wt == ${fmt(p.sn2wt)}`);
      if (useSna) settings.push(`^sna_wt == ${fmt(p.snawt)}`);
      settings.push(
        '! SN_MODE 2 = 标准差   1 = 求和（等价于官方逐面 SNS Sk = 0 ; WTC）',
        '^SN_MODE == 2',
        `^SN_POW == ${fmt(p.pow || 2)}`,
      );
      pre.push('IN SENSEXDEF');
      aut.push('! >>> 降敏项 2：SNS（标准差）', 'IF ^sns_wt <> 0', '   @SEN_SNS == @SENS_EX("SNS", ^UNI_S1, ^UNI_S2)', '   @SEN_SNS = 0', '   WTC ^sns_wt', 'END IF');
      if (p.sn2) aut.push('IF ^sn2_wt <> 0', '   @SEN_SN2 == @SENS_EX("SN2", ^UNI_S1, ^UNI_S2)', '   @SEN_SN2 = 0', '   WTC ^sn2_wt', 'END IF');
      if (useSna) aut.push('IF ^sna_wt <> 0', '   @SEN_SNA == @SENS_EX("SNA", ^UNI_S1, ^UNI_S2)', '   @SEN_SNA = 0', '   WTC ^sna_wt', 'END IF');
    } else {
      decl.push('LCL NUM ^sns_wt1 ^i ^im ^j ^n ^zm ^skip');
      settings.push('! 每个面 SNS Sk = 0 的权重', `^sns_wt1 == ${fmt(p.wt1)}`);
      if (p.mode === 'sum') {
        aut.push('! >>> 降敏项 2：SNS，官方写法，范围内逐面 SNS = 0 ; WTC', 'FOR ^j 1 ^ZM_N', '   ^zm == ^ZM_LIST(^j)', '   FOR ^i ^UNI_S1 ^UNI_S2');
      } else {
        const list = parseSurfList(p.list);
        if (!list.length) ctx.warn('SNS "只约束列表里的面"：面列表是空的。');
        decl.push('LCL NUM ^SNS_LIST(40) ^SNS_NL');
        settings.push('! 要约束的面', `^SNS_NL == ${list.length}`, ...list.map((s, i) => `^SNS_LIST(${i + 1}) == ${s}`));
        aut.push('! >>> 降敏项 2：SNS，只约束列表里的面', 'FOR ^j 1 ^ZM_N', '   ^zm == ^ZM_LIST(^j)', '   FOR ^n 1 ^SNS_NL', '      ^i == ^SNS_LIST(^n)');
      }
      aut.push(...SKIP_BLOCK('      '), '      IF ^skip = 0', '         SNS S^i Z^zm = 0; WTC ^sns_wt1', '      END IF', '   END FOR', 'END FOR');
    }
    settings.push('! 1 = SNS 也跳过补偿元件的面   0 = 不跳过（E11）', `^SN_EXCL == ${p.excl ? 1 : 0}`);
    return { decl, settings, pre, aut };
  },
};
