// generator.js — 把项目配置（project.json）组装成项目文件夹里的全部文件。纯函数，不碰 DOM / 文件系统。
//
//   build(config, libs, { date }) → { files: [{ name, text }], macroFile, warnings, errors, resolved }
//     config : 项目配置（见 newConfig），缺的参数自动用模块默认值补齐
//     libs   : { 'UNIFORMEXDEF.SEQ': '...文本...', ... }  lib/ 目录里的函数库文件
//
// 宏的结构固定为 5 个区：声明 → 设置 → AUT 之前 → AUT（约束 + 控制）→ GO 之后。
// 每个模块的代码块前有一行 "! ---- [模块id] 标题 ----" 标记，agent 靠它定位。

import { MODULES, getModule } from '../modules/index.js';
import { CRLF, box, parseDecl, baseName, declLines, isAsciiName, fillPattern } from './seq.js';
import { lintSeq } from './lint.js';
import { projectReadme, projectAgents, projectClaude } from './docs.js';

export const KIT_VERSION = '0.1.0';
export const SCHEMA = 1;
export const DEFAULT_MACRO_PATTERN = '{name}_opt';
export const HISTORY_DIR = 'history';
// head / tail：紧挨着包在 AUT … GO 外面的行（比如让 AUT 跑两段的循环头、循环尾）；没有模块用到时宏和以前逐字相同
export const SLOTS = ['decl', 'settings', 'pre', 'head', 'aut', 'control', 'tail', 'post'];

const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/** 模块参数默认值 */
export function defaultsOf(mod) {
  const p = {};
  for (const prm of mod.params || []) p[prm.key] = clone(prm.default);
  return p;
}

