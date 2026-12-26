// latcolor — 垂轴色差分析（纯 Macro-PLUS，无 DLL）：全有效波长、6 种主光线/PSF 质心定义、
// 多模式同图对比（CMP_RAY / CMP_PSF / CMP_ALL）、多变焦批处理（Zoom=0）、艾里斑与像素基准、CSV 导出。
//
// 生成独立一键分析宏（默认 latcolor_run.seq）并拷入核心库 lib/LATCOLOR_ALL.SEQ；
// 也可按需在优化宏 GO 之后挂接 ^do_latc 开关（默认关，不拖慢 AUT）。
import { fmt, isAsciiName } from '../core/seq.js';

const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? '').trim() !== '' ? Number(v) : d);
const PSF_MODES = new Set(['PSF', 'PSF_CRA', 'CMP_PSF', 'CMP_ALL']);
const TGR_VALID = new Set([64, 128, 256, 512, 1024, 2048, 4096]);
const AIRY_MAP = { off: 0, axial: 1, field: 2 };

export default {
  id: 'latcolor',
  title: '垂轴色差分析（全波长 / 多模式 / PSF 质心）',
  summary: '纯 Macro-PLUS 垂轴色差分析（脱壳无 DLL）：6 种主光线/衍射质心定义、多模式对比（CHIEF/CRA/PSF_CRA）、多变焦汇总、艾里斑与像素基准及 CSV 导出。',
  category: 'post',
  version: '1.0.0',
  defaultOn: false,
  libs: ['LATCOLOR_ALL.SEQ'],
  params: [
    {
      key: 'file', label: '独立运行宏文件名', type: 'text', default: 'latcolor_run.seq',
      help: '生成到项目文件夹的一键分析宏：打开镜头后命令行输入 IN latcolor_run 即可按以下配置运行（也可直接 IN LATCOLOR_ALL 在弹窗中填参数）。',
    },
    {
      key: 'mode', label: '计算模式', type: 'select', default: 'CMP_ALL',
      options: [
        { value: 'CMP_ALL', label: '多模式对比（推荐）：CHIEF + CRA + PSF_CRA' },
        { value: 'CMP_RAY', label: '多模式对比（纯几何）：CHIEF + FLUX + CRA' },
        { value: 'CMP_PSF', label: '多模式对比（含 PSF）：CHIEF + PSF + PSF_CRA' },
        { value: 'CHIEF', label: 'CHIEF — 沿用镜头当前主光线与孔径（最快）' },
        { value: 'EPD_CENTER', label: 'EPD_CENTER — 强行过光阑中心 RRA (0,0)' },
        { value: 'FLUX', label: 'FLUX — 冻结口径 + 光阑通光束中点' },
        { value: 'CRA', label: 'CRA — 冻结口径 + 渐晕入瞳中点' },
        { value: 'PSF', label: 'PSF — 衍射 PSF 能量质心（当前瞄准）' },
        { value: 'PSF_CRA', label: 'PSF_CRA — 冻结口径 + 渐晕入瞳中点 + PSF 质心' },
      ],
      help: 'CMP_ALL 一次对比几何主光线、渐晕入瞳中点与真实衍射 PSF 质心，可直接定量诊断边缘视场是否由色彗差主导。',
    },
    {
      key: 'zoom', label: '变焦组态（0 = 全部组态）', type: 'number', default: 0, step: 1, min: 0,
      help: '0 = 自动遍历 Z1..(NUM Z) 并打印多组态汇总表；填正整数 k = 只分析 Zk。',
    },
    {
      key: 'samples', label: '视场采样点数（2~201）', type: 'number', default: 21, step: 10, min: 2, max: 201,
      help: '含轴上与最大视场。纯几何模式建议 51；含 PSF 模式建议 11~21（兼顾速度与曲线平滑度）。',
    },
    { key: 'maxFrac', label: '最大扫描视场比例 (0, 1]', type: 'number', default: 1, step: 0.1, min: 0.05, max: 1 },
    {
      key: 'output', label: '数据输出方式', type: 'select', default: 'BOTH',
      options: [
        { value: 'BOTH', label: 'BOTH — 命令行数据表 + CSV 文件 + 极值汇总' },
        { value: 'YES', label: 'YES — 命令行数据表 + 极值汇总' },
        { value: 'CSV', label: 'CSV — 仅导出 CSV 文件 + 极值汇总' },
        { value: 'NO', label: 'NO — 仅极值汇总' },
        { value: 'RAW', label: 'RAW — 机器可读 DATA 原始行' },
      ],
    },
    {
      key: 'scale', label: '绘图横轴半量程 [um]（0 = 自动）', type: 'number', default: 0, step: 1, min: 0,
      help: '0 = 按数据极值与基准线自动缩放；填正数（如 5）则固定横轴量程。',
    },
    {
      key: 'airy', label: '艾里斑半径基准（1.22 λ F/#）', type: 'select', default: 'axial',
      options: [
        { value: 'axial', label: '轴上工作 F/# 艾里斑半径（推荐）' },
        { value: 'field', label: '逐视场子午工作 F/# 艾里斑半径（计入渐晕与倾角）' },
        { value: 'off', label: '不显示' },
      ],
      help: '在汇总表中给出 Max|ΔY|/r_Airy、Spread/r_Airy 比值，并在曲线图上叠加 ±Airy 虚线参考。',
    },
    {
      key: 'pixel', label: '传感器像素尺寸基准 [um]（0 = 关）', type: 'number', default: 0, step: 0.5, min: 0,
      help: '输入目标 CMOS 像素 Pitch（如 1.0 / 2.4 / 3.76），汇总表给出占像素比值并在图上叠加参考线；0 = 关闭。',
    },
    {
      key: 'plot', label: '生成 CODE V 曲线图（UCH）', type: 'bool', default: true,
      help: '关 = 仅输出命令行报告与 CSV，不弹图窗（适合无界面批处理）。',
    },
    {
      key: 'tgr', label: 'PSF 变换网格 TGR（2 的幂，64~4096）', type: 'number', default: 1024, step: 256,
      showIf: { mode: ['PSF', 'PSF_CRA', 'CMP_PSF', 'CMP_ALL'] },
      help: '仅 PSF 相关模式有效。默认 1024；快速预览可设 256 或 512。',
    },
    {
      key: 'nrd', label: 'PSF 光瞳光线数 NRD（< TGR）', type: 'number', default: 512, step: 128,
      showIf: { mode: ['PSF', 'PSF_CRA', 'CMP_PSF', 'CMP_ALL'] },
      help: '使用显式 GRI 时请把 NRD 设为 0；否则 NRD 须小于 TGR（默认 512，快速预览可设 128/256）。',
    },
    {
      key: 'gri', label: 'PSF 网格步长 GRI [um]（0 = 用 NRD）', type: 'number', default: 0, step: 0.5,
      showIf: { mode: ['PSF', 'PSF_CRA', 'CMP_PSF', 'CMP_ALL'] },
      help: '显式像面网格步长 [um]；与 NRD 二选一（设 NRD=0 启用 GRI）。',
    },
    {
      key: 'runPost', label: '在优化宏 GO 之后挂接调用（^do_latc）', type: 'bool', default: false,
      help: '打开后会在优化宏里加入 ^do_latc 开关；默认不挂接，只生成独立宏文件。',
    },
    {
      key: 'doPost', label: '优化宏默认就自动跑（^do_latc = 1）', type: 'bool', default: false,
      showIf: { runPost: true },
      help: '关 = 优化宏里写 ^do_latc == 0（需要时手动改 1）；开 = 每次 AUT 结束自动执行。',
    },
  ],
  describe(p) {
    const z = Math.round(num(p.zoom, 0));
    const zm = z === 0 ? '全变焦' : `Z${z}`;
    const pix = num(p.pixel, 0) > 0 ? `，像素 ${fmt(num(p.pixel, 0))} um` : '';
    const air = p.airy === 'off' ? '' : p.airy === 'field' ? '，逐视场艾里斑基准' : '，轴上艾里斑基准';
    return `垂轴色差分析（${p.mode || 'CMP_ALL'}，${zm}，${Math.round(num(p.samples, 21))} 点${air}${pix}）→ ${p.file || 'latcolor_run.seq'}`;
  },
  emit(p, ctx) {
    const file = String(p.file || 'latcolor_run.seq').trim() || 'latcolor_run.seq';
    if (!isAsciiName(file)) ctx.error(`垂轴色差分析：文件名「${file}」只能用英文字母、数字、_ - .`);
    const stem = file.replace(/\.seq$/i, '');

    const mode = String(p.mode || 'CMP_ALL').trim().toUpperCase();
    const outMode = String(p.output || 'BOTH').trim().toUpperCase();
    const zoom = Math.round(num(p.zoom, 0));
    const samples = Math.round(num(p.samples, 21));
    const maxFrac = num(p.maxFrac, 1);
    const scale = num(p.scale, 0);
    const airyCode = AIRY_MAP[p.airy] ?? 1;
    const pixel = num(p.pixel, 0);
    const doPlot = p.plot === false ? 0 : 1;
    const tgr = Math.round(num(p.tgr, 1024));
    const nrd = Math.round(num(p.nrd, 512));
    const gri = num(p.gri, 0);

    if (zoom < 0) ctx.error('垂轴色差分析：变焦组态应 >= 0（0 = 全部组态）。');
    if (samples < 2 || samples > 201) ctx.error('垂轴色差分析：视场采样点数应在 2~201 之间。');
    if (maxFrac <= 0 || maxFrac > 1) ctx.error('垂轴色差分析：最大扫描视场比例应在 (0, 1] 之间。');
    if (scale < 0) ctx.error('垂轴色差分析：绘图横轴半量程不能为负。');
    if (pixel < 0) ctx.error('垂轴色差分析：像素尺寸不能为负。');
    if (PSF_MODES.has(mode)) {
      if (!TGR_VALID.has(tgr)) ctx.error('垂轴色差分析：PSF 网格 TGR 必须是 64~4096 的 2 的幂。');
      if (nrd < 0 || nrd >= tgr || gri < 0) ctx.error('垂轴色差分析：PSF 的 NRD 应在 [0, TGR) 且 GRI >= 0。');
      if (nrd > 0 && gri > 0) ctx.error('垂轴色差分析：NRD 和 GRI 不能同时大于 0（用 GRI 时请把 NRD 设为 0）。');
    }

    const L = [
      '! ==========================================================================',
      `! ${file}  —— CODE V 全波长垂轴色差一键分析宏（codev-macro-kit 生成，无 DLL）`,
      `!   调用同目录纯 Macro-PLUS 引擎 LATCOLOR_ALL.SEQ（模式 ${mode}，${zoom === 0 ? '全部变焦' : 'Z' + zoom}，${samples} 点）`,
      `!   用法：工作目录设到本文件夹，打开镜头后  IN ${stem}`,
      '!   说明：结束后自动恢复原镜头，不会改动当前视场、口径或组态。',
      '! ==========================================================================',
      '',
      '! ---- 声明区（必须在所有可执行语句之前）----',
      'GBL NUM ^LC_CFG ^LC_AIRY ^LC_PIX ^LC_PLOT',
      'LCL NUM ^lc_zoom ^lc_nsamp ^lc_scale ^lc_frac ^lc_tgr ^lc_nrd ^lc_gri',
      '',
      '! ---- USER SETTINGS（可直接改下面的参数再跑）----',
      `^lc_zoom  == ${fmt(zoom)}       ! 0 = 全部变焦组态并出汇总表；1..N = 单个组态`,
      `^lc_nsamp == ${fmt(samples)}      ! 视场采样点数（2~201）`,
      `^lc_scale == ${fmt(scale)}       ! 绘图横轴半量程 [um]（0 = 自动缩放）`,
      `^lc_frac  == ${fmt(maxFrac)}       ! 最大扫描视场比例 (0, 1]`,
      `^lc_tgr   == ${fmt(tgr)}    ! PSF 网格 TGR（2 的幂，64~4096）`,
      `^lc_nrd   == ${fmt(nrd)}     ! PSF 光瞳光线数 NRD（< TGR；用 GRI 时设 0）`,
      `^lc_gri   == ${fmt(gri)}       ! PSF 显式步长 GRI [um]（0 = 用 NRD）`,
      '',
      '! ---- 基准线与绘图开关（传递给 LATCOLOR_ALL.SEQ）----',
      '^LC_CFG   == 1',
      `^LC_AIRY  == ${fmt(airyCode)}       ! 0 = 关；1 = 轴上工作 F/# 艾里斑；2 = 逐视场子午艾里斑`,
      `^LC_PIX   == ${fmt(pixel)}       ! 传感器像素尺寸 [um]（0 = 关）`,
      `^LC_PLOT  == ${fmt(doPlot)}       ! 1 = 画 UCH 曲线图；0 = 只输出文本/CSV`,
      '',
      '! ---- 调用纯 Macro-PLUS 引擎（模式与输出选项为字面量，供 RFSTR 读取）----',
      `IN LATCOLOR_ALL ^lc_zoom ^lc_nsamp "${outMode}" ^lc_scale "${mode}" ^lc_frac ^lc_tgr ^lc_nrd ^lc_gri`,
    ];

    const res = { files: { [file]: L } };
    if (p.runPost) {
      res.decl = ['LCL NUM ^do_latc'];
      res.settings = [
        `! 1 = AUT 结束后自动跑一次垂轴色差分析（IN ${stem}），0 = 不跑`,
        `^do_latc == ${p.doPost ? 1 : 0}`,
      ];
      res.post = [
        'IF ^do_latc = 1',
        `   IN ${stem}`,
        'END IF',
      ];
    }
    return res;
  },
};
