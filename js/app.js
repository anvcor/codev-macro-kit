// app.js — 页面入口：状态、重新生成、顶栏按钮（新建 / 打开 / 写入文件夹 / 下载 zip）、拖放、自动保存。
//
// 界面里没有任何 CODE V 知识：模块卡片由 js/modules/* 的 params 自动生成（ui/form.js），
// 生成全部交给 core/generator.js 的 build()。加新模块不用改这里。
import { newConfig, resolve, build, macroStem, defaultsOf, today, KIT_VERSION, DEFAULT_MACRO_PATTERN, HISTORY_DIR, archiveNames } from './core/generator.js';
import { PRESETS, presetConfig } from './core/presets.js';
import { getModule } from './modules/index.js';
import { h, fill, clone } from './ui/dom.js';
import { modal, alertBox, confirmBox, promptBox, toast, modalOpen } from './ui/dialog.js';
import { createProjectCard, NAME_RE, NAME_ERR } from './ui/project.js';
import { createModuleList } from './ui/form.js';
import { createPreview } from './ui/preview.js';
import * as io from './ui/fileio.js';

// lib/ 里的函数库文件（GitHub Pages 没有目录列表，所以写死；加了新库文件要加到这里）
const LIB_FILES = [
  'UNIFORMEXDEF.SEQ', 'UNIFORM_EX_DEF.SEQ', 'SENSEXDEF.SEQ', 'SENS_EX_DEF.SEQ', 'NOINFLDEF.SEQ', 'NOINFL_DEF.SEQ',
  'TOLT3DEF.SEQ', 'TOL_T3_DEF.SEQ', 'TOL_T3_SETUP.SEQ', 'TOL_T3_REPORT.SEQ',
  'SPHCHRDEF.SEQ', 'SPHCHR_DEF.SEQ', 'SPHCHR_REPORT.SEQ',
  'TOLGLDEF.SEQ', 'TOL_GL_DEF.SEQ', 'TOL_GL_SETUP.SEQ', 'TOL_GL_REPORT.SEQ',
  'TOLDTDEF.SEQ', 'TOL_DT_DEF.SEQ', 'TOL_DT_SETUP.SEQ', 'TOL_DT_REPORT.SEQ',
  'LATCOLOR_ALL.SEQ',
  'LATCDEF.SEQ', 'LATC_DEF.SEQ', 'LATC_REPORT.SEQ',
];
const LS_CFG = 'cvkit.current'; // 当前配置（自动保存）
const LS_UI = 'cvkit.ui'; // 界面状态：展开了哪些卡片
const DEBOUNCE_MS = 150;

const $ = (id) => document.getElementById(id);

/* ---------------- 状态 ---------------- */

const state = {
  cfg: null, // 当前配置（用户编辑的原始值；模块 on = 用户的开关）
  libs: {}, // { 'UNIFORMEXDEF.SEQ': 文本 }
  result: null, // 最近一次 build() 的结果
  dir: null, // 打开的项目文件夹句柄（FileSystemDirectoryHandle）
  dirFiles: null, // 该文件夹里现有文件：Map(小写名 → 实际名)
};

function lsGet(k) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function lsSet(k, v) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* 隐私模式 / 存储满：自动保存只是方便，失败就算了 */
  }
}

const ui = (() => {
  let o = {};
  try {
    o = JSON.parse(lsGet(LS_UI) || '{}') || {};
  } catch {
    o = {};
  }
  return { open: new Set(Array.isArray(o.open) ? o.open : ['constraints']) };
})();
const saveUi = () => lsSet(LS_UI, JSON.stringify({ open: [...ui.open] }));
const saveCfg = () => lsSet(LS_CFG, JSON.stringify(state.cfg));

/** project.json（或自动保存的配置）→ 完整配置：不认识的模块丢掉，缺的参数用默认值 */
function normalize(raw) {
  const project = { ...(raw.project || {}) };
  if (project.version !== undefined) project.version = Number(project.version) || 1;
  const modules = {};
  for (const [id, e] of Object.entries(raw.modules || {})) {
    if (getModule(id) && e && typeof e === 'object') modules[id] = clone(e);
  }
  return newConfig({ project, modules, history: Array.isArray(raw.history) ? clone(raw.history) : undefined });
}