/** 今天的日期 YYYY-MM-DD（本地时间） */
export function today(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

/** 本地时间戳 YYYYMMDD_HHMMSS（用于 history/ 归档防重名） */
export function timeStamp(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`;
}

/**
 * 为即将被覆盖的旧宏和 project.json 计算 history/ 下的唯一归档文件名（纯函数，不覆盖已有归档）。
 *   macroFile       : 例如 'P85_opt.seq' 或 'P85_opt_v1.seq'
 *   diskVersion     : 磁盘上旧版 project.json 里的版本号（缺省为 null）
 *   existingLower   : Set<string> 或 Map<string, any>，history/ 中已有文件的小写名集合
 *   stamp           : 可选时间戳字符串（默认当前时间）
 * 返回 { seqName, jsonName }
 */
export function archiveNames(macroFile, diskVersion, existingLower = new Set(), stamp = timeStamp()) {
  const has = (name) => (existingLower instanceof Map ? existingLower.has(name.toLowerCase()) : existingLower.has(name.toLowerCase()));
  const ext = /\.seq$/i.test(macroFile) ? macroFile.slice(-4) : '.seq';
  const stem = macroFile.replace(/\.seq$/i, '');
  const hasVer = Number.isInteger(Number(diskVersion)) && Number(diskVersion) >= 0 && diskVersion !== '' && diskVersion !== null && diskVersion !== undefined;
  const vTag = hasVer ? `_v${Number(diskVersion)}` : '';
  const seqBase = vTag && !stem.toLowerCase().endsWith(vTag.toLowerCase()) ? `${stem}${vTag}` : stem;
  const jsonBase = vTag ? `project${vTag}` : 'project';

  // 首选干净名（如 P85_opt_v1.seq + project_v1.json）；若已存在，再加时间戳（若同秒碰撞则加 _2, _3 ...）
  const candidates = (suffix) => ({
    seqName: `${seqBase}${suffix}${ext}`,
    jsonName: `${jsonBase}${suffix}.json`,
  });
  let pick = vTag ? candidates('') : candidates(`_${stamp}`);
  if (has(pick.seqName) || has(pick.jsonName)) {
    pick = candidates(`_${stamp}`);
    let k = 2;
    while (has(pick.seqName) || has(pick.jsonName)) {
      pick = candidates(`_${stamp}_${k}`);
      k++;
    }
  }
  return pick;
}

/** 新项目配置。overrides.modules[id] = { on, p } 只写和默认值不同的部分即可。 */
export function newConfig(overrides = {}) {
  const date = overrides.date || today();
  const cfg = {
    schema: SCHEMA,
    kit: KIT_VERSION,
    project: {
      name: 'NEWLENS',
      title: '',
      version: 1,
      macroPattern: DEFAULT_MACRO_PATTERN,
      lens: '',
      notes: '',
      created: date,
      preset: 'e11',
      ...(overrides.project || {}),
    },
    modules: {},
    history: overrides.history || [{ ver: 1, date, note: '初始版本' }],
  };
  for (const m of MODULES) {
    const o = (overrides.modules || {})[m.id] || {};
    cfg.modules[m.id] = {
      on: o.on ?? (m.alwaysOn ? true : m.auto ? false : !!m.defaultOn),
      p: { ...defaultsOf(m), ...clone(o.p || {}) },
    };
  }
  return cfg;
}

/** 补齐默认值、处理 alwaysOn / requires / auto，返回 { cfg, on:{id:bool}, why:{id:'被 xx 需要'} } */
export function resolve(config) {
  const cfg = clone(config) || {};
  cfg.project = { ...newConfig().project, ...(cfg.project || {}) };
  cfg.modules = cfg.modules || {};
  const on = {};
  const why = {};
  for (const m of MODULES) {
    const e = cfg.modules[m.id] || {};
    cfg.modules[m.id] = { on: e.on, p: { ...defaultsOf(m), ...(e.p || {}) } };
    on[m.id] = m.alwaysOn ? true : m.auto ? false : e.on ?? !!m.defaultOn;
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const m of MODULES) {
      if (!on[m.id]) continue;
      const req = typeof m.requires === 'function' ? m.requires(cfg.modules[m.id].p, cfg) : m.requires || [];
      for (const r of req) {
        if (!on[r]) {
          on[r] = true;
          why[r] = `被「${m.title}」需要，自动打开`;
          changed = true;
        }
      }
    }
  }
  for (const m of MODULES) cfg.modules[m.id].on = on[m.id];
  return { cfg, on, why };
}

/** 宏文件名（不含扩展名） */
export function macroStem(project) {
  return fillPattern(project.macroPattern || DEFAULT_MACRO_PATTERN, { name: project.name, ver: project.version });
}

export function build(config, libs = {}, opts = {}) {
  const date = opts.date || today();
  const { cfg, on, why } = resolve(config);
  const warnings = [];
  const errors = [];
  const P = cfg.project;
  const lensP = cfg.modules.lens.p;

  if (!isAsciiName(P.name)) errors.push(`项目名「${P.name}」只能用英文字母、数字、_ - .（CODE V 优化目录不能有中文）`);
  const stem = macroStem(P);
  const macroFile = stem + '.seq';
  if (!isAsciiName(macroFile)) errors.push(`宏文件名「${macroFile}」只能用英文字母、数字、_ - .`);

  const ctx = {
    cv: String(lensP.cv || '2026'),
    zoom: Number(lensP.zoom) || 1,
    get Z() { return 'Z' + this.zoom; },
    project: P,
    kit: KIT_VERSION,
    on: (id) => !!on[id],
    p: (id) => cfg.modules[id]?.p || {},
    warn: (msg) => warnings.push(msg),
    error: (msg) => errors.push(msg),
  };

  // ---- 逐模块生成 ----
  const blocks = Object.fromEntries(SLOTS.map((s) => [s, []]));
  const extraFiles = {};
  const libSet = [];
  const used = [];
  for (const m of MODULES) {
    if (!on[m.id]) continue;
    const p = cfg.modules[m.id].p;
    let out;
    try {
      out = m.emit(p, ctx) || {};
    } catch (e) {
      errors.push(`模块「${m.title}」生成出错：${e.message}`);
      continue;
    }
    used.push(m);
    const ml = typeof m.libs === 'function' ? m.libs(p, ctx) : m.libs || [];
    for (const f of ml) if (!libSet.includes(f)) libSet.push(f);
    for (const s of SLOTS) {
      const lines = out[s] || [];
      if (lines.length) blocks[s].push({ m, lines });
    }
    for (const [name, lines] of Object.entries(out.files || {})) {
      if (!isAsciiName(name)) errors.push(`文件名「${name}」只能用英文字母、数字、_ - .`);
      extraFiles[name] = Array.isArray(lines) ? lines : String(lines).split(/\r?\n/);
    }
  }

  // ---- 合并声明 ----
  const decls = new Map(); // base → { scope, type, name, from }
  for (const { m, lines } of blocks.decl) {
    for (const d of lines) {
      if (typeof d === 'string' && (!d.trim() || d.trim().startsWith('!'))) continue;
      let dd;
      try {
        dd = parseDecl(d);
      } catch (e) {
        errors.push(`模块「${m.title}」：${e.message}`);
        continue;
      }
      for (const n of dd.names) {
        const b = baseName(n);
        const prev = decls.get(b);
        if (!prev) decls.set(b, { scope: dd.scope, type: dd.type, name: n, from: m.id });
        else if (prev.scope !== dd.scope || prev.type !== dd.type) {
          errors.push(`变量 ${n} 在「${prev.from}」里是 ${prev.scope} ${prev.type}，在「${m.id}」里是 ${dd.scope} ${dd.type}`);
        }
      }
    }
  }
  const declOut = [];
  for (const [scope, type] of [['LCL', 'NUM'], ['LCL', 'STR'], ['GBL', 'NUM'], ['GBL', 'STR']]) {
    const names = [...decls.values()].filter((d) => d.scope === scope && d.type === type).map((d) => d.name);
    declOut.push(...declLines(scope, type, names));
  }

  // ---- 文件头 ----
  const hist = (cfg.history || []).filter((h) => Number(h.ver) === Number(P.version));
  const note = hist.length ? hist[hist.length - 1].note : '';
  const desc = used
    .filter((m) => !['lens', 'comp', 'aut_control', 'custom', 'tolerance', 'desens_common', 'aspheres'].includes(m.id))
    .map((m) => '  - ' + (m.describe ? m.describe(cfg.modules[m.id].p, ctx) : m.title));
  const libNote = libSet.length ? libSet.join('  ') : '（无）';
  const head = box([
    `${macroFile}   ——  ${P.title || P.name} 优化宏`,
    `项目 ${P.name}   版本 v${P.version}   生成 ${date}   codev-macro-kit ${KIT_VERSION}   目标 CODE V ${ctx.cv}`,
    P.lens ? `起点镜头：${P.lens}` : null,
    note ? `本版说明：${note}` : null,
    '',
    '内容：',
    ...desc,
    `需要同目录：${libNote}`,
    `用法：CODE V 工作目录设到本文件夹 → 打开镜头、设好变量 → IN ${stem}`,
    '',
    '"! ---- [模块] 标题 ----" 是分块标记，生成器和 agent 靠它定位，手改时请保留。',
    '要长期保留的手改写进生成器的「手写代码」（存在 project.json），否则重新生成会丢。',
  ].filter((l) => l !== null));

  const sec = (t) => ['', `! ======================== ${t} ========================`];
  const tag = (m) => `! ---- [${m.id}] ${m.title} ----`;
  const emitBlocks = (list, opt = {}) => {
    const out = [];
    for (const { m, lines } of list) {
      if (!opt.noTag) out.push(tag(m));
      out.push(...lines, '');
    }
    return out;
  };

  const L = [...head];
  L.push(...sec('1. 声明区（必须在所有可执行语句之前）'), ...declOut);
  const customDecl = blocks.decl.find((b) => b.m.id === 'custom');
  if (customDecl) L.push('! ---- [custom] 手写声明 ----', ...customDecl.lines.filter((l) => typeof l === 'string' && l.trim().startsWith('!')));
  L.push(...sec('2. 设置区 USER SETTINGS'), ...emitBlocks(blocks.settings));
  L.push(...sec('3. AUT 之前'), ...emitBlocks(blocks.pre));
  L.push(...sec('4. AUT 优化'), ...emitBlocks(blocks.head), 'AUT', '', ...emitBlocks(blocks.aut));
  L.push(...emitBlocks(blocks.control), 'GO');
  if (blocks.tail.length) L.push('', ...emitBlocks(blocks.tail));
  if (blocks.post.length) L.push(...sec('5. GO 之后'), ...emitBlocks(blocks.post));
  while (L.length && !L[L.length - 1].trim()) L.pop();
  // 连续空行压成一行
  const LL = L.filter((l, i) => l.trim() || (i > 0 && L[i - 1].trim()));

  const macroText = LL.join(CRLF) + CRLF;

  // ---- 文件列表 ----
  const files = [{ name: macroFile, text: macroText, kind: 'macro' }];
  for (const [name, lines] of Object.entries(extraFiles)) {
    files.push({ name, text: lines.join(CRLF) + CRLF, kind: 'seq' });
  }
  for (const f of libSet) {
    if (libs[f] == null) {
      errors.push(`函数库文件 ${f} 没找到（lib/ 目录）`);
      continue;
    }
    files.push({ name: f, text: String(libs[f]).replace(/\r?\n/g, CRLF), kind: 'lib' });
  }

  // ---- 静态检查 ----
  const names = files.map((f) => f.name);
  for (const f of files.filter((x) => x.kind !== 'lib')) {
    const r = lintSeq(f.text, { cv: ctx.cv, files: names, file: f.name });
    errors.push(...r.errors);
    warnings.push(...r.warnings);
  }

  // ---- project.json / 文档 ----
  const saved = clone(cfg);
  saved.kit = KIT_VERSION;
  saved.schema = SCHEMA;
  const info = { cfg: saved, macroFile, stem, libs: libSet, files: names, date, used, ctx, why };
  files.push({ name: 'project.json', text: JSON.stringify(saved, null, 2) + '\n', kind: 'json' });
  files.push({ name: 'README.md', text: projectReadme(info), kind: 'doc' });
  files.push({ name: 'AGENTS.md', text: projectAgents(info), kind: 'doc' });
  files.push({ name: 'CLAUDE.md', text: projectClaude(info), kind: 'doc' });

  return { files, macroFile, warnings: [...new Set(warnings)], errors: [...new Set(errors)], resolved: { cfg, on, why } };
}

export { MODULES, getModule };
