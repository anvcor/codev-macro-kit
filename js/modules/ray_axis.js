// ray_axis — 某面之后 R2 光线与光轴（全局 Z）的最大夹角（E11 里写了但默认注释掉的那条）
// 修正：E11 的 ^n_tar 用 S17、约束用 S14，面号不一致，而且 (IND … ABS) 是 2026 才有的写法。
import { fmt } from '../core/seq.js';

export default {
  id: 'ray_axis',
  title: '边缘光线与光轴夹角',
  summary: '约束 Sk 之后 R2 光线与全局 Z 轴的夹角 < 上限（写成 N 方向余弦 > n·cos θ）。',
  category: 'constraints',
  version: '1.0.0',
  defaultOn: false,
  params: [
    { key: 'surf', label: '面号 Sk（该面之后的光线）', type: 'number', default: 17, step: 1 },
    { key: 'ang', label: '最大夹角 (度)', type: 'number', default: 25, step: 1 },
    { key: 'field', label: '视场号', type: 'number', default: 1, step: 1 },
  ],
  emit(p, ctx) {
    const abs = ctx.cv === '11.5' ? '' : ' ABS';
    return {
      decl: ['LCL NUM ^ang_max ^n_tar ^ra_s'],
      settings: [
        '! S^ra_s 之后 R2 光线与全局 Z 轴的最大夹角（度）；折射率换算自动完成',
        `^ra_s == ${fmt(p.surf)}`,
        `^ang_max == ${fmt(p.ang)}`,
        `^n_tar == (IND S^ra_s${abs}) * COSF(^ang_max * 3.14159265 / 180)`,
      ],
      aut: [`N R2 S^ra_s G1 F${fmt(p.field)} ${ctx.Z} > ^n_tar`],
    };
  },
};