/* ---------------- 生成 ---------------- */

let timer = 0;

/** 任何输入改动后调用：自动保存 + 防抖重新生成 */
function changed() {
  saveCfg();
  clearTimeout(timer);
  timer = setTimeout(() => regen(true), DEBOUNCE_MS);
}

/** 立即重新生成并刷新界面；fromEdit = 用户编辑触发（预览标出变化的行） */
function regen(fromEdit = false) {
  clearTimeout(timer);
  let r;
  try {
    r = build(state.cfg, state.libs);
  } catch (e) {
    console.error(e);
    let resolved = { on: {}, why: {} };
    try {
      resolved = resolve(state.cfg);
    } catch {
      /* ignore */
    }
    r = { files: [], macroFile: '', warnings: [], errors: ['生成器内部错误：' + (e?.message || e)], resolved };
  }
  state.result = r;
  saveCfg();
  preview.update(r, { fromEdit });
  mods.refresh(r.resolved);
  project.refreshLive();
  updateStatus();
  return r;
}

/** 给模块 describe(p, ctx) 用的 ctx（和生成器里的 ctx 同样的接口，只读） */
function describeCtx() {
  const r = state.result?.resolved;
  const cfg = r?.cfg || state.cfg;
  const lensP = cfg.modules?.lens?.p || {};
  const zoom = Number(lensP.zoom) || 1;
  return {
    cv: String(lensP.cv || '2026'),
    zoom,
    Z: 'Z' + zoom,
    project: cfg.project,
    kit: KIT_VERSION,
    on: (id) => !!r?.on?.[id],
    p: (id) => cfg.modules?.[id]?.p || {},
    warn() {},
    error() {},
  };
}

function updateStatus() {
  const r = state.result;
  const ne = r.errors.length;
  const nw = r.warnings.length;
  fill(
    $('status'),
    h('span', { class: 'mono st-file', title: '当前版本的优化宏' }, r.macroFile || '—'),
    h('span', { class: 'st muted' }, `${r.files.length} 个文件`),
    h('button', { type: 'button', class: `st-chip ${ne ? 'err' : 'ok'}`, onclick: showMsgs }, ne ? `错误 ${ne}` : '无错误'),
    nw ? h('button', { type: 'button', class: 'st-chip warn', onclick: showMsgs }, `提示 ${nw}`) : null,
  );
  $('btnWrite').classList.toggle('has-err', ne > 0);
  const P = state.cfg.project;
  document.title = `${P.name} v${P.version} · CODE V 优化宏项目生成器`;
  const gi = $('genInfo');
  if (gi) gi.textContent = `已生成 ${new Date().toLocaleTimeString()}`;
}

function showMsgs() {
  const m = $('msgs');
  if (!m || m.hidden) return;
  m.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  m.classList.remove('flash');
  void m.offsetWidth;
  m.classList.add('flash');
}

/* ---------------- 换整个配置 ---------------- */

function setConfig(cfg, { dir = null, dirFiles = null } = {}) {
  state.cfg = cfg;
  state.dir = dir;
  state.dirFiles = dirFiles;
  project.render();
  mods.render();
  return regen(false);
}

/** 新建项目：选预设 + 项目名，替换当前项目 */
async function newProject() {
  const cur = state.cfg.project;
  let pick = PRESETS.some((p) => p.id === cur.preset) ? cur.preset : PRESETS[0].id;
  const list = h(
    'div',
    { class: 'preset-list' },
    PRESETS.map((pr) =>
      h(
        'label',
        { class: 'preset' },
        h('input', { type: 'radio', name: 'cvkit-preset', value: pr.id, checked: pr.id === pick, onchange: () => (pick = pr.id) }),
        h('div', {}, h('b', {}, pr.label), h('div', { class: 'help' }, pr.help || '')),
      ),
    ),
  );
  const name = h('input', { type: 'text', class: 'mono full', value: 'NEWLENS', spellcheck: 'false', autocomplete: 'off' });
  const title = h('input', { type: 'text', class: 'full', placeholder: '可写中文，如 85mm F2 人像', autocomplete: 'off' });
  const err = h('div', { class: 'field-err' });
  const check = () => {
    const ok = NAME_RE.test(name.value.trim());
    err.textContent = ok ? '' : NAME_ERR;
    name.classList.toggle('bad', !ok);
    return ok;
  };
  name.addEventListener('input', check);
  const v = await modal({
    title: '新建项目',
    wide: true,
    body: [
      h('label', { class: 'stack' }, h('span', {}, '项目名（= 文件夹名和宏文件名的前缀）'), name),
      err,
      h('label', { class: 'stack' }, h('span', {}, '标题（可选）'), title),
      h('div', { class: 'stack' }, h('span', {}, '预设'), list),
      h('div', { class: 'note warn' }, `当前项目「${cur.name} v${cur.version}」会被替换。还没写入文件夹或下载的修改会丢失。`),
    ],
    buttons: [
      { label: '新建（替换当前项目）', value: 'ok', primary: true, check },
      { label: '取消', value: null },
    ],
  });
  if (v !== 'ok') return;
  setConfig(presetConfig(pick, { name: name.value.trim(), title: title.value.trim() }));
  const pr = PRESETS.find((p) => p.id === pick);
  toast(`已新建项目 ${state.cfg.project.name}（${pr?.label || pick}）`, 'ok');
}

