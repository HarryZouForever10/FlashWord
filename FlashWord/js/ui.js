/* 界面小工具：图标、吉祥物、提示条、确认框、彩带，以及单词高亮 */
(function () {
  'use strict';
  var FW = (window.FW = window.FW || {});

  var ICONS = {
    home: '<path d="M3.5 11.5 12 4l8.5 7.5"/><path d="M5.5 10v9a1 1 0 0 0 1 1h3.7v-5.5h3.6V20h3.7a1 1 0 0 0 1-1v-9"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v14.5H6.5A2.5 2.5 0 0 0 4 20z"/><path d="M4 20a2.5 2.5 0 0 1 2.5-2.5H20V21H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M8.5 7.5h7M8.5 11h4.5"/>',
    mistakes: '<path d="M5.5 3.5h13a1 1 0 0 1 1 1V21l-3.75-2.6L12 21l-3.75-2.6L4.5 21V4.5a1 1 0 0 1 1-1z"/><path d="M9.5 8l5 5M14.5 8l-5 5"/>',
    review: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4.5V9H8"/><path d="M12 7.5V12l3 2"/>',
    settings: '<path d="M4 7h9M18.5 7H20M4 12h3M12.5 12H20M4 17h11M20 17h0"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="9.5" cy="12" r="2.5"/><circle cx="17.5" cy="17" r="2.5"/>',
    flame: '<path d="M12 3c.8 3.2 5 5.2 5 10.2a5 5 0 0 1-10 0c0-1.9.7-3.2 1.7-4.3.3 1.4 1 2.2 1.9 2.4C10.2 8.6 10.4 5.6 12 3z"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
    speaker: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    bulb: '<path d="M9.5 17.5h5M10.5 20.5h3"/><path d="M12 3.5a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2.2h5c.1-1 .5-1.7 1.1-2.2A6 6 0 0 0 12 3.5z"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4.5 4.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5"/>',
    download: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14"/>',
    upload: '<path d="M12 15.5v-11M7.5 8.5 12 4l4.5 4.5M5 19.5h14"/>'
  };

  function icon(name, size) {
    var s = size || 22;
    return '<svg class="ico" viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>';
  }

  function hydrateIcons(root) {
    (root || document).querySelectorAll('[data-ico]').forEach(function (el) {
      el.innerHTML = icon(el.getAttribute('data-ico'), Number(el.getAttribute('data-size')) || 22);
      el.removeAttribute('data-ico');
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  // 例句里单词的词干：去掉结尾的 e，y 变 i，用来匹配 -ed / -s / -ing 等屈折形式
  function stemOf(word) {
    var s = word;
    if (s.length > 4 && /e$/.test(s)) s = s.slice(0, -1);
    if (s.length > 3 && /y$/.test(s)) s = s.slice(0, -1) + 'i';
    return s;
  }

  // 在文本里找到单词（先找原形，再找词干加词尾），返回起止位置
  function findWord(text, word) {
    var m = new RegExp('(^|[^a-zA-Z])(' + escapeRe(word) + ')(?![a-zA-Z])', 'i').exec(text);
    if (m) return [m.index + m[1].length, m.index + m[1].length + m[2].length];
    var stem = stemOf(word);
    if (stem.length >= 3) {
      m = new RegExp('(^|[^a-zA-Z])(' + escapeRe(stem) + '[a-z]*)', 'i').exec(text);
      if (m) return [m.index + m[1].length, m.index + m[1].length + m[2].length];
    }
    return null;
  }

  function highlight(text, word) {
    var r = findWord(text, word);
    if (!r) return esc(text);
    return esc(text.slice(0, r[0])) + '<mark>' + esc(text.slice(r[0], r[1])) + '</mark>' + esc(text.slice(r[1]));
  }

  // 拼写练习时把例句里的单词挖空
  function blank(text, word) {
    var r = findWord(text, word);
    if (!r) return esc(text);
    var under = text.slice(r[0], r[1]).replace(/[a-zA-Z]/g, '_');
    return esc(text.slice(0, r[0])) + '<span class="blank">' + under + '</span>' + esc(text.slice(r[1]));
  }

  // ---- 吉祥物：原创的橙色小狐狸"闪闪" ----
  var MASCOT = [
    '<ellipse cx="100" cy="202" rx="58" ry="8" fill="#000" opacity=".08"/>',
    '<g class="m-all">',
      '<g class="arm arm-l"><ellipse cx="29" cy="134" rx="15" ry="11" fill="#ffb627" stroke="#e07a00" stroke-width="5"/></g>',
      '<g class="arm arm-r"><ellipse cx="171" cy="134" rx="15" ry="11" fill="#ffb627" stroke="#e07a00" stroke-width="5"/></g>',
      '<path d="M44 66 54 20l38 30z" fill="#ff9f1c" stroke="#e07a00" stroke-width="5" stroke-linejoin="round"/>',
      '<path d="M156 66 146 20l-38 30z" fill="#ff9f1c" stroke="#e07a00" stroke-width="5" stroke-linejoin="round"/>',
      '<path d="M55 50l5-17 17 14z" fill="#ffe0ad"/>',
      '<path d="M145 50l-5-17-17 14z" fill="#ffe0ad"/>',
      '<ellipse cx="74" cy="190" rx="20" ry="11" fill="#ff9f1c" stroke="#e07a00" stroke-width="5"/>',
      '<ellipse cx="126" cy="190" rx="20" ry="11" fill="#ff9f1c" stroke="#e07a00" stroke-width="5"/>',
      '<ellipse cx="100" cy="116" rx="74" ry="76" fill="#ffb627" stroke="#e07a00" stroke-width="5"/>',
      '<ellipse cx="100" cy="148" rx="42" ry="32" fill="#ffe7b0"/>',
      '<ellipse cx="46" cy="128" rx="11" ry="7" fill="#ff8fa3" opacity=".75"/>',
      '<ellipse cx="154" cy="128" rx="11" ry="7" fill="#ff8fa3" opacity=".75"/>',
      '<g class="eyes-open"><g class="pupils">',
        '<circle cx="72" cy="100" r="21" fill="#fff" stroke="#e07a00" stroke-width="3"/>',
        '<circle cx="128" cy="100" r="21" fill="#fff" stroke="#e07a00" stroke-width="3"/>',
        '<circle cx="76" cy="103" r="10" fill="#3b2a1a"/>',
        '<circle cx="132" cy="103" r="10" fill="#3b2a1a"/>',
        '<circle cx="80" cy="99" r="3.6" fill="#fff"/>',
        '<circle cx="136" cy="99" r="3.6" fill="#fff"/>',
      '</g></g>',
      '<g class="eyes-happy"><path d="M55 104q17-18 34 0M111 104q17-18 34 0" fill="none" stroke="#3b2a1a" stroke-width="6" stroke-linecap="round"/></g>',
      '<g class="brows"><path d="M52 78l34 8M148 78l-34 8" fill="none" stroke="#3b2a1a" stroke-width="5" stroke-linecap="round"/></g>',
      '<path class="mouth-idle" d="M89 131q11 11 22 0" fill="none" stroke="#3b2a1a" stroke-width="5" stroke-linecap="round"/>',
      '<path class="mouth-happy" d="M84 128q16 26 32 0z" fill="#b23a48" stroke="#3b2a1a" stroke-width="5" stroke-linejoin="round"/>',
      '<path class="mouth-sad" d="M89 141q11-10 22 0" fill="none" stroke="#3b2a1a" stroke-width="5" stroke-linecap="round"/>',
    '</g>'
  ].join('');

  function mascot(mood, anim) {
    var cls = 'mascot' + (mood ? ' is-' + mood : '') + (anim ? ' is-' + anim : '');
    return '<svg class="' + cls + '" viewBox="0 0 200 212" role="img" aria-label="吉祥物闪闪">' + MASCOT + '</svg>';
  }

  function toast(msg, ms) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('is-on');
    window.clearTimeout(t._timer);
    t._timer = window.setTimeout(function () { t.classList.remove('is-on'); }, ms || 2200);
  }

  function confirm(opts) {
    return new Promise(function (resolve) {
      var dlg = document.getElementById('confirm-dlg');
      var yes = document.getElementById('confirm-yes');
      var no = document.getElementById('confirm-no');
      document.getElementById('confirm-title').textContent = opts.title || '确认';
      document.getElementById('confirm-text').textContent = opts.text || '';
      yes.textContent = opts.ok || '确定';
      no.textContent = opts.cancel || '取消';
      yes.className = 'btn ' + (opts.danger === false ? 'btn--green' : 'btn--red');

      function done(v) {
        yes.removeEventListener('click', onYes);
        no.removeEventListener('click', onNo);
        dlg.removeEventListener('cancel', onCancel);
        if (dlg.open) dlg.close();
        resolve(v);
      }
      function onYes() { done(true); }
      function onNo() { done(false); }
      function onCancel() { done(false); }
      yes.addEventListener('click', onYes);
      no.addEventListener('click', onNo);
      dlg.addEventListener('cancel', onCancel);
      dlg.showModal();
      no.focus();
    });
  }

  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function confetti() {
    if (reducedMotion()) return;
    var host = document.createElement('div');
    host.className = 'confetti';
    var colors = ['#58cc02', '#1cb0f6', '#ffc800', '#ff9600', '#ce82ff', '#ff4b4b'];
    for (var i = 0; i < 48; i++) {
      var p = document.createElement('i');
      p.style.left = (Math.random() * 100) + '%';
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 0.35) + 's';
      p.style.animationDuration = (1.6 + Math.random() * 1.2) + 's';
      p.style.setProperty('--dx', ((Math.random() - 0.5) * 240) + 'px');
      p.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      host.appendChild(p);
    }
    document.body.appendChild(host);
    window.setTimeout(function () { host.remove(); }, 3400);
  }

  FW.ui = {
    icon: icon,
    hydrateIcons: hydrateIcons,
    esc: esc,
    highlight: highlight,
    blank: blank,
    mascot: mascot,
    toast: toast,
    confirm: confirm,
    confetti: confetti
  };
})();
