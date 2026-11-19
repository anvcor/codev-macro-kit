// dom.js — 建 DOM 元素的小工具（不依赖任何框架）

/**
 * h('div', { class: 'x', onclick: fn, dataset: { id } }, child1, [child2, ...])
 * - on* 函数 → addEventListener
 * - value / checked / disabled 等布尔或非字符串值 → 直接设属性（property）
 * - null / undefined / false 的属性和子节点被忽略
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (v === true) {
      if (k in el) el[k] = true;
      else el.setAttribute(k, '');
    } else el.setAttribute(k, v);
  }
  append(el, children);
  return el;
}

/** 清空 el 再放入子节点（和 h() 一样跳过 null / false；原生 replaceChildren 会把 null 变成文字 "null"） */
export function fill(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** HTML 转义 */
export function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

/** 深拷贝（配置都是 JSON） */
export const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/** 两个值"相等"：严格相等或字符串相等（select 的 2 和 "2"） */
export const sameVal = (a, b) => a === b || (a != null && b != null && String(a) === String(b));

/** 复制文本到剪贴板（无权限时退回 execCommand） */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = h('textarea', { style: { position: 'fixed', left: '-9999px' } });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}
