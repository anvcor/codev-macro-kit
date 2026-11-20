// lint.js — 生成后的 .seq 静态检查（模仿 CODE V 编译期会报的错，跑 CODE V 之前先挡一遍）
//
//   lintSeq(text, { cv: '2026'|'11.5', files: [输出文件名], file }) → { errors: [], warnings: [] }
//
// 查的东西（括号里是 CODE V 11.5 的原话，见 tools/cv_check.py 文件头）：
//   - IF / FOR / WHILE 和 END 配对                ("End of file encountered before END IF.")
//   - 声明写在可执行语句之后                      ("Definitions are only allowed before any executable statement")
//   - 用了没声明的 ^变量                           ("Undefined variable encountered within expression")
//   - 用户定义约束 @X == ... 里用了 LCL 变量        （UDC 里只能用 GBL）
//   - IN 的文件不在输出文件里                      ("Unable to open requested file")
//   - 目标 11.5 时出现 2026 才有的写法：IND … ABS、SNA 约束/数据库项、DOR、GDP
//   - 没替换掉的 {占位符}、超长行

function stripComment(line) {
  let q = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === q) q = null;
    } else if (c === '"' || c === "'") q = c;
    else if (c === '!') return line.slice(0, i);
  }
  return line;
}

function stripStrings(s) {
  return s.replace(/"[^"]*"/g, '""').replace(/'[^']*'/g, "''");
}

export function lintSeq(text, opts = {}) {
  const errors = [];
  const warnings = [];
  const where = (i) => `${opts.file || ''} 第 ${i + 1} 行`;
  const lines = String(text).split(/\r?\n/);
  const stack = [];
  const declared = new Map(); // base → scope
  let firstExec = -1;

  // 先收集全部声明（声明区在最前，但手写块里也可能有）
  lines.forEach((raw) => {
    const t = stripComment(raw).trim();
    const m = /^(GBL|LCL)\s+(NUM|STR)\s+(.+)$/i.exec(t);
    if (m) for (const n of m[3].trim().split(/\s+/)) declared.set(n.replace(/\(.*$/, '').toUpperCase(), m[1].toUpperCase());
  });

  lines.forEach((raw, i) => {
    let t = stripComment(raw).trim();
    if (!t) return;
    // 续行符 & 的行只做粗略处理
    const up = t.toUpperCase();
    const w0 = up.split(/\s+/)[0];

    if (raw.length > 250) warnings.push(`${where(i)}：行太长（${raw.length} 字符）`);
    if (/\{\w+\}/.test(t)) errors.push(`${where(i)}：有没替换的占位符 ${t.match(/\{\w+\}/)[0]}`);

    // 声明顺序
    if (w0 === 'GBL' || w0 === 'LCL') {
      if (firstExec >= 0) errors.push(`${where(i)}：声明写在了可执行语句之后（第 ${firstExec + 1} 行起已是可执行语句）`);
    } else if (firstExec < 0) firstExec = i;

    // 块配对
    if (/^IF\b/.test(up)) stack.push({ k: 'IF', i });
    else if (/^FOR\b/.test(up)) stack.push({ k: 'FOR', i });
    else if (/^WHILE\b/.test(up)) stack.push({ k: 'WHILE', i });
    else if (/^END\s+(IF|FOR|WHILE)\b/.test(up)) {
      const k = up.match(/^END\s+(IF|FOR|WHILE)/)[1];
      const top = stack.pop();
      if (!top) errors.push(`${where(i)}：多了一个 END ${k}`);
      else if (top.k !== k) errors.push(`${where(i)}：END ${k} 对上的是第 ${top.i + 1} 行的 ${top.k}`);
    } else if (/^(ELS|ELSE)\b/.test(up)) {
      if (!stack.length || stack[stack.length - 1].k !== 'IF') errors.push(`${where(i)}：ELS 不在 IF 块里`);
    }

    // 变量
    const body = stripStrings(t);
    const vars = body.match(/\^[A-Za-z_]\w*/g) || [];
    for (const v of vars) {
      if (!declared.has(v.toUpperCase())) warnings.push(`${where(i)}：变量 ${v} 没有声明`);
    }
    const udc = /^@\w+\s*==\s*(.+)$/.exec(body);
    if (udc) {
      for (const v of udc[1].match(/\^[A-Za-z_]\w*/g) || []) {
        if (declared.get(v.toUpperCase()) === 'LCL') errors.push(`${where(i)}：用户定义约束里用了 LCL 变量 ${v}（只能用 GBL）`);
      }
    }

    // IN 文件
    const inm = /^IN\s+"?([^"\s;]+)"?/i.exec(t);
    if (inm && opts.files) {
      let f = inm[1].replace(/^.*[\\/]/, '');
      if (!/\.\w+$/.test(f)) f += '.seq';
      if (!opts.files.some((x) => x.toLowerCase() === f.toLowerCase())) {
        errors.push(`${where(i)}：IN ${inm[1]} —— 输出文件里没有 ${f}`);
      }
    }

    // 11.5 兼容
    if (opts.cv === '11.5') {
      if (/\bIND\s+S\S*(\s+Z\S+)?(\s+W\S+)?\s+ABS\b/i.test(body)) errors.push(`${where(i)}：IND … ABS 是 2026 才有的写法，11.5 会整个宏编译失败`);
      if (/^SNA\s+S/i.test(t) || /\(SNA\s+S/i.test(body)) errors.push(`${where(i)}：11.5 能识别 SNA 但算不出（值 -9999），AUT 求导时 Invalid data 中止`);
      if (/^(DOR|GDP)\b/i.test(t)) errors.push(`${where(i)}：${w0} 是 2026 才有的命令`);
    }
  });

  for (const s of stack) errors.push(`${where(s.i)}：${s.k} 没有对应的 END ${s.k}`);
  return { errors, warnings: [...new Set(warnings)] };
}