/** 项目卡片里换预设：模块参数换成预设值，项目信息和版本记录保留 */
async function applyPreset(id) {
  const pr = PRESETS.find((p) => p.id === id);
  if (!pr) return false;
  const ok = await confirmBox(
    '换预设',
    [
      h('p', {}, `把所有模块的开关和参数换成「${pr.label}」？`),
      h('p', { class: 'help' }, pr.help || ''),
      h('p', { class: 'note warn' }, '项目信息、版本号和版本记录保留；补偿器表、约束、手写代码等模块参数都会被换掉。'),
    ],
    '换成这个预设',
    { danger: true },
  );
  if (!ok) return false;
  const fresh = presetConfig(id, state.cfg.project);
  state.cfg.modules = fresh.modules;
  state.cfg.project.preset = id;
  project.render();
  mods.render();
  regen(false);
  toast(`已换成预设：${pr.label}`, 'ok');
  return true;
}

/** 新版本：版本号 +1，记一句说明。返回是否升了 */
async function bumpVersion() {
  const P = state.cfg.project;
  if (!Array.isArray(state.cfg.history)) state.cfg.history = [];
  const hist = state.cfg.history;
  const next = Math.max(Number(P.version) || 0, ...hist.map((x) => Number(x.ver) || 0)) + 1;
  const note = await promptBox(`新版本 v${next}`, '这一版改了什么（一句话，写进宏文件头和 README 的版本记录）：', '', {
    okLabel: `升到 v${next}`,
    placeholder: '如：SNS 权重 0.035 → 0.045',
  });
  if (note == null) return false;
  P.version = next;
  hist.push({ ver: next, date: today(), note: note.trim() });
  project.render();
  regen(true);
  toast(`已升到 v${next}：${macroStem(P)}.seq`, 'ok');
  return true;
}

/* ---------------- 模块卡片的回调 ---------------- */

async function resetModule(mod) {
  const ok = await confirmBox('恢复默认', `把「${mod.title}」的参数恢复成模块默认值？（开关不变；表格里的行也会换成默认）`, '恢复默认', { danger: true });
  if (!ok) return;
  state.cfg.modules[mod.id].p = defaultsOf(mod);
  mods.rerender(mod.id);
  changed();
  toast(`「${mod.title}」已恢复默认`, 'ok', 2000);
}

