// tolerance — 公差宏 set_tol.seq（基于 set_tol_v2）：DEF TOL 自动分组 + 单面公差覆盖 + TSF 缩放组公差
// 补偿器来自"补偿器"表（和优化宏降敏项共用，不再两处手填）。
import { fmt } from '../core/seq.js';

const GRADES = {
  normal: { fringe: 3, irr: 0.5, index: 0.0003, abbe: 0.005, thkGl: 0.03, thkAir: 0.02, sagerr: 60, dec: 0.03, tilt: 3, roll: 0.005 },
  fine: { fringe: 2, irr: 0.5, index: 0.0001, abbe: 0.001, thkGl: 0.03, thkAir: 0.02, sagerr: 60, dec: 0.03, tilt: 3, roll: 0.015 },
};

function cmpLines(rows) {
  const out = [];
  const rng = (r) => {
    const a = String(r.s1 ?? '').trim();
    const b = String(r.s2 ?? '').trim();
    return b && b !== a ? `S${a}..${b}` : `S${a}`;
  };
  for (const r of rows || []) {
    if (!r || r.on === false) continue;
    const s1 = String(r.s1 ?? '').trim();
    if (r.kind === 'DLZ') {
      out.push(`CMP DLZ ${!s1 || /^SI$/i.test(s1) ? 'S^si' : 'S' + s1}`);
      continue;
    }
    if (!/^\d+$/.test(s1)) continue;
    if (r.kind === 'DLT') { out.push(`CMP DLT S${s1}`); continue; }
    const R = rng(r);
    if (r.kind === 'DS+BT' || r.kind === 'DS') out.push(`CMP DSY ${R}`, `CMP DSX ${R}`);
    if (r.kind === 'DS+BT' || r.kind === 'BT') out.push(`CMP BTY ${R}`, `CMP BTX ${R}`);
    if (out.length && r.note) out[out.length - 1] += `   ! ${r.note}`;
  }
  return out;
}

