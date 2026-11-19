// cra — 像面主光线角 CRA：R1（CODE V 主光线，E11）或 R6（Zemax 口径：渐晕后光瞳中心）
import { fmt } from '../core/seq.js';

export default {
  id: 'cra',
  title: '主光线角 CRA',
  summary: 'E11 = AOI R1 SI 最大视场 < 上限。上下渐晕不对称时 R1 不是 Zemax 的主光线，可改用 R6。',
  category: 'constraints',
  version: '1.0.0',
  defaultOn: true,
  params: [
    {
      key: 'ray', label: '主光线定义', type: 'select', default: 'R1',
      options: [
        { value: 'R1', label: 'R1：过光阑中心（CODE V 主光线，E11）' },
        { value: 'R6', label: 'R6：渐晕后光瞳中心（Zemax 主光线）' },
      ],
    },
    { key: 'max', label: 'CRA 上限 (度)', type: 'number', default: 30, step: 0.5 },
    { key: 'min', label: 'CRA 下限 (度)', type: 'number', default: 0, step: 0.5, help: '0 = 不加；下限只加在最大视场（结束视场）上' },
    { key: 'f1', label: '起始视场号', type: 'number', default: 0, step: 1, help: '0 = 只约束最大视场' },
    { key: 'f2', label: '结束视场号', type: 'number', default: 0, step: 1, help: '0 = 最大视场' },
    { key: 'showR1', label: 'R6 时同时把 R1 列为仅显示', type: 'bool', default: true },
  ],
  describe(p) {
    const f = !(Number(p.f1) > 0) && !(Number(p.f2) > 0) ? '最大视场' : `F${Number(p.f1) || 'max'}..F${Number(p.f2) || 'max'}`;
    return `主光线角 CRA：AOI ${p.ray} SI ${f} < ${p.max}°` + (Number(p.min) > 0 ? `，> ${p.min}°` : '');
  },
  emit(p, ctx) {
    const Z = ctx.Z;
    const settings = [
      '! 像面主光线角上 / 下限（度）；下限 0 = 不加',
      `^CRA_MAX == ${fmt(p.max)}`,
      `^CRA_MIN == ${fmt(p.min)}`,
    ];
    const decl = ['GBL NUM ^CRA_MAX ^CRA_MIN'];
    const single = !(Number(p.f1) > 0) && !(Number(p.f2) > 0);
    const aut = [];

    if (p.ray === 'R1' && single) {
      aut.push(`AOI R1 SI W^WREF F^FMAX ${Z} < ^CRA_MAX`);
      if (Number(p.min) > 0) aut.push(`AOI R1 SI W^WREF F^FMAX ${Z} > ^CRA_MIN`);
      return { decl, settings, aut };
    }

    decl.push('GBL NUM ^CRA_F1 ^CRA_F2 ^cf');
    settings.push(
      '! 约束的视场范围（0 = 最大视场）',
      `^CRA_F1 == ${Number(p.f1) > 0 ? fmt(p.f1) : '(NUM F)'}`,
      `^CRA_F2 == ${Number(p.f2) > 0 ? fmt(p.f2) : '(NUM F)'}`,
    );

    if (p.ray === 'R1') {
      aut.push(
        'FOR ^cf ^CRA_F1 ^CRA_F2',
        `   AOI R1 SI W^WREF F^cf ${Z} < ^CRA_MAX`,
        'END FOR',
        ...(Number(p.min) > 0 ? [`AOI R1 SI W^WREF F^CRA_F2 ${Z} > ^CRA_MIN`] : []),
      );
      return { decl, settings, aut };
    }

    // R6：按当前渐晕因子算出每个视场渐晕后光瞳中心 ((VLX-VUX)/2, (VLY-VUY)/2)，AUT 前算一次
    decl.push('GBL NUM ^CRA_PX(30) ^CRA_PY(30)');
    const pre = [
      '! R6 = 渐晕后光瞳中心（Zemax 主光线）。渐晕因子在 AUT 里是常数，这里按当前值算一次；',
      '! 优化后重新 SET VIG 再跑本宏，R6 会跟着更新。',
      'WRI',
      `WRI "CRA: R6 = center of vignetted pupil, ${Z}"`,
      'WRI "   F        VUY        VLY       R6_X       R6_Y   AOI_R1_now"',
      'FOR ^cf ^CRA_F1 ^CRA_F2',
      `   ^CRA_PX(^cf) == ((VLX ${Z} F^cf) - (VUX ${Z} F^cf)) / 2`,
      `   ^CRA_PY(^cf) == ((VLY ${Z} F^cf) - (VUY ${Z} F^cf)) / 2`,
      `   WRI ^cf (VUY ${Z} F^cf) (VLY ${Z} F^cf) ^CRA_PX(^cf) ^CRA_PY(^cf) (AOI R1 SI ${Z} F^cf W^WREF)`,
      'END FOR',
      'WRI',
    ];
    aut.push(
      '! RAY R6 Fk Zn x y 定义 R6（未渐晕入瞳半径分数，与 R1~R5 同一套坐标）',
      'FOR ^cf ^CRA_F1 ^CRA_F2',
      `   RAY R6 F^cf ${Z} ^CRA_PX(^cf) ^CRA_PY(^cf)`,
      `   AOI R6 SI W^WREF F^cf ${Z} < ^CRA_MAX`,
      ...(p.showR1 ? [`   DSP AOI R1 SI W^WREF F^cf ${Z}`] : []),
      'END FOR',
      ...(Number(p.min) > 0 ? ['! 下限只加在最大视场', `AOI R6 SI W^WREF F^CRA_F2 ${Z} > ^CRA_MIN`] : []),
    );
    return { decl, settings, pre, aut };
  },
};