/** 模块工具：粘贴框（也可拖入/选择文件）→ tool.run(text, p) → 新参数 */
async function runTool(mod, tool) {
  const ta = h('textarea', { class: 'mono full tool-in', rows: '14', spellcheck: 'false', wrap: 'off', placeholder: '粘贴到这里，或把文件拖进来' });
  const fileIn = h('input', { type: 'file' });
  const fname = h('span', { class: 'muted small' });
  const loadFile = async (f) => {
    if (!f) return;
    ta.value = await f.text();
    fname.textContent = `${f.name}（${f.size.toLocaleString()} 字节）`;
  };
  fileIn.addEventListener('change', () => loadFile(fileIn.files[0]));
  ta.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    ta.classList.add('drop');
  });
  ta.addEventListener('dragleave', () => ta.classList.remove('drop'));
  ta.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    ta.classList.remove('drop');
    loadFile(e.dataTransfer.files[0]);
  });
  const v = await modal({
    title: tool.label,
    wide: true,
    body: [h('p', {}, tool.prompt || '输入文字：'), ta, h('div', { class: 'row' }, h('label', { class: 'filebtn' }, '选择文件…', fileIn), fname)],
    buttons: [
      { label: '确定', value: 'ok', primary: true },
      { label: '取消', value: null },
    ],
  });
  if (v !== 'ok') return;
  let np;
  try {
    np = tool.run(ta.value, clone(state.cfg.modules[mod.id].p));
  } catch (e) {
    toast(`${tool.label}出错：${e.message}`, 'error', 6000);
    return;
  }
  if (!np || typeof np !== 'object') {
    toast(`${tool.label}：没有返回参数`, 'error');
    return;
  }
  state.cfg.modules[mod.id].p = np;
  ui.open.add(mod.id);
  saveUi();
  mods.rerender(mod.id);
  regen(true);
  toast(`${tool.label}：已更新「${mod.title}」`, 'ok');
}

