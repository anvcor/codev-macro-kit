// preview.js — 右侧预览：错误 / 提示、每个生成文件一个标签页、带行号和简单着色的 <pre>、复制 / 下载单个文件
// 编辑后重新生成时，和上一次相比变了的行会高亮，并滚到第一处变化。
import { h, esc, copyText } from './dom.js';

/* ---------------- 简单着色（只着色 .seq；纯展示用，不影响生成内容） ---------------- */

const TOK = /("[^"]*"?|'[^']*'?)|(\^[A-Za-z_]\w*)|(@[A-Za-z_]\w*)|\b(AUT|GO|IF|ELS|END|FOR|WHILE|IN|LCL|GBL)\b/g;

function hlCode(code) {
  let out = '';
  let last = 0;
  TOK.lastIndex = 0;
  for (let m; (m = TOK.exec(code)); ) {
    out += esc(code.slice(last, m.index));
    const cls = m[1] ? 's' : m[2] ? 'v' : m[3] ? 'f' : 'k';
    out += `<span class="${cls}">${esc(m[0])}</span>`;
    last = TOK.lastIndex;
  }
  return out + esc(code.slice(last));
}

/** 行尾注释从第一个不在引号里的 ! 开始 */
function splitComment(line) {
  let q = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === q) q = null;
    } else if (c === '"' || c === "'") q = c;
    else if (c === '!') return [line.slice(0, i), line.slice(i)];
  }
  return [line, ''];
}

const MARK = /^(\s*)(! ---- \[([\w.-]+)\].*)$/;

function hlSeqLine(line) {
  const t = line.trimStart();
  if (t.startsWith('!')) {
    const m = MARK.exec(line);
    if (m) return `${esc(m[1])}<span class="mk" data-id="${esc(m[3])}" title="点击跳到模块">${esc(m[2])}</span>`;
    if (/^!\s*={8,}/.test(t)) return `<span class="sec">${esc(line)}</span>`;
    return `<span class="c">${esc(line)}</span>`;
  }
  const [code, cm] = splitComment(line);
  return hlCode(code) + (cm ? `<span class="c">${esc(cm)}</span>` : '');
}

const splitLines = (text) => String(text).replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');

/* ---------------- 预览组件 ---------------- */

/**
 * app 需要提供：onMarker(id)（点分块标记时调用）、toast(msg, kind)、downloadText(name, text)
 */
