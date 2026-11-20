// theme.js — 浅色 / 深色 / 跟随系统。普通脚本，在 <head> 里同步加载，首帧前就设好 data-theme，避免闪白。
// 记在 localStorage 'cvkit.theme'：'auto'（默认，跟随系统）| 'light' | 'dark'。
(function () {
  var KEY = 'cvkit.theme';
  var ORDER = ['auto', 'light', 'dark'];
  var LABEL = { auto: '主题：自动', light: '主题：浅色', dark: '主题：深色' };

  function get() {
    try {
      var v = localStorage.getItem(KEY);
      return ORDER.indexOf(v) >= 0 ? v : 'auto';
    } catch (e) {
      return 'auto';
    }
  }
  function apply(v) {
    var root = document.documentElement;
    if (v === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', v);
    var btn = document.getElementById('btnTheme');
    if (btn) {
      btn.textContent = LABEL[v];
      btn.title = '切换主题（自动 = 跟随系统的浅色/深色设置）';
    }
  }

  apply(get());

  document.addEventListener('DOMContentLoaded', function () {
    apply(get());
    var btn = document.getElementById('btnTheme');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var next = ORDER[(ORDER.indexOf(get()) + 1) % ORDER.length];
      try {
        localStorage.setItem(KEY, next);
      } catch (e) {}
      apply(next);
    });
  });
})();