function locate(id) {
  if (!preview.locate(id)) {
    toast('宏里没有这个模块的代码（模块没开，或它只生成别的文件）', 'warn', 3000);
    return;
  }
  if (window.innerWidth < 900) $('preview').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------------- 打开项目 ---------------- */

/** 读 project.json 文本；dir = 来自项目文件夹时的句柄（之后直接写回） */
async function loadProjectText(text, source, dir = null) {
  let raw;
  try {
    raw = JSON.parse(String(text).replace(/^﻿/, ''));
  } catch (e) {
    toast(`${source} 不是有效的 JSON：${e.message}`, 'error', 7000);
    return false;
  }
  if (!raw || typeof raw !== 'object' || raw.schema !== 1) {
    toast(`${source} 不是本工具的 project.json（schema 应为 1，实际是 ${raw?.schema ?? '无'}）`, 'error', 7000);
    return false;
  }
  const unknown = Object.keys(raw.modules || {}).filter((id) => !getModule(id));
  let dirFiles = null;
  if (dir) {
    try {
      dirFiles = await io.listFiles(dir);
    } catch {
      dirFiles = null;
    }
  }
  const r = setConfig(normalize(raw), { dir, dirFiles });
  const P = state.cfg.project;
  let msg = `已打开 ${P.name} v${P.version}（${source}）`;
  if (unknown.length) msg += `；忽略了不认识的模块：${unknown.join(', ')}`;
  if (raw.kit && raw.kit !== KIT_VERSION) msg += `；它由 kit ${raw.kit} 生成，现在是 ${KIT_VERSION}`;
  if (dirFiles && r.macroFile && dirFiles.has(r.macroFile.toLowerCase())) {
    const fixedPat = !/\{ver\}/i.test(String(P.macroPattern || DEFAULT_MACRO_PATTERN));
    msg += fixedPat
      ? `。写入时会自动把旧版归档到 ${HISTORY_DIR}/ 并原地更新 ${r.macroFile}`
      : `。文件夹里已有 ${r.macroFile}，写入时可升版本或自动备份到 ${HISTORY_DIR}/ 后覆盖`;
  }
  if (!dir && io.fsSupported()) msg += '。要直接写回原文件夹，请用「打开项目 → 选项目文件夹」';
  toast(msg, unknown.length ? 'warn' : 'ok', 8000);
  return true;
}

async function openFolder(handle = null) {
  try {
    if (!handle) handle = await window.showDirectoryPicker({ id: 'cvkit-project', mode: 'readwrite' });
  } catch (e) {
    if (e.name !== 'AbortError') toast('打不开文件夹：' + e.message, 'error', 6000);
    return;
  }
  if (!handle || handle.kind !== 'directory') return;
  let text;
  try {
    text = await io.readText(handle, 'project.json');
  } catch (e) {
    toast(
      e.name === 'NotFoundError'
        ? `「${handle.name}」里没有 project.json。新项目请用「新建项目」，写入时再选上级文件夹。`
        : `读 ${handle.name}/project.json 失败：${e.message}`,
      'error',
      7000,
    );
    return;
  }
  await loadProjectText(text, `${handle.name}/project.json`, handle);
}

function forgetFolder() {
  state.dir = null;
  state.dirFiles = null;
  project.refreshLive();
  toast('已断开项目文件夹；下次写入会重新选上级文件夹', 'info', 3000);
}

/* ---------------- 写入文件夹 ---------------- */

async function writeFolder() {
  if (!io.fsSupported()) {
    toast('这个浏览器不能直接写文件夹，请用「下载 zip」', 'warn');
    return;
  }
  const r = regen(false); // 先把防抖中的改动生成掉
  if (r.errors.length) {
    await alertBox('有错误，不能写入', h('div', {}, h('p', {}, '先改掉这些错误再写入：'), h('ul', { class: 'errlist' }, r.errors.map((e) => h('li', {}, e)))));
    return;
  }
  const name = state.cfg.project.name;
  let dir = state.dir;
  let parent = null;
  let where;
  try {
    if (dir) {
      if (!(await io.ensurePermission(dir))) {
        toast(`没有「${dir.name}」的写入权限`, 'error');
        return;
      }
      where = `${dir.name}/（已打开的项目文件夹）`;
    } else {
      parent = await window.showDirectoryPicker({ id: 'cvkit-parent', mode: 'readwrite' });
      if (parent.name === name) {
        dir = parent; // 选的就是项目文件夹本身，不再套一层
        parent = null;
        where = `${dir.name}/（你选的文件夹名就是项目名，直接写入它）`;
      } else {
        dir = await io.subdirIfExists(parent, name);
        where = `${parent.name}/${name}/` + (dir ? '（子文件夹已存在）' : '（新建子文件夹）');
      }
    }
  } catch (e) {
    if (e.name !== 'AbortError') toast('打不开文件夹：' + e.message, 'error', 6000);
    return;
  }

  // 列出会新建 / 覆盖的文件；读取磁盘现有 project.json 版本号与 history/ 已有归档
  let existing = new Map();
  let diskVer = null;
  let histExisting = new Map();
  try {
    if (dir) {
      existing = await io.listFiles(dir);
      const diskProjText = await io.readTextIfExists(dir, 'project.json');
      if (diskProjText) {
        try {
          const dp = JSON.parse(diskProjText.replace(/^\uFEFF/, ''));
          if (dp?.project?.version !== undefined && Number.isInteger(Number(dp.project.version))) diskVer = Number(dp.project.version);
        } catch {
          /* ignore */
        }
      }
      const histSub = await io.subdirIfExists(dir, HISTORY_DIR);
      if (histSub) histExisting = await io.listFiles(histSub);
    }
  } catch (e) {
    toast('读文件夹失败：' + e.message, 'error');
    return;
  }

  const P = state.cfg.project;
  const files = r.files;
  const outNames = new Set(files.map((f) => f.name.toLowerCase()));
  const diskMacroName = existing.get(r.macroFile.toLowerCase()) || null;
  const macroExists = !!diskMacroName;
  const fixedPat = !/\{ver\}/i.test(String(P.macroPattern || DEFAULT_MACRO_PATTERN));
  const alreadyBumped = diskVer !== null && Number(P.version) > Number(diskVer);
  const nextVer = Math.max(Number(P.version) || 0, Number(diskVer) || 0, ...(state.cfg.history || []).map((x) => Number(x.ver) || 0)) + 1;
  const archVer = diskVer !== null ? diskVer : Number(P.version) || 1;
  const archPreview = macroExists ? archiveNames(diskMacroName, archVer, histExisting) : null;
  const others = [...existing.entries()].filter(([k]) => !outNames.has(k)).map(([, v]) => v).sort();
  const nOver = files.filter((f) => existing.has(f.name.toLowerCase())).length;

  let archiveOld = true;
  let macroRow = null;
  let macroStatusTd = null;
  let archPreviewEl = null;

  const tbl = h(
    'table',
    { class: 'wtbl' },
    h(
      'tbody',
      {},
      files.map((f) => {
        const ex = existing.has(f.name.toLowerCase());
        const isMacroOver = ex && f.name === r.macroFile;
        const stTd = h('td', { class: `wst ${ex ? 'over' : 'new'}` }, isMacroOver ? '归档后更新' : ex ? '覆盖' : '新建');
        const tr = h('tr', {}, h('td', { class: 'mono' }, f.name), stTd);
        if (isMacroOver) {
          macroRow = tr;
          macroStatusTd = stTd;
        }
        return tr;
      }),
    ),
  );

  const archChk = macroExists
    ? h('input', {
        type: 'checkbox',
        checked: true,
        onchange: (e) => {
          archiveOld = e.target.checked;
          if (macroRow) macroRow.classList.toggle('danger', !archiveOld);
          if (macroStatusTd) macroStatusTd.textContent = archiveOld ? '归档后更新' : '直接覆盖（不备份）';
          if (archPreviewEl) {
            archPreviewEl.textContent = archiveOld
              ? `归档目标：${HISTORY_DIR}/${archPreview.seqName}  +  ${HISTORY_DIR}/${archPreview.jsonName}（包含磁盘上现有的手改内容）`
              : '已关闭归档：磁盘上的旧版宏和手改内容将被直接覆盖丢失！';
            archPreviewEl.style.color = archiveOld ? '' : 'var(--err)';
          }
        },
      })
    : null;
  if (macroExists) {
    archPreviewEl = h(
      'div',
      { class: 'arch-preview mono' },
      `归档目标：${HISTORY_DIR}/${archPreview.seqName}  +  ${HISTORY_DIR}/${archPreview.jsonName}（包含磁盘上现有的手改内容）`,
    );
  }

  let macroNote = null;
  if (macroExists) {
    if (alreadyBumped) {
      macroNote = h(
        'div',
        { class: 'note info' },
        `版本已从 v${diskVer} 升至 v${P.version}：写入前将自动把原磁盘的 ${diskMacroName} 和 project.json 归档到 ${HISTORY_DIR}/，再原地更新 ${r.macroFile}（CODE V 无需重新拖入）。`,
      );
    } else if (fixedPat) {
      macroNote = h(
        'div',
        { class: 'note info' },
        `文件夹里已有 ${diskMacroName}（磁盘为 v${archVer}）。推荐「升到 v${nextVer} 并归档旧版写入」：旧版（含手改）自动存入 ${HISTORY_DIR}/，主宏文件名仍保持 ${r.macroFile}，CODE V 无需重拖。`,
      );
    } else {
      macroNote = h(
        'div',
        { class: 'note warn' },
        `当前版本的宏 ${diskMacroName} 已经在文件夹里了。可以「升到 v${nextVer} 另存新文件」，或勾选下方归档到 ${HISTORY_DIR}/ 后再覆盖写入。`,
      );
    }
  }

  const body = [
    h('p', {}, '写到：', h('b', { class: 'mono' }, where)),
    macroNote,
    macroExists
      ? h(
          'div',
          { class: 'arch-box' },
          h('label', { class: 'chk' }, archChk, h('b', {}, `写入前把旧版宏与 project.json 归档到 ${HISTORY_DIR}/`)),
          archPreviewEl,
        )
      : null,
    h('p', { class: 'muted' }, `共 ${files.length} 个文件：新建 ${files.length - nOver}，更新 ${nOver}。UTF-8 无 BOM，CRLF 原样。`),
    tbl,
    others.length
      ? h(
          'div',
          { class: 'keep' },
          h('div', { class: 'muted' }, `文件夹里另外 ${others.length} 个文件不会动${others.some((n) => /\.seq$/i.test(n)) ? '（包括其他宏与 history/）' : ''}：`),
          h('div', { class: 'mono small keep-list' }, others.slice(0, 40).join('   ') + (others.length > 40 ? ' …' : '')),
        )
      : null,
  ];

  const buttons = !macroExists
    ? [
        { label: `写入 ${files.length} 个文件`, value: 'write', primary: true },
        { label: '取消', value: null },
      ]
    : alreadyBumped
      ? [
          { label: `归档 v${diskVer} 并写入 v${P.version}`, value: 'write', primary: true },
          { label: '取消', value: null },
        ]
      : fixedPat
        ? [
            { label: `升到 v${nextVer} 并归档旧版写入`, value: 'bumpWrite', primary: true },
            { label: `保持 v${P.version} 归档并覆盖`, value: 'write' },
            { label: '取消', value: null },
          ]
        : [
            { label: `升到 v${nextVer} 另存新文件`, value: 'bumpWrite', primary: true },
            { label: '归档旧版并覆盖写入', value: 'write' },
            { label: '取消', value: null },
          ];

  const v = await modal({ title: '写入文件夹', wide: true, body, buttons });
  if (!v) return;

  let finalResult = r;
  if (v === 'bumpWrite') {
    state.dir = dir;
    state.dirFiles = existing;
    if (!(await bumpVersion())) {
      project.refreshLive();
      return;
    }
    finalResult = regen(false);
    if (finalResult.errors.length) {
      await alertBox('有错误，不能写入', h('ul', { class: 'errlist' }, finalResult.errors.map((e) => h('li', {}, e))));
      return;
    }
  }

  try {
    if (!dir) dir = await parent.getDirectoryHandle(name, { create: true });

    // 写入前归档：若目标宏文件已在磁盘上且勾选归档，先原样把旧宏与旧 project.json 备份进 history/
    let archivedMsg = '';
    const targetOldMacro = existing.get(finalResult.macroFile.toLowerCase()) || null;
    if (archiveOld && targetOldMacro) {
      const oldMacroText = await io.readTextIfExists(dir, targetOldMacro);
      const oldProjText = await io.readTextIfExists(dir, 'project.json');
      const newMacroText = finalResult.files.find((f) => f.name === finalResult.macroFile)?.text ?? '';
      const newProjText = finalResult.files.find((f) => f.name === 'project.json')?.text ?? '';
      const unchanged = oldMacroText === newMacroText && (oldProjText === null || oldProjText === newProjText);
      if (oldMacroText != null && !unchanged) {
        const histDir = await io.ensureSubdir(dir, HISTORY_DIR);
        const histNow = await io.listFiles(histDir);
        const arch = archiveNames(targetOldMacro, archVer, histNow);
        await io.writeText(histDir, arch.seqName, oldMacroText);
        if (oldProjText != null) await io.writeText(histDir, arch.jsonName, oldProjText);
        archivedMsg = `已归档旧版到 ${HISTORY_DIR}/${arch.seqName}；`;
      }
    }

    const failed = [];
    for (const f of finalResult.files) {
      try {
        await io.writeText(dir, f.name, f.text);
      } catch (e) {
        failed.push(`${f.name}：${e.message}`);
      }
    }
    state.dir = dir;
    try {
      state.dirFiles = await io.listFiles(dir);
    } catch {
      state.dirFiles = null;
    }
    project.refreshLive();
    if (failed.length) await alertBox('有文件没写成', h('ul', { class: 'errlist' }, failed.map((x) => h('li', {}, x))));
    else toast(`${archivedMsg}已写入 ${finalResult.files.length} 个文件到 ${dir.name}/（v${state.cfg.project.version}）`, 'ok', 6000);
  } catch (e) {
    toast('写入失败（旧文件未被覆盖）：' + e.message, 'error', 7000);
  }
}

/* ---------------- zip ---------------- */

async function makeZipBlob() {
  const r = state.result;
  return io.makeZip(state.cfg.project.name, r.files);
}

async function downloadZip() {
  const r = regen(false);
  if (r.errors.length) {
    const ok = await confirmBox(
      '有错误',
      h('div', {}, h('p', {}, `生成结果有 ${r.errors.length} 个错误，宏在 CODE V 里很可能跑不起来：`), h('ul', { class: 'errlist' }, r.errors.map((e) => h('li', {}, e)))),
      '仍然下载',
      { danger: true },
    );
    if (!ok) return;
  }
  const P = state.cfg.project;
  try {
    const blob = await makeZipBlob();
    const fn = `${P.name}_v${P.version}.zip`;
    io.downloadBlob(blob, fn);
    toast(`已生成 ${fn}（${r.files.length} 个文件，解压到项目上级目录即可）`, 'ok', 5000);
  } catch (e) {
    toast('打包失败：' + e.message, 'error', 7000);
  }
}

/* ---------------- 拖放：project.json 或项目文件夹 ---------------- */

function setupDrop() {
  const overlay = $('dropOverlay');
  let depth = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e) || modalOpen()) return;
    depth++;
    overlay.hidden = false;
  });
  window.addEventListener('dragleave', () => {
    if (--depth <= 0) {
      depth = 0;
      overlay.hidden = true;
    }
  });
  window.addEventListener('dragover', (e) => {
    if (hasFiles(e)) e.preventDefault(); // 不让浏览器直接打开文件
  });
  window.addEventListener('drop', async (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    overlay.hidden = true;
    if (modalOpen()) return;
    const item = [...e.dataTransfer.items].find((i) => i.kind === 'file');
    // getAsFileSystemHandle 必须在第一个 await 之前调用（之后 dataTransfer 就失效了）
    const hp = item && typeof item.getAsFileSystemHandle === 'function' ? item.getAsFileSystemHandle() : null;
    const file = e.dataTransfer.files[0];
    if (hp) {
      try {
        const hd = await hp;
        if (hd && hd.kind === 'directory') return openFolder(hd);
      } catch {
        /* 退回按文件读 */
      }
    }
    if (!file) return;
    if (!/\.json$/i.test(file.name)) {
      toast(`「${file.name}」不是 project.json（要读镜头 .seq 请用模块里的工具按钮）`, 'error', 5000);
      return;
    }
    loadProjectText(await file.text(), file.name);
  });
}

