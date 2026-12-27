// form.js — 模块卡片 + 参数表单。完全由模块的 params 结构生成：新模块不用改这里。
//
// 参数类型：number text bool select multi table code；showIf 控制显示；select 上的 fills 选中时填入别的参数。
// 改值只改 state.cfg.modules[id].p 并通知 app.changed()；表格增删行、恢复默认、工具只重画自己那一块。
import { MODULES, CATEGORIES } from '../modules/index.js';
import { h, fill, clone, sameVal } from './dom.js';

/* ---------------- 单个输入控件 ---------------- */

const decimals = (x) => {
  const s = String(x);
  if (/e-/i.test(s)) return Number(s.split(/e-/i)[1]) + (s.split('.')[1] || '').replace(/e.*/i, '').length;
  return (s.split('.')[1] || '').length;
};

/** 数字输入：值保持为 JS number；空 = 未设（''）。↑/↓ 按 step 增减。 */
function numberInput(get, set, { step, min, max, cls = '' } = {}, onChange) {
  const cur = get();
  const inp = h('input', {
    type: 'text',
    inputmode: 'decimal',
    class: `num mono ${cls}`,
    value: cur === '' || cur == null ? '' : String(cur),
    spellcheck: 'false',
    autocomplete: 'off',
  });
  const mark = (state, msg = '') => {
    inp.classList.toggle('bad', state === 'bad');
    inp.classList.toggle('warn', state === 'warn');
    inp.classList.toggle('empty', state === 'empty');
    inp.title = msg;
  };
  const check = (v) => {
    if (min != null && v < min) return mark('warn', `小于下限 ${min}`);
    if (max != null && v > max) return mark('warn', `大于上限 ${max}`);
    mark('');
  };
  const commit = () => {
    const s = inp.value.trim();
    if (s === '') {
      set('');
      mark('empty', '空 = 不设');
      onChange();
      return;
    }
    const v = Number(s);
    if (!Number.isFinite(v)) {
      mark('bad', '不是数字（这个值没有生效）');
      return;
    }
    set(v);
    check(v);
    onChange();
  };
  inp.addEventListener('input', commit);
  inp.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const v = Number(inp.value.trim() || 0);
    if (!Number.isFinite(v)) return;
    e.preventDefault();
    const st = Number(step) || 1;
    let n = v + (e.key === 'ArrowUp' ? st : -st) * (e.shiftKey ? 10 : 1);
    n = Number(n.toFixed(Math.min(12, Math.max(decimals(st), decimals(v)))));
    if (min != null) n = Math.max(min, n);
    if (max != null) n = Math.min(max, n);
    inp.value = String(n);
    commit();
  });
  if (cur === '' || cur == null) mark('empty', '空 = 不设');
  else if (typeof cur === 'number') check(cur);
  return inp;
}

function textInput(get, set, { mono = true, cls = '', placeholder = '' } = {}, onChange) {
  const inp = h('input', {
    type: 'text',
    class: `${mono ? 'mono' : ''} ${cls}`,
    value: get() ?? '',
    spellcheck: 'false',
    autocomplete: 'off',
    placeholder,
  });
  inp.addEventListener('input', () => {
    set(inp.value);
    onChange();
  });
  return inp;
}

function boolInput(get, set, onChange) {
  const inp = h('input', { type: 'checkbox', checked: !!get() });
  inp.addEventListener('change', () => {
    set(inp.checked);
    onChange();
  });
  return inp;
}

const optList = (options) => (options || []).map((o) => (o && typeof o === 'object' ? o : { value: o, label: String(o) }));

/** 下拉框：option 的 value 可以是数字或字符串，取值时还原成原类型 */
function selectInput(get, set, options, onChange, onPick) {
  const opts = optList(options);
  const cur = get();
  const sel = h('select', {});
  let idx = opts.findIndex((o) => o.value === cur);
  if (idx < 0) idx = opts.findIndex((o) => sameVal(o.value, cur));
  if (idx < 0 && cur !== undefined) {
    opts.push({ value: cur, label: `${cur}（不在列表里）` });
    idx = opts.length - 1;
  }
  opts.forEach((o, i) => sel.append(h('option', { value: String(i) }, o.label)));
  sel.value = String(Math.max(0, idx));
  sel.addEventListener('change', () => {
    const o = opts[Number(sel.value)];
    set(o.value);
    if (onPick) onPick(o.value);
    onChange();
  });
  return sel;
}

