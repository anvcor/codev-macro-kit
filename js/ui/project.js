// project.js — 项目卡片：项目名 / 标题 / 起点镜头 / 备注 / 宏文件名格式 / 版本号 + 「新版本」/ 版本记录 / 预设
import { macroStem, DEFAULT_MACRO_PATTERN, HISTORY_DIR } from '../core/generator.js';
import { PRESETS } from '../core/presets.js';
import { h } from './dom.js';

export const NAME_RE = /^[A-Za-z0-9_\-.]+$/;
export const NAME_ERR = '只能用英文字母、数字和 _ - .（CODE V 处理不了中文和空格路径）';

/**
 * app 需要提供：state（cfg / dir / dirFiles）、changed()、bumpVersion()、applyPreset(id) → Promise<bool>、forgetFolder()
 */
export function createProjectCard(root, app) {
  const live = {}; // 需要实时刷新的元素

  const P = () => app.state.cfg.project;

  function field(label, ctl, extra = null, cls = '') {
    return h('div', { class: `pf ${cls}` }, h('label', { class: 'lbl' }, label), h('div', { class: 'ctl' }, ctl, extra));
  }

  function text(key, { mono = false, placeholder = '', area = false } = {}) {
    const el = area
      ? h('textarea', { class: mono ? 'mono' : null, rows: '2', placeholder, spellcheck: 'false' })
      : h('input', { type: 'text', class: mono ? 'mono' : null, placeholder, spellcheck: 'false', autocomplete: 'off' });
    el.value = P()[key] ?? '';
    el.addEventListener('input', () => {
      P()[key] = el.value;
      app.changed();
      refreshLive();
    });
    return el;
  }

  function render() {
    const p = P();
    live.nameErr = h('div', { class: 'field-err' });
    live.name = text('name', { mono: true, placeholder: 'NEWLENS' });
    live.file = h('div', { class: 'file-out mono' });
    live.fileNote = h('div', { class: 'file-note' });
    live.folder = h('div', { class: 'folder' });

    const ver = h('input', { type: 'text', inputmode: 'numeric', class: 'mono ver-in', value: String(p.version ?? 1), autocomplete: 'off' });
    ver.addEventListener('input', () => {
      const n = Number(ver.value.trim());
      const ok = Number.isInteger(n) && n >= 0;
      ver.classList.toggle('bad', !ok);
      if (!ok) return;
      P().version = n;
      app.changed();
      refreshLive();
    });
    const bump = h('button', { type: 'button', class: 'primary-soft', onclick: () => app.bumpVersion() }, '新版本');

    const patIn = text('macroPattern', { mono: true, placeholder: DEFAULT_MACRO_PATTERN });
    const patToggle = h('button', {
      type: 'button',
      class: 'link small',
      onclick: () => {
        const cur = String(P().macroPattern || DEFAULT_MACRO_PATTERN);
        const next = /\{ver\}/i.test(cur) ? '{name}_opt' : '{name}_opt_v{ver}';
        P().macroPattern = next;
        patIn.value = next;
        app.changed();
        refreshLive();
      },
    });
    live.patToggle = patToggle;
    const preset = h('select', { title: '换预设会把各模块参数换成该预设的默认值' });
    for (const pr of PRESETS) preset.append(h('option', { value: pr.id, title: pr.help }, pr.label));
    if (!PRESETS.some((pr) => pr.id === p.preset)) preset.append(h('option', { value: p.preset || '' }, p.preset || '（无）'));
    preset.value = p.preset || '';
    preset.addEventListener('change', async () => {
      const ok = await app.applyPreset(preset.value);
      if (!ok) preset.value = P().preset || '';
    });

    const hist = h('div', { class: 'hist' });
    const rows = [...(app.state.cfg.history || [])].map((x, i) => ({ ...x, i })).reverse();
    if (rows.length) {
      const tb = h('tbody');
      for (const r of rows) {
        const note = h('input', { type: 'text', class: 'hist-note', value: r.note ?? '', spellcheck: 'false' });
        note.addEventListener('input', () => {
          app.state.cfg.history[r.i].note = note.value;
          app.changed();
        });
        const cur = Number(r.ver) === Number(p.version);
        tb.append(h('tr', { class: cur ? 'cur' : null }, h('td', { class: 'mono' }, 'v' + r.ver), h('td', { class: 'mono muted' }, r.date || ''), h('td', {}, note)));
      }
      hist.append(h('table', { class: 'hist-tbl' }, tb));
    } else hist.append(h('div', { class: 'muted' }, '（还没有版本记录）'));

    root.replaceChildren(
      h(
        'article',
        { class: 'card project' },
        h('div', { class: 'phead' }, h('span', { class: 'mtitle' }, '项目'), h('span', { class: 'grow' }), live.folder),
        h(
          'div',
          { class: 'pgrid' },
          field('项目名', live.name, live.nameErr),
          field('标题', text('title', { placeholder: '可写中文，如 35mm F1.4 降敏' })),
          field('起点镜头文件', text('lens', { mono: true, placeholder: '如 T35F14_E1.len' })),
          field('预设', preset, h('div', { class: 'help' }, (PRESETS.find((x) => x.id === p.preset) || {}).help || '')),
          field(
            '宏文件名格式',
            h('div', { class: 'row' }, patIn, patToggle),
            h('div', { class: 'help' }, `{name} = 项目名，{ver} = 版本号；默认固定文件名（CODE V 不用重拖），写入时旧版自动归档到 ${HISTORY_DIR}/`),
          ),
          field('宏文件', h('div', { class: 'row' }, live.file), live.fileNote),
          field('版本', h('div', { class: 'row' }, ver, bump, h('span', { class: 'muted small' }, `创建于 ${p.created || ''}`))),
          field('备注', text('notes', { area: true, placeholder: '写进 README.md' }), null, 'span2'),
          field('版本记录', hist, null, 'span2'),
        ),
      ),
    );
    refreshLive();
  }

  /** 实时部分：项目名校验、宏文件名、文件夹状态 */
  function refreshLive() {
    if (!live.name) return;
    const p = P();
    const okName = NAME_RE.test(String(p.name ?? ''));
    live.name.classList.toggle('bad', !okName);
    live.nameErr.textContent = okName ? '' : NAME_ERR;

    const file = macroStem(p) + '.seq';
    const okFile = NAME_RE.test(file);
    const fixedPat = !/\{ver\}/i.test(String(p.macroPattern || DEFAULT_MACRO_PATTERN));
    if (live.patToggle) {
      live.patToggle.textContent = fixedPat ? '改用带版本号' : '切回固定文件名';
      live.patToggle.title = fixedPat ? '改为 {name}_opt_v{ver}（根目录按版本号并存）' : '改为 {name}_opt（CODE V 无需重拖，旧版自动归档到 history/）';
    }
    live.file.textContent = file;
    live.file.classList.toggle('bad', !okFile);
    const files = app.state.dirFiles;
    const exists = !!(app.state.dir && files && files.has(file.toLowerCase()));
    live.fileNote.className = 'file-note ' + (!okFile ? 'err' : exists ? (fixedPat ? 'info' : 'warn') : '');
    live.fileNote.textContent = !okFile
      ? '宏文件名' + NAME_ERR
      : exists
        ? fixedPat
          ? `固定入口文件名：写入时会自动把旧版宏与 project.json 归档到 ${HISTORY_DIR}/，再原地更新（CODE V 不用重拖）。`
          : `文件夹里已有这个版本：写入时可升版本，或把旧版自动备份到 ${HISTORY_DIR}/ 后覆盖。`
        : '';

    const d = app.state.dir;
    live.folder.replaceChildren(
      d
        ? h(
            'span',
            { class: 'folder-on', title: '写入文件夹会直接写到这里' },
            '项目文件夹：',
            h('b', { class: 'mono' }, d.name),
            h('button', { type: 'button', class: 'link small', onclick: () => app.forgetFolder() }, '断开'),
          )
        : h('span', { class: 'muted small' }, app.fsSupported ? '未打开项目文件夹（写入时选上级文件夹，自动建子文件夹）' : ''),
    );
  }

  return { render, refreshLive };
}