/* ---------------- 启动 ---------------- */

async function loadLibs() {
  const res = await Promise.all(
    LIB_FILES.map(async (n) => {
      try {
        const resp = await fetch('lib/' + n, { cache: 'no-cache' });
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return [n, await resp.text()];
      } catch {
        return [n, null];
      }
    }),
  );
  const miss = [];
  for (const [n, t] of res) {
    if (t != null) state.libs[n] = t;
    else miss.push(n);
  }
  if (miss.length) toast(`函数库读取失败：${miss.join(', ')}`, 'error', 8000);
}

const appApi = {
  state,
  ui,
  saveUi,
  changed,
  describeCtx,
  resetModule,
  runTool,
  locate,
  bumpVersion,
  applyPreset,
  forgetFolder,
  fsSupported: io.fsSupported(),
  toast,
  onMarker: (id) => mods.focus(id),
  downloadText: io.downloadText,
};

const project = createProjectCard($('projectCard'), appApi);
const mods = createModuleList($('modules'), appApi);
const preview = createPreview($('preview'), appApi);

async function init() {
  $('bootMsg')?.remove();
  $('kitVer').textContent = 'kit ' + KIT_VERSION;

  // 顶栏
  $('btnNew').addEventListener('click', newProject);
  $('btnWrite').addEventListener('click', writeFolder);
  $('btnZip').addEventListener('click', downloadZip);
  const menu = $('openMenu');
  $('btnOpen').addEventListener('click', (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
  });
  document.addEventListener('click', (e) => {
    if (!menu.contains(e.target)) menu.hidden = true;
  });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    menu.hidden = true;
    if (b.dataset.act === 'json') $('fileJson').click();
    else openFolder();
  });
  $('fileJson').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) loadProjectText(await f.text(), f.name);
  });

  // 不支持直接写文件夹（Firefox / Safari / 非 https）：藏掉相关按钮，提示用 zip
  if (!io.fsSupported()) {
    $('btnWrite').hidden = true;
    for (const el of document.querySelectorAll('.fs-only')) el.hidden = true;
    $('noFs').hidden = false;
  }
  $('noFsClose')?.addEventListener('click', () => ($('noFs').hidden = true));

  // Ctrl+S = 写入文件夹（不支持时 = 下载 zip）
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (modalOpen()) return;
      if (io.fsSupported()) writeFolder();
      else downloadZip();
    }
  });
  window.addEventListener('beforeunload', saveCfg);
  setupDrop();

  // 恢复上次自动保存的配置
  let cfg = null;
  const saved = lsGet(LS_CFG);
  if (saved) {
    try {
      const raw = JSON.parse(saved);
      if (raw && raw.schema === 1) cfg = normalize(raw);
    } catch {
      cfg = null;
    }
  }
  state.cfg = cfg || presetConfig(PRESETS[0].id, {});
  project.render();
  mods.render();
  await loadLibs();
  regen(false);
}

// 给调试和其他 agent 用（例如在控制台里检查生成结果）
window.cvkit = { state, regen, build: () => build(state.cfg, state.libs), resolve: () => resolve(state.cfg), makeZipBlob, loadProjectText, setConfig, normalize };

init().catch((e) => {
  console.error(e);
  toast('页面初始化失败：' + e.message, 'error', 10000);
});