/** 多选：值是选中的 option value 数组（按 options 顺序） */
function multiInput(get, set, options, onChange) {
  const opts = optList(options);
  const wrap = h('div', { class: 'multi' });
  const has = (v) => (Array.isArray(get()) ? get() : []).some((x) => sameVal(x, v));
  const boxes = opts.map((o) => {
    const cb = h('input', { type: 'checkbox', checked: has(o.value) });
    wrap.append(h('label', { class: 'chk' }, cb, h('span', {}, o.label)));
    return [cb, o];
  });
  wrap.addEventListener('change', () => {
    set(boxes.filter(([cb]) => cb.checked).map(([, o]) => o.value));
    onChange();
  });
  return wrap;
}

function codeInput(get, set, onChange) {
  const ta = h('textarea', { class: 'mono code-in', spellcheck: 'false', wrap: 'off' });
  ta.value = get() ?? '';
  const fit = () => {
    const n = ta.value.split('\n').length;
    ta.rows = Math.max(3, Math.min(30, n + 1));
  };
  fit();
  ta.addEventListener('input', () => {
    fit();
    set(ta.value);
    onChange();
  });
  // Tab 键插入 3 个空格（CODE V 宏里常用的缩进），Shift+Tab 仍然切换焦点
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      ta.setRangeText('   ', ta.selectionStart, ta.selectionEnd, 'end');
      ta.dispatchEvent(new Event('input'));
    }
  });
  return ta;
}

/* ---------------- 表格 ---------------- */

function colDefault(c) {
  if (c.default !== undefined) return clone(c.default);
  return c.type === 'bool' ? false : '';
}

/** 表格编辑器：增 / 删 / 复制 / 上移 / 下移行；Enter 跳到下一行同一列（最后一行时新增一行）；多行粘贴拆成多行 */
function tableInput(prm, getP, onChange) {
  const cols = prm.columns || [];
  const wrap = h('div', { class: 'tblwrap' });
  const rows = () => {
    const p = getP();
    if (!Array.isArray(p[prm.key])) p[prm.key] = [];
    return p[prm.key];
  };
  const newRow = () => Object.fromEntries(cols.map((c) => [c.key, colDefault(c)]));
  const hasOn = cols.some((c) => c.key === 'on' && c.type === 'bool');

  function focusCell(ri, ci) {
    const tr = wrap.querySelectorAll('tbody tr[data-row]')[ri];
    const el = tr?.children[ci]?.querySelector('input:not([type=checkbox]), select, input');
    if (el) {
      el.focus();
      if (el.select && el.type === 'text') el.select();
    }
  }
  const firstTextCol = () => Math.max(0, cols.findIndex((c) => c.type === 'text' || c.type === 'number'));

  function draw() {
    const list = rows();
    const thead = h('thead', {}, h('tr', {}, cols.map((c) => h('th', { title: c.help || null, class: `t-${c.type}` }, c.label)), h('th', { class: 'acts' })));
    const tbody = h('tbody');
    list.forEach((r, ri) => {
      const tr = h('tr', { dataset: { row: String(ri) }, class: hasOn && r.on === false ? 'row-off' : null });
      cols.forEach((c, ci) => {
        const get = () => r[c.key];
        const set = (v) => {
          r[c.key] = v;
        };
        const changed = () => {
          if (hasOn) tr.classList.toggle('row-off', r.on === false);
          onChange();
        };
        let el;
        if (c.type === 'bool') el = boolInput(get, set, changed);
        else if (c.type === 'number') el = numberInput(get, set, { step: c.step, min: c.min, max: c.max }, changed);
        else if (c.type === 'select') el = selectInput(get, set, c.options, changed);
        else el = textInput(get, set, { mono: c.mono !== false }, changed);
        // width（字符数）：数字列固定宽；文字列作为最小宽度，多出的空间分给它
        const fixed = c.width && c.type === 'number';
        if (c.width && el.tagName === 'INPUT' && el.type === 'text') el.style[fixed ? 'width' : 'minWidth'] = `calc(${c.width}ch + 14px)`;
        if (c.help && el.tagName !== 'DIV') el.title = el.title || c.help;
        if (el.tagName === 'INPUT' && el.type === 'text') {
          el.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            if (ri === rows().length - 1) {
              rows().push(newRow());
              draw();
              onChange();
            }
            focusCell(ri + 1, ci);
          });
          if (c.type !== 'number') el.addEventListener('paste', (e) => pasteRows(e, ri, c));
        }
        tr.append(h('td', { class: `t-${c.type}${fixed ? ' fixed' : ''}` }, el));
      });
      const btn = (label, title, fn, disabled) =>
        h('button', { type: 'button', class: 'mini', title, disabled: !!disabled, onclick: () => { fn(); draw(); onChange(); } }, label);
      tr.append(
        h(
          'td',
          { class: 'acts' },
          btn('↑', '上移', () => list.splice(ri - 1, 0, ...list.splice(ri, 1)), ri === 0),
          btn('↓', '下移', () => list.splice(ri + 1, 0, ...list.splice(ri, 1)), ri === list.length - 1),
          btn('⧉', '复制这一行', () => list.splice(ri + 1, 0, clone(r))),
          btn('✕', '删除这一行', () => list.splice(ri, 1)),
        ),
      );
      tbody.append(tr);
    });
    if (!list.length) tbody.append(h('tr', { class: 'empty-row' }, h('td', { colspan: String(cols.length + 1) }, '（空）')));
    const add = h(
      'button',
      {
        type: 'button',
        class: 'link add-row',
        onclick: () => {
          rows().push(newRow());
          draw();
          onChange();
          focusCell(rows().length - 1, firstTextCol());
        },
      },
      '+ 添加一行',
    );
    wrap.replaceChildren(h('table', { class: 'tbl' }, thead, tbody), add);
  }

  /** 粘贴多行文字：第一行进当前格，其余每行新建一行 */
  function pasteRows(e, ri, col) {
    const text = (e.clipboardData?.getData('text') || '').replace(/\r/g, '');
    if (!text.trim().includes('\n')) return; // 单行粘贴走默认行为
    e.preventDefault();
    const lines = text.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim());
    const list = rows();
    list[ri][col.key] = lines[0];
    const extra = lines.slice(1).map((l) => ({ ...newRow(), [col.key]: l }));
    list.splice(ri + 1, 0, ...extra);
    draw();
    onChange();
    focusCell(ri + lines.length - 1, cols.indexOf(col));
  }

  draw();
  return wrap;
}