export default {
  id: 'tolerance',
  title: '公差宏 set_tol.seq',
  summary: 'set_tol_v2 的写法：DEF TOL 自动分组 → 单面公差覆盖 → TLI 读组公差编号后 TSF 缩放 → 补偿器。',
  category: 'tol',
  version: '1.0.0',
  defaultOn: true,
  params: [
    { key: 'file', label: '文件名', type: 'text', default: 'set_tol.seq' },
    {
      key: 'grade', label: '公差等级（选了会填入下面的数）', type: 'select', default: 'normal',
      options: [
        { value: 'normal', label: '普通：光圈 3 / DLN 0.0003 / DLV 0.5%' },
        { value: 'fine', label: '高精：光圈 2 / DLN 0.0001 / DLV 0.1%（蔡司、唯卓那两份）' },
      ],
      fills: GRADES,
    },
    { key: 's1', label: '第一个光学面', type: 'number', default: 1, step: 1 },
    { key: 's2', label: '最后一个光学面', type: 'number', default: 0, step: 1, help: '0 = (NUM S)-1；有保护玻璃/哑面时填实际最后一个光学面' },
    { key: 'fringe', label: '面形光圈 DLF [fringes]', type: 'number', default: 3, step: 0.5 },
    { key: 'irr', label: '不规则度 IRR [fringes]', type: 'number', default: 0.5, step: 0.1 },
    { key: 'index', label: '折射率 DLN', type: 'number', default: 0.0003, step: 0.0001 },
    { key: 'abbe', label: '阿贝数 DLV [分数]', type: 'number', default: 0.005, step: 0.001 },
    { key: 'thkGl', label: '镜片中心厚 DLT [mm]', type: 'number', default: 0.03, step: 0.005 },
    { key: 'thkAir', label: '空气间隔 DLT [mm]', type: 'number', default: 0.02, step: 0.005 },
    { key: 'sagerr', label: '楔角（面型偏）[角秒]', type: 'number', default: 60, step: 5 },
    {
      key: 'tirMode', label: '楔角换算 TIR 用的口径', type: 'select', default: 'global',
      options: [
        { value: 'global', label: '统一直径 ^dia（set_tol_v2 原写法）' },
        { value: 'surf', label: '每个面自己的通光直径 2×MAP' },
      ],
    },
    { key: 'dia', label: '统一通光直径 ^dia [mm]', type: 'number', default: 20, step: 1, showIf: { tirMode: 'global' } },
    { key: 'dec', label: '组偏心 DSX/DSY [mm]', type: 'number', default: 0.03, step: 0.005 },
    { key: 'tilt', label: '组倾斜 BTX/BTY [角分]', type: 'number', default: 3, step: 0.5 },
    { key: 'roll', label: '胶合摆动 RLX/RLY [mm]', type: 'number', default: 0.005, step: 0.005 },
  ],
  emit(p, ctx) {
    const comps = cmpLines(ctx.p('comp').rows);
    if (!comps.length) ctx.warn('公差宏：补偿器表是空的，TOR 将不带补偿器。');
    const perSurf = p.tirMode === 'surf';
    const L = [];
    L.push(
      '! ==========================================================================',
      `! ${p.file || 'set_tol.seq'}  —— CODE V 公差定义（set_tol_v2 写法，codev-macro-kit 生成）`,
      '!   分组交给 DEF TOL 自动完成；组公差数值用 TSF 按 TLI 编号自动覆盖',
      '!',
      `! 用法：  工作目录设到本文件夹，打开镜头后  IN ${(p.file || 'set_tol.seq').replace(/\.seq$/i, '')}`,
      '! 单位：  DIM M（毫米）；倾斜类一律【弧度】',
      '! 补偿器：来自项目的补偿器表（和优化宏降敏项共用）',
      '! ==========================================================================',
      '',
      '! ================== 声明区（必须在所有可执行语句之前）==================',
      'LCL NUM ^s1 ^s2 ^si ^dia',
      'LCL NUM ^t_fringe ^t_irr ^t_index ^t_abbe ^t_thk_gl ^t_thk_air',
      'LCL NUM ^t_sagerr ^t_dec ^t_tilt_m ^t_roll',
      'LCL NUM ^min2rad ^sec2rad',
      'LCL NUM ^tilt_rad ^tir_mm',
      'LCL NUM ^buf ^i ^idx ^val ^sf ^first_tol ^last_tol ^nchg',
      'LCL STR ^ttype ^parse ^t3',
      '',
      '! ==========================================================================',
      '! ★★★★★  用户公差输入修改区 —— 只改这一段  ★★★★★',
      '! ==========================================================================',
      '',
      '! ---- 面号范围 ----',
      `^s1  == ${fmt(p.s1 || 1)}            ! 第一个光学面`,
      `^s2  == ${Number(p.s2) > 0 ? fmt(p.s2) : '(NUM S) - 1'}            ! 最后一个光学面（不含像面）`,
      '',
      '! ---- 单面公差 ----',
      `^t_fringe == ${fmt(p.fringe)}     ! 面形光圈 power        [fringes]`,
      `^t_irr    == ${fmt(p.irr)}     ! 面不规则度 IRR        [fringes]`,
      `^t_index  == ${fmt(p.index)}  ! 折射率 DLN`,
      `^t_abbe   == ${fmt(p.abbe)}   ! 阿贝数 DLV【分数】0.005 = 0.5%`,
      `^t_thk_gl == ${fmt(p.thkGl)}    ! 镜片中心厚度 DLT      [mm]（该面之后为玻璃）`,
      `^t_thk_air == ${fmt(p.thkAir)}   ! 空气间隔厚度 DLT      [mm]（该面之后为空气）`,
      '',
      '! ---- 楔角（角秒 -> TIR/TRX/TRY 边厚差 mm）----',
      `^t_sagerr == ${fmt(p.sagerr)}      ! 加工面型偏            [角秒]`,
      perSurf
        ? '^dia      == 0         ! 不用：每个面按自己的通光直径 2*(MAP Sk) 换算'
        : `^dia      == ${fmt(p.dia)}    ! 通光直径              [mm]`,
      '',
      '! ---- 装配公差（组，由 TSF 自动覆盖）----',
      `^t_dec    == ${fmt(p.dec)}   ! 组偏心 DSX/DSY        [mm]`,
      `^t_tilt_m == ${fmt(p.tilt)}       ! 组倾斜 BTX/BTY        [角分]`,
      `^t_roll   == ${fmt(p.roll)}   ! 胶合摆动 RLX/RLY      [mm]`,
      '',
      '! ==========================================================================',
      '! ★★★★★  修改区结束，以下不用动  ★★★★★',
      '! ==========================================================================',
      '',
      '^min2rad  == 2.90888209E-4',
      '^sec2rad  == 4.84813681E-6',
      '',
      '^si       == (NUM S)',
      '^tilt_rad == ^t_tilt_m * ^min2rad',
      '^tir_mm   == ^t_sagerr * ^sec2rad * ^dia',
      '',
      '! ---- 0. 清场 ----',
      'DEL TOL S1..^si',
      'DEL CMP S1..^si',
      'FRW 546.1',
      '',
      '! ---- 1. CODE V 自动分组生成默认公差 ----',
      'DEF TOL S^s1..^s2',
      '',
      '! ---- 2. 单面类公差：直接按面号覆盖 ----',
      '!  注意：DLF/IRR/DLN/DLV/TIR 在空气面上无效，CODE V 会自动跳过并给 Warning，属正常现象。',
      'DLF S^s1..^s2  ^t_fringe',
      'IRR S^s1..^s2  ^t_irr',
      'DLN S^s1..^s2  ^t_index',
      'DLV S^s1..^s2  ^t_abbe',
    );
    if (perSurf) {
      L.push(
        '! TIR：每个面按自己的通光直径换算 边厚差 = 楔角(弧度) × 2×MAP',
        'FOR ^i ^s1 ^s2',
        '  ^tir_mm == ^t_sagerr * ^sec2rad * 2 * (MAP S^i)',
        '  TIR S^i  ^tir_mm',
        'END FOR',
      );
    } else {
      L.push('TIR S^s1..^s2  ^tir_mm');
    }
    L.push(
      'DLR S^s1..^s2  0.0001     ! 清掉 DEF TOL 自动生成、和 DLF 重复计入的半径公差（不接受 0，给一个可忽略的极小值）',
      'CYD S^s1..^s2  0.0001     ! 清掉 DEF TOL 自动生成的 45° 不规则度',
      'CYN S^s1..^s2  0.0001     ! 清掉 DEF TOL 自动生成的 0° 不规则度',
      '',
      '! ---- 2b. 厚度公差：DLT 按该面之后是玻璃还是空气分别赋值 ----',
      "!  (GLA S#) 返回该面之后的玻璃名；空气面返回空字符串 ''",
      'FOR ^i ^s1 ^s2',
      "  IF (GLA S^i) <> ''",
      '    DLT S^i  ^t_thk_gl',
      '  ELS',
      '    DLT S^i  ^t_thk_air',
      '  END IF',
      'END FOR',
      '',
      '! ---- 3. 组类公差：读 TLI 拿编号 + 类型，用 TSF 缩放 ----',
      'BUF Y',
      'TLI SA ALL',
      'BUF N',
      '',
      '! 找空缓冲区',
      '^buf == 1',
      'WHILE NOT (BUF.EMP B^buf)',
      '  ^buf == ^buf + 1',
      'END WHILE',
      '',
      '! 定位公差列表的首尾行',
      'BUF MOV B0 I1 J1',
      'BUF FND B0 "TOL"',
      '^first_tol == (BUF.I B0) + 2',
      '^last_tol  == (BUF.LST B0)',
      '',
      '! 解析：j1=编号(NUM)  j2=类型+面号(STR)  j3=数值(NUM)',
      '!   列宽依据实际 TLI 输出： 4 位编号 + 空格 + 30 字符类型/面号 + 数值',
      `^parse == " '4d' '30c' 'd.7d'"`,
      'BUF PRS I^first_tol..^last_tol ^parse',
      '',
      'BUF MOV B^buf',
      'BUF COP B0 I^first_tol..^last_tol',
      'BUF DEL B0',
      '',
      'OUT Y',
      'WRI " "',
      'WRI "   ---- 组公差 TSF 缩放 ----"',
      'WRI "   编号   类型        原值        新值      系数"',
      'OUT N',
      '',
      '^nchg == 0',
      'FOR ^i 1 (BUF.LST B^buf)',
      '  ^sf == 0',
      '',
      '  IF (BUF.TYP B^buf I^i J1) = "NUM" AND (BUF.TYP B^buf I^i J3) = "NUM"',
      '    ^idx   == (BUF.NUM B^buf I^i J1)',
      '    ^ttype == (BUF.STR B^buf I^i J2)',
      '    ^val   == (BUF.NUM B^buf I^i J3)',
      '    ^t3    == SUBSTR(^ttype,1,3)',
      '',
      '    IF ^val <> 0',
      '      IF ^t3 = "BTX" OR ^t3 = "BTY"',
      '        ^sf == ^tilt_rad / ^val',
      '      END IF',
      '      IF ^t3 = "DSX" OR ^t3 = "DSY"',
      '        ^sf == ^t_dec / ^val',
      '      END IF',
      '      IF ^t3 = "RLX" OR ^t3 = "RLY"',
      '        ^sf == ^t_roll / ^val',
      '      END IF',
      '    END IF',
      '',
      '    IF ^sf > 0',
      '      TSF T^idx ^sf',
      '      ^nchg == ^nchg + 1',
      '      OUT Y',
      `      WRI Q"   '4d'   '3c'   '10.7d'  '10.7d'  '8.4d'" &`,
      '          ^idx ^t3 ^val (^val*^sf) ^sf',
      '      OUT N',
      '    END IF',
      '  END IF',
      'END FOR',
      '',
      'BUF DEL B^buf',
      '',
      'OUT Y',
      'WRI " "',
      `WRI Q"   共修改 '3d' 条组公差。" ^nchg`,
      'WRI " "',
      '',
      '! ---- 4. 补偿器（来自项目补偿器表）----',
      ...(comps.length ? comps : ['! （补偿器表为空）']),
      '',
      'WRI "   公差定义完成，下面是最终列表："',
      'TLI',
      'TLI CMP',
    );
    return { files: { [p.file || 'set_tol.seq']: L } };
  },
};