export function createPreview(root, app) {
  const msgs = h('div', { class: 'msgs', id: 'msgs' });
  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  const info = h('span', { class: 'pinfo mono' });
  const copyBtn = h('button', { type: 'button', class: 'small', onclick: () => copyFile(current()) }, '复制');
  const dlBtn = h('button', { type: 'button', class: 'small', onclick: () => { const f = current(); if (f) app.downloadText(f.name, f.text); } }, '下载此文件');
  const bar = h('div', { class: 'pbar' }, info, h('span', { class: 'grow' }), copyBtn, dlBtn);
  const pre = h('pre', { class: 'code', tabindex: '0' });
  root.replaceChildren(h('div', { class: 'phead2' }, h('span', { class: 'mtitle' }, '预览'), h('span', { class: 'grow' }), h('span', { class: 'muted small', id: 'genInfo' })), msgs, tabs, bar, pre);

  let result = null;
  let active = '@macro'; // 宏文件名随版本变，用固定键
  const prev = new Map(); // 键 → 上一次的行（用来标出变化）

  const keyOf = (f) => (f.kind === 'macro' ? '@macro' : f.name);
  const current = () => {
    const fs = result?.files || [];
    return fs.find((f) => keyOf(f) === active) || fs[0] || null;
  };

  async function copyFile(f) {
    if (!f) return;
    const ok = await copyText(f.text);
    app.toast(ok ? `已复制 ${f.name}` : '复制失败（浏览器不允许访问剪贴板）', ok ? 'ok' : 'error', 2000);
  }

  pre.addEventListener('click', (e) => {
    const mk = e.target.closest('.mk');
    if (mk) app.onMarker(mk.dataset.id);
  });

  function drawMsgs() {
    const { errors = [], warnings = [] } = result || {};
    msgs.replaceChildren(
      ...errors.map((e) => h('div', { class: 'msg err' }, h('b', {}, '错误'), ' ', e)),
      ...warnings.map((w) => h('div', { class: 'msg warn' }, h('b', {}, '提示'), ' ', w)),
    );
    msgs.hidden = !errors.length && !warnings.length;
  }

  function drawTabs() {
    const fs = result?.files || [];
    const cur = current();
    tabs.replaceChildren(
      ...fs.map((f) => {
        const isCur = f === cur;
        const t = h(
          'div',
          { class: `tab k-${f.kind || 'other'}${isCur ? ' active' : ''}`, role: 'tab', 'aria-selected': String(isCur), title: f.name },
          h('button', { type: 'button', class: 'tab-name', onclick: () => select(keyOf(f)) }, f.name),
          h('button', { type: 'button', class: 'tab-copy', title: `复制 ${f.name}`, 'aria-label': `复制 ${f.name}`, onclick: () => copyFile(f) }, '⧉'),
        );
        return t;
      }),
    );
  }

  function drawCode(fromEdit) {
    const f = current();
    if (!f) {
      pre.innerHTML = '';
      info.textContent = '';
      return;
    }
    const key = keyOf(f);
    const lines = splitLines(f.text);
    const old = fromEdit ? prev.get(key) : null;
    let pool = null;
    if (old) {
      pool = new Map();
      for (const l of old) pool.set(l, (pool.get(l) || 0) + 1);
    }
    const isSeq = /\.seq$/i.test(f.name);
    let firstChg = -1;
    const html = lines
      .map((l, i) => {
        let chg = false;
        if (pool) {
          const n = pool.get(l) || 0;
          if (n > 0) pool.set(l, n - 1);
          else if (l.trim()) {
            chg = true;
            if (firstChg < 0) firstChg = i;
          }
        }
        return `<span class="ln${chg ? ' chg' : ''}">${isSeq ? hlSeqLine(l) : esc(l)}</span>`;
      })
      .join('');
    const keepTop = pre.dataset.key === key ? pre.scrollTop : 0;
    pre.innerHTML = html;
    pre.dataset.key = key;
    pre.scrollTop = keepTop;
    const bytes = new TextEncoder().encode(f.text).length;
    info.textContent = `${f.name} · ${lines.length} 行 · ${bytes.toLocaleString()} 字节 · UTF-8 ${/\r\n/.test(f.text) ? 'CRLF' : 'LF'}`;
    if (firstChg >= 0) scrollToLine(pre.children[firstChg]);
  }

  /** 行不在可见范围内时滚过去（只滚 pre，不动整页） */
  function scrollToLine(el) {
    if (!el) return;
    const top = el.offsetTop;
    if (top < pre.scrollTop + 8 || top > pre.scrollTop + pre.clientHeight - 30) pre.scrollTop = Math.max(0, top - pre.clientHeight / 3);
  }

  function remember() {
    for (const f of result?.files || []) prev.set(keyOf(f), splitLines(f.text));
  }

  function select(key) {
    active = key;
    drawTabs();
    drawCode(false);
  }

  return {
    /** 新的 build() 结果；fromEdit = 由用户编辑触发（标出变化的行） */
    update(r, { fromEdit = false } = {}) {
      result = r;
      if (!(r.files || []).some((f) => keyOf(f) === active)) active = '@macro'; // 文件没了就回到宏
      drawMsgs();
      drawTabs();
      drawCode(fromEdit);
      remember();
    },
    /** 切到宏，滚到某个模块的分块标记 */
    locate(id) {
      select('@macro');
      const mk = pre.querySelector(`.mk[data-id="${CSS.escape(id)}"]`);
      if (!mk) return false;
      const ln = mk.closest('.ln');
      pre.scrollTop = Math.max(0, ln.offsetTop - 12);
      ln.classList.remove('flash');
      void ln.offsetWidth;
      ln.classList.add('flash');
      return true;
    },
    get active() {
      return active;
    },
    select,
  };
}