/* ---------------- showIf ---------------- */

/** 参数是否显示：showIf 里每个条件都满足，且被依赖的参数本身也显示 */
export function isVisible(prm, params, p, seen = new Set()) {
  if (!prm.showIf) return true;
  if (seen.has(prm.key)) return true;
  seen.add(prm.key);
  for (const [k, want] of Object.entries(prm.showIf)) {
    const dep = params.find((x) => x.key === k);
    if (dep && !isVisible(dep, params, p, seen)) return false;
    const list = Array.isArray(want) ? want : [want];
    if (!list.some((w) => sameVal(w, p[k]))) return false;
  }
  return true;
}

/* ---------------- 模块卡片 ---------------- */

/**
 * app 需要提供：
 *   state.cfg                 当前配置
 *   changed()                 参数改了（防抖后重新生成）
 *   describeCtx()             给 describe(p, ctx) 用的 ctx
 *   ui.open: Set<id>          展开的卡片；saveUi()
 *   resetModule(mod) / runTool(mod, tool) / locate(id)
 */
export function createModuleList(root, app) {
  const cards = new Map();

  function render() {
    root.replaceChildren();
    cards.clear();
    const bar = h(
      'div',
      { class: 'mods-bar' },
      h('span', { class: 'mods-title' }, '模块'),
      h('span', { class: 'grow' }),
      h('button', { type: 'button', class: 'link', onclick: () => setAll(true) }, '全部展开'),
      h('button', { type: 'button', class: 'link', onclick: () => setAll(false) }, '全部折叠'),
    );
    root.append(bar);
    const known = new Set(CATEGORIES.map((c) => c.key));
    const groups = CATEGORIES.map((c) => ({ ...c, mods: MODULES.filter((m) => m.category === c.key) }));
    const other = MODULES.filter((m) => !known.has(m.category));
    if (other.length) groups.push({ key: '_other', label: '其他', mods: other });
    for (const g of groups) {
      if (!g.mods.length) continue;
      const sec = h('section', { class: 'cat', dataset: { cat: g.key } }, h('h2', { class: 'cat-title' }, g.label));
      for (const m of g.mods) {
        const c = moduleCard(m);
        cards.set(m.id, c);
        sec.append(c.el);
      }
      root.append(sec);
    }
  }

  function setAll(open) {
    for (const [id, c] of cards) {
      if (open) app.ui.open.add(id);
      else app.ui.open.delete(id);
      c.setOpen(open);
    }
    app.saveUi();
  }

  function moduleCard(mod) {
    const id = mod.id;
    const entry = () => app.state.cfg.modules[id];
    const getP = () => entry().p;
    const params = mod.params || [];

    const chev = h('span', { class: 'chev', 'aria-hidden': 'true' }, '▸');
    const status = h('span', { class: 'mstatus' });
    const desc = h('div', { class: 'desc' });
    const why = h('div', { class: 'why' });
    const body = h('div', { class: 'body' });
    const head = h(
      'div',
      { class: 'mhead', role: 'button', tabindex: '0', 'aria-expanded': 'false' },
      chev,
      h('span', { class: 'mtitle' }, mod.title),
      h('span', { class: 'mver' }, mod.version ? 'v' + mod.version : ''),
      h('span', { class: 'grow' }),
      status,
    );
    const el = h('article', { class: 'card mod', id: 'mod-' + id, dataset: { id } }, head, desc, why, body);

    // 开关（alwaysOn / auto 没有可用开关）
    let sw = null;
    if (mod.alwaysOn) {
      status.append(h('label', { class: 'switch', title: '始终开' }, h('input', { type: 'checkbox', checked: true, disabled: true }), h('i')), h('span', { class: 'chip on' }, '始终开'));
    } else if (!mod.auto) {
      sw = h('input', { type: 'checkbox', 'aria-label': '启用' });
      sw.addEventListener('change', () => {
        entry().on = sw.checked;
        app.changed();
      });
      status.append(h('label', { class: 'switch', title: '启用 / 关闭' }, sw, h('i')));
    }
    const chip = h('span', { class: 'chip' });
    if (!mod.alwaysOn) status.append(chip);
    status.addEventListener('click', (e) => e.stopPropagation());
    status.addEventListener('keydown', (e) => e.stopPropagation());

    let open = false;
    function setOpen(v) {
      open = v;
      el.classList.toggle('open', v);
      head.setAttribute('aria-expanded', String(v));
      if (v && !body.firstChild) renderBody();
    }
    const toggle = () => {
      setOpen(!open);
      if (open) app.ui.open.add(id);
      else app.ui.open.delete(id);
      app.saveUi();
    };
    head.addEventListener('click', toggle);
    head.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });

    function updateVisibility() {
      const p = getP();
      for (const row of body.querySelectorAll('.prms > .prm')) {
        const prm = params.find((x) => x.key === row.dataset.key);
        if (prm) row.hidden = !isVisible(prm, params, p);
      }
      const badge = body.querySelector('.adv-chg');
      if (badge) {
        const n = params.filter((x) => x.advanced && !sameVal(p[x.key], x.default)).length;
        badge.textContent = n ? `（已改 ${n} 项）` : '';
        badge.hidden = !n;
      }
    }

    function onParam() {
      updateVisibility();
      updateDesc();
      app.changed();
    }

    function paramRow(prm) {
      const get = () => getP()[prm.key];
      const set = (v) => {
        getP()[prm.key] = v;
      };
      let ctl;
      switch (prm.type) {
        case 'number':
          ctl = numberInput(get, set, prm, onParam);
          break;
        case 'bool':
          ctl = boolInput(get, set, onParam);
          break;
        case 'select':
          ctl = selectInput(get, set, prm.options, onParam, (v) => {
            // fills：选中某项时把一组值填进别的参数，然后重画本卡片
            const f = prm.fills && (prm.fills[v] ?? prm.fills[String(v)]);
            if (f) {
              Object.assign(getP(), clone(f));
              queueMicrotask(renderBody);
            }
          });
          break;
        case 'multi':
          ctl = multiInput(get, set, prm.options, onParam);
          break;
        case 'table':
          ctl = tableInput(prm, getP, onParam);
          break;
        case 'code':
          ctl = codeInput(get, set, onParam);
          break;
        case 'text':
          ctl = textInput(get, set, { mono: prm.mono !== false }, onParam);
          break;
        default: {
          // 不认识的类型：按 JSON 文本编辑，保证新类型也能改
          const g = () => (typeof get() === 'string' ? get() : JSON.stringify(get()));
          const s = (v) => {
            try {
              set(JSON.parse(v));
            } catch {
              set(v);
            }
          };
          ctl = textInput(g, s, {}, onParam);
        }
      }
      const wide = prm.type === 'table' || prm.type === 'code' || prm.type === 'multi';
      const lab = h('label', { class: 'lbl', title: prm.help || null }, prm.label || prm.key);
      if (prm.type === 'bool') lab.addEventListener('click', (e) => { e.preventDefault(); ctl.click(); });
      return h(
        'div',
        { class: `prm t-${prm.type}${wide ? ' wide' : ''}`, dataset: { key: prm.key } },
        lab,
        h('div', { class: 'ctl' }, ctl, prm.help ? h('div', { class: 'help' }, prm.help) : null),
      );
    }

    function renderBody() {
      const tools = (mod.tools || []).map((t) =>
        h('button', { type: 'button', class: 'tool', onclick: () => app.runTool(mod, t) }, t.label),
      );
      const mainPrms = params.filter((x) => !x.advanced);
      const advPrms = params.filter((x) => x.advanced);
      const advBox = advPrms.length
        ? h(
            'details',
            { class: 'adv' },
            h(
              'summary',
              { class: 'adv-sum' },
              h('span', {}, `高级 / 历史选项（${advPrms.length} 项，一般不用改）`),
              h('span', { class: 'adv-chg', hidden: true }),
            ),
            h('div', { class: 'prms' }, advPrms.map(paramRow)),
          )
        : null;
      fill(
        body,
        h('p', { class: 'summary' }, mod.summary || ''),
        tools.length ? h('div', { class: 'tools' }, tools) : null,
        h('div', { class: 'prms' }, mainPrms.map(paramRow)),
        advBox,
        h(
          'div',
          { class: 'mfoot' },
          params.length ? h('button', { type: 'button', class: 'link', onclick: () => app.resetModule(mod) }, '恢复默认') : null,
          h('button', { type: 'button', class: 'link', onclick: () => app.locate(id) }, '在预览中定位'),
          h('span', { class: 'mid mono' }, `[${id}]`),
        ),
      );
      updateVisibility();
      updateDesc();
    }

    function updateDesc() {
      let t = mod.summary || '';
      if (typeof mod.describe === 'function') {
        try {
          t = mod.describe(getP(), app.describeCtx()) || t;
        } catch {
          /* describe 出错时退回 summary */
        }
      }
      desc.textContent = t;
      desc.title = t;
      desc.dataset.same = t === (mod.summary || '') ? '1' : '0'; // 和 summary 一样时展开后不重复显示
    }

    /** 生成之后刷新：开关 / 自动 / 未使用 / why */
    function refresh(resolved) {
      const on = !!resolved?.on?.[id];
      const w = resolved?.why?.[id] || '';
      el.classList.toggle('off', !on);
      if (mod.auto) {
        chip.textContent = on ? '自动' : '未使用';
        chip.className = 'chip ' + (on ? 'auto' : 'unused');
      } else if (sw) {
        const userOn = !!entry().on;
        sw.checked = userOn || !!w;
        sw.disabled = !!w && !userOn;
        // 普通模块靠开关表达状态；只有被别的模块需要而强制打开时显示「自动」
        chip.textContent = '自动';
        chip.className = 'chip auto';
        chip.hidden = !(w && !userOn);
      }
      why.textContent = w;
      why.hidden = !w;
      updateDesc();
    }

    setOpen(app.ui.open.has(id));
    return {
      el,
      refresh,
      renderBody,
      setOpen,
      flash() {
        el.classList.remove('flash');
        void el.offsetWidth;
        el.classList.add('flash');
      },
    };
  }

  /** 展开并滚动到某个模块卡片 */
  function focus(id) {
    const c = cards.get(id);
    if (!c) return false;
    c.setOpen(true);
    app.ui.open.add(id);
    app.saveUi();
    c.el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    c.flash();
    return true;
  }

  return {
    render,
    refresh(resolved) {
      for (const c of cards.values()) c.refresh(resolved);
    },
    rerender(id) {
      cards.get(id)?.renderBody();
    },
    focus,
  };
}
