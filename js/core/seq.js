// seq.js — 写 CODE V .seq 文本用的小工具（浏览器和 Node 都能用，不碰 DOM）

export const CRLF = '\r\n';

/** 数字转 CODE V 能读的字符串：去掉浮点尾巴，指数写成 E。字符串原样（trim）。 */
export function fmt(v) {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return '0';
    const s = String(Number(v.toPrecision(12)));
    return s.replace('e', 'E');
  }
  return String(v ?? '').trim();
}

/** 是否为合法数字（字符串或数字） */
export function isNum(v) {
  if (typeof v === 'number') return Number.isFinite(v);
  return /^\s*[-+]?(\d+\.?\d*|\.\d+)([eEdD][-+]?\d+)?\s*$/.test(String(v ?? ''));
}

/** 生成一个 "! ====" 框住的注释块 */
export function box(lines, width = 69) {
  const bar = '! ' + '='.repeat(width);
  return [bar, ...lines.map((l) => (l ? '!  ' + l : '!')), bar];
}

/** 一行注释（多行字符串按行拆） */
export function comment(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .map((l) => (l.trim() ? '! ' + l : '!'));
}

/** 文本 → 行数组（去掉末尾空行），用于用户粘贴的代码块 */
export function linesOf(text) {
  const a = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  while (a.length && !a[a.length - 1].trim()) a.pop();
  return a;
}

/**
 * 解析一条声明 "GBL NUM ^A ^B(20)" → { scope:'GBL', type:'NUM', names:['^A','^B(20)'] }
 * 也接受对象形式 { scope, type, names }。
 */
export function parseDecl(d) {
  if (typeof d !== 'string') return d;
  const t = d.trim().split(/\s+/);
  const scope = (t[0] || '').toUpperCase();
  const type = (t[1] || '').toUpperCase();
  if (!['GBL', 'LCL'].includes(scope) || !['NUM', 'STR'].includes(type)) {
    throw new Error('声明格式不对：' + d);
  }
  return { scope, type, names: t.slice(2) };
}

/** "^B(20)" → "^B"（大写，用于去重比较） */
export function baseName(n) {
  return n.replace(/\(.*$/, '').toUpperCase();
}

/** 把一组变量名按每行 maxPerLine 个写成声明行 */
export function declLines(scope, type, names, maxPerLine = 8) {
  const out = [];
  for (let i = 0; i < names.length; i += maxPerLine) {
    out.push(`${scope} ${type} ${names.slice(i, i + maxPerLine).join(' ')}`);
  }
  return out;
}

/** 解析面号列表文本 "3 7, 10 S12" → [3,7,10,12] */
export function parseSurfList(text) {
  return String(text ?? '')
    .split(/[\s,;，、]+/)
    .map((s) => s.replace(/^S/i, ''))
    .filter((s) => /^\d+$/.test(s))
    .map(Number);
}

/** 文件名只允许 ASCII 字母数字 _ - .（CODE V 对中文/空格路径处理不好） */
export function isAsciiName(s) {
  return /^[A-Za-z0-9_\-.]+$/.test(String(s ?? ''));
}

/** 名字里的变量占位 {name} {ver} 替换 */
export function fillPattern(pat, vars) {
  return String(pat).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}
