// dialog.js — 自己画的模态框和提示条（不用浏览器原生 alert/confirm/prompt，便于测试、也不阻塞页面）
import { h } from './dom.js';

const stack = []; // 打开中的模态框（最上面的在最后）

export const modalOpen = () => stack.length > 0;

/**
 * 打开模态框，返回 Promise：点按钮 → 按钮的 value；Esc / 点遮罩 → null。
 *   buttons: [{ label, value, primary, danger, check() → 为 false 时不关闭 }]
 */
export function modal({ title, body, buttons = [{ label: '确定', value: true, primary: true }], wide = false, cls = '' }) {
  return new Promise((resolve) => {
    const back = h('div', { class: 'modal-back' });
    const foot = h('div', { class: 'modal-foot' });
    const box = h(
      'div',
      { class: `modal ${wide ? 'wide' : ''} ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'modal-head' }, title),
      h('div', { class: 'modal-body' }, body),
      foot,
    );
    back.append(box);

    const close = (v) => {
      const i = stack.indexOf(back);
      if (i >= 0) stack.splice(i, 1);
      document.removeEventListener('keydown', onKey, true);
      back.remove();
      resolve(v);
    };
    let primary = null;
    for (const b of buttons) {
      const btn = h(
        'button',
        {
          type: 'button',
          class: [b.primary ? 'primary' : '', b.danger ? 'danger' : ''].join(' ').trim() || null,
          onclick: () => {
            if (b.check && !b.check()) return;
            close(b.value ?? null);
          },
        },
        b.label,
      );
      if (b.primary && !primary) primary = btn;
      foot.append(btn);
    }

    function onKey(e) {
      if (stack[stack.length - 1] !== back) return; // 只有最上层响应
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(null);
      } else if (e.key === 'Enter' && primary && e.target.tagName === 'INPUT' && !['checkbox', 'radio', 'file'].includes(e.target.type)) {
        e.preventDefault();
        primary.click();
      }
    }
    document.addEventListener('keydown', onKey, true);
    back.addEventListener('mousedown', (e) => {
      if (e.target === back) close(null);
    });

    document.body.append(back);
    stack.push(back);
    const first = box.querySelector('.modal-body input:not([type=checkbox]):not([type=radio]):not([type=file]), .modal-body textarea');
    (first || primary || foot.querySelector('button'))?.focus();
    if (first && first.select && first.tagName === 'INPUT') first.select();
  });
}

/** 只有"知道了"按钮 */
export function alertBox(title, content) {
  return modal({ title, body: content, buttons: [{ label: '知道了', value: true, primary: true }] });
}

/** 确定 / 取消 → true / false */
export async function confirmBox(title, content, okLabel = '确定', { danger = false } = {}) {
  const v = await modal({
    title,
    body: content,
    buttons: [
      { label: okLabel, value: true, primary: !danger, danger },
      { label: '取消', value: false },
    ],
  });
  return v === true;
}

/** 单行输入 → 字符串；取消 → null。validate(v) 返回错误文字或空 */
export async function promptBox(title, label, value = '', { placeholder = '', validate = null, okLabel = '确定' } = {}) {
  const input = h('input', { type: 'text', class: 'full', value, placeholder, spellcheck: 'false' });
  const err = h('div', { class: 'field-err' });
  const check = () => {
    const m = validate ? validate(input.value) : '';
    err.textContent = m || '';
    return !m;
  };
  input.addEventListener('input', check);
  const v = await modal({
    title,
    body: [h('label', { class: 'stack' }, h('span', {}, label), input), err],
    buttons: [
      { label: okLabel, value: 'ok', primary: true, check },
      { label: '取消', value: null },
    ],
  });
  return v === 'ok' ? input.value : null;
}

/** 右下角提示条。kind: info | ok | warn | error */
export function toast(msg, kind = 'info', ms = 3800) {
  const host = document.getElementById('toasts');
  if (!host) return;
  const t = h('div', { class: `toast ${kind}`, role: 'status' }, msg);
  t.addEventListener('click', () => t.remove());
  host.append(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}
