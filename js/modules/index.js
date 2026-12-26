// 模块注册表。数组顺序 = 每个区（声明/设置/AUT 前/AUT/控制/GO 后）里各模块代码的先后顺序。
// 加新模块：写 js/modules/<id>.js（契约见 AGENTS.md），在这里 import 并插到合适位置。
import lens from './lens.js';
import comp from './comp.js';
import aut_control from './aut_control.js';
import tor from './tor.js';
import latcolor from './latcolor.js';
import desens_common from './desens_common.js';
import constraints from './constraints.js';
import cra from './cra.js';
import ray_axis from './ray_axis.js';
import sphchr from './sphchr.js';
import latcopt from './latcopt.js';
import rdy_bounds from './rdy_bounds.js';
import aspheres from './aspheres.js';
import sna_cap from './sna_cap.js';
import uniform from './uniform.js';
import sns from './sns.js';
import tolt3 from './tolt3.js';
import tolgl from './tolgl.js';
import toldt from './toldt.js';
import noinfl from './noinfl.js';
import custom from './custom.js';
import tolerance from './tolerance.js';

export const MODULES = [
  lens,
  comp,
  aut_control,
  tor,
  latcolor,
  desens_common,
  constraints,
  cra,
  ray_axis,
  sphchr,
  latcopt,
  rdy_bounds,
  aspheres,
  sna_cap,
  uniform,
  sns,
  tolt3,
  tolgl,
  toldt,
  noinfl,
  custom,
  tolerance,
];

export const CATEGORIES = [
  { key: 'project', label: '项目' },
  { key: 'constraints', label: '约束' },
  { key: 'shape', label: '面形' },
  { key: 'desens', label: '降敏' },
  { key: 'control', label: 'AUT 控制' },
  { key: 'post', label: '优化之后' },
  { key: 'custom', label: '手写' },
  { key: 'tol', label: '公差' },
];

export function getModule(id) {
  return MODULES.find((m) => m.id === id);
}
