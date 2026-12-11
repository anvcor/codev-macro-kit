// tor — AUT 结束后可选跑一次 TOR 灵敏度列表（用镜头里现有的公差表）。E11 原样是 RMS 波前；也可以改成 MTF。
import { fmt } from '../core/seq.js';

const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? '').trim() !== '' ? Number(v) : d);

export default {
  id: 'tor',
  title: '优化后跑 TOR（可选）',
  summary: '^do_tor = 1 时 AUT 结束后跑 TOR；SNS；PDD UNI。用镜头里已有的公差表和补偿器。评价量可以选 RMS 波前或 MTF。',
  category: 'post',
  version: '1.1.0',
  defaultOn: true,
  params: [
    { key: 'doTor', label: '默认就跑 TOR', type: 'bool', default: false, help: '关 = 宏里写 ^do_tor == 0，需要时在宏里改成 1。' },
    {
      key: 'metric', label: '评价量', type: 'select', default: 'rms',
      options: [
        { value: 'rms', label: 'RMS 波前（E11 原样）' },
        { value: 'mtf', label: 'MTF（指定空间频率）' },
      ],
      help: '降敏的效果最后要看 MTF：RMS 波前变好不等于 MTF 变好。设了元件补偿器以后的公差分析用切向 MTF 50 lp/mm 看',
    },
    { key: 'fre', label: '空间频率 [lp/mm]', type: 'number', default: 50, step: 5, showIf: { metric: 'mtf' } },
    {
      key: 'azi', label: '方向', type: 'select', default: 'TAN', showIf: { metric: 'mtf' },
      options: [
        { value: 'both', label: '径向和切向各跑一次' },
        { value: 'RAD', label: '只跑径向 RAD' },
        { value: 'TAN', label: '只跑切向 TAN' },
      ],
    },
  ],
  describe(p) {
    const m = p.metric === 'mtf' ? `MTF ${num(p.fre, 50)} lp/mm` : 'RMS 波前';
    return `优化后 TOR（${m}）：^do_tor = ${p.doTor ? 1 : 0}（1 = 跑）`;
  },
  emit(p) {
    const mtf = p.metric === 'mtf';
    const azis = !mtf ? [] : p.azi === 'RAD' ? ['RAD'] : p.azi === 'TAN' ? ['TAN'] : ['RAD', 'TAN'];
    const post = ['IF ^do_tor = 1'];
    if (!mtf) {
      post.push('   TOR', '   SNS', '   PDD UNI', '   GO');
    } else {
      for (const a of azis) post.push('   TOR', '   FRE ^tor_fre', `   AZI ${a}`, '   SNS', '   PDD UNI', '   GO');
    }
    post.push('END IF');
    return {
      decl: [mtf ? 'LCL NUM ^do_tor ^tor_fre' : 'LCL NUM ^do_tor'],
      settings: [
        '! 1 = AUT 结束后跑一次 TOR 灵敏度列表（用镜头里现有的公差表），0 = 不跑',
        `^do_tor == ${p.doTor ? 1 : 0}`,
        ...(mtf ? ['! TOR 的评价量：MTF，空间频率 [lp/mm]', `^tor_fre == ${fmt(num(p.fre, 50) > 0 ? num(p.fre, 50) : 50)}`] : []),
      ],
      post,
    };
  },
};
