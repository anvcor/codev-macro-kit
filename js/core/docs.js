// docs.js — 生成项目文件夹里的 README.md / AGENTS.md / CLAUDE.md

const KIT_URL = 'https://github.com/anvcor/codev-macro-kit';

export function projectReadme(info) {
  const { cfg, macroFile, stem, libs, date, used, ctx } = info;
  const P = cfg.project;
  const lines = [];
  lines.push(`# ${P.name}${P.title ? ' — ' + P.title : ''}`, '');
  lines.push(`- 创建：${P.created || date}　当前宏版本：v${P.version}（${macroFile}）　目标 CODE V ${ctx.cv}`);
  if (P.lens) lines.push(`- 起点镜头：${P.lens}`);
  if (P.notes) lines.push('', P.notes);
  lines.push('', '## 怎么用', '');
  lines.push(
    '1. CODE V 工作目录设到本文件夹（路径和文件名只用英文、数字、`_ - .`）。',
    '2. 打开镜头，设好变量（宏不设变量）。',
    `3. 命令行输入 \`IN ${stem}\`。`,
    '4. 优化完 `SAV` 存成下一个镜头版本（E1 → E2 …），在下面的版本记录里写一句。',
    '',
    '改约束：把 `project.json` 拖回生成器网页，改完点「写入文件夹」即可升版并自动把旧版宏和 `project.json` 归档到 `history/`，主宏文件名不变，CODE V 不用重新拖入。',
    '一次性的小改可以直接改宏；要长期保留的写进生成器的「手写代码」模块。',
  );
  lines.push('', '## 宏里有什么', '');
  for (const m of used) {
    if (['lens', 'comp', 'custom'].includes(m.id)) continue;
    lines.push(`- **${m.title}** \`[${m.id}]\` — ${m.summary}`);
  }
  lines.push('', '## 文件', '');
  lines.push(`- \`${macroFile}\` 优化宏`);
  for (const f of info.files) {
    if (f === macroFile || libs.includes(f)) continue;
    if (/\.seq$/i.test(f)) lines.push(`- \`${f}\` 公差宏 / 其他宏`);
  }
  if (libs.length) lines.push(`- 函数库（优化宏用相对路径 IN，必须和宏在同一文件夹）：${libs.map((f) => '`' + f + '`').join(' ')}`);
  lines.push('- `project.json` 生成参数（拖回网页可以继续编辑、升级）', '- `history/` 历次升级/覆盖前自动归档的旧版宏与 `project.json`（拖回任意旧 json 可恢复该版参数）', '- `AGENTS.md` / `CLAUDE.md` 给 AI 助手看的约定');
  lines.push('', '## 版本记录', '', '| 版本 | 日期 | 说明 |', '|---|---|---|');
  for (const h of cfg.history || []) lines.push(`| v${h.ver} | ${h.date || ''} | ${String(h.note || '').replace(/\|/g, '/')} |`);
  lines.push('', '## 镜头版本', '', '| 镜头 | 由哪个宏得到 | 说明 |', '|---|---|---|', '|  |  |  |', '');
  return lines.join('\n');
}

export function projectAgents(info) {
  const { cfg, macroFile, stem, libs } = info;
  return `# AGENTS.md — ${cfg.project.name}（CODE V 镜头设计项目）

这个文件夹由 codev-macro-kit 生成（${KIT_URL}）。改宏之前先读完本文件。

## 规矩

1. **用户自己跑优化。** 只写 / 改宏，不写批量优化脚本，不替用户跑 AUT / TOR 做实验。
   允许的检查：在副本上跑 1 个循环确认宏能加载（工具：codev-macro-kit 仓库里的 \`tools/cv_check.py\`）。
2. **不丢旧版本。** 默认主宏保持固定文件名（\`${macroFile}\`，CODE V 无需重拖），每次升版或覆盖前先把旧宏和 \`project.json\` 归档到 \`history/\`；若使用带版本号格式（\`{name}_opt_v{ver}\`）则按版本号递增另存；README 的版本记录加一行。
3. **路径和文件名只用 ASCII**（CODE V 对中文/空格路径处理不好）；带引号的路径里，反斜杠后不要跟 a b f n r t v。
4. 文本 UTF-8、CRLF 换行。

## 宏的结构（${macroFile}）

固定 5 个区，顺序不能乱：

| 区 | 内容 |
|---|---|
| 1. 声明区 | 所有 \`LCL\` / \`GBL\`。CODE V 要求声明在任何可执行语句之前。 |
| 2. 设置区 | 所有可调的数（权重、上限、开关），\`^变量 == 值\`。 |
| 3. AUT 之前 | \`IN\` 函数库、自动识别非球面、打印诊断。 |
| 4. AUT 优化 | \`AUT\` → 各模块约束 → 控制段（INT/MXC/MNC/…/GLA）→ \`GO\`。 |
| 5. GO 之后 | 可选 TOR、优化后诊断。 |

每块前面有 \`! ---- [模块id] 标题 ----\` 标记。改哪个模块就只动它那一块；新加的东西放进 \`[custom]\` 块，
或者（更好）告诉用户写进生成器的「手写代码」，这样重新生成不会丢。

## CODE V 宏的坑（都踩过）

- 用户定义约束 \`@X == …\` 里只能用 GBL 变量；用 LCL 会出错。
- \`@X = 0\` 不带 \`WTC\` 是**硬等式**，会被精确求解；惩罚项一定要 \`WTC\`。贡献 = (WTC × 1000 × 值)²。
- \`FCT\` 定义是预编译的、\`DRO FCT\` 是运行时的，不能写在同一个文件里：入口文件（如 \`NOINFLDEF.SEQ\`）先 DRO 再 IN 定义文件。
- 输出数组型函数（SDERIVF、MTF_1FLD）直接在 UDC 里用时要 \`DSP\` 驱动、且每个约束用自己的 GBL 数组；
  封装进 FCT 里返回值就不需要（\`@NOINFL\` 就是这样）。
- 不要写死 F10 / W3 / 面号上限：用 \`F^FMAX\`、\`W^WREF\`、\`(NUM S)-1\`。
- CODE V 11.5 没有 \`IND … ABS\`、\`DOR\`、\`GDP\`（编译期报错）；AUT 里的 \`SNA\` 约束能识别但算不出（-9999 → Invalid data 中止），宏里已按 \`(CVV)\` 自动跳过。2026 版的 .len 11.5 打不开。
- 用户的经验：SNS 用"标准差"统计（\`@SENS_EX\`，权重 0.035~0.06）；SN2 和 SNS 求和会让胶合组厚度公差变敏感。
- 不反曲 = 口径内局部曲率和顶点 R 同向（\`@NOINFL\`：(d²z/dy²)/c > 0）。不要把边缘 d²z/dy² 约束成 0（会把面掰平）。

## 函数库

${libs.length ? libs.map((f) => `- \`${f}\``).join('\n') : '（本项目没用到）'}

函数说明写在各 \`*_DEF.SEQ\` 文件头。改函数库 = 改了所有用它的宏，先和用户确认。
`;
}

export function projectClaude() {
  return '@AGENTS.md\n';
}
