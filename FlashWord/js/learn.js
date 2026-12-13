/* 学习会话：先看词卡，再用键盘拼写；拼错的词会在本组末尾再考一次 */
(function () {
  'use strict';
  var FW = window.FW;
  var store = FW.store, bank = FW.wordbank, ui = FW.ui, audio = FW.audio;

  var MISTAKE_ROUND = 10; // 错词特训每轮词数
  var REVIEW_ROUND = 20;  // 复习每轮词数
  var EARLY_ROUND = 10;   // 提前复习每轮词数

  var SAY = {
    newWord: ['新词来啦！', '认识一下这位新朋友', '看仔细，等下要拼写哦'],
    reviewCard: ['先看一眼，再拼写', '这个词该复习了'],
    ok: ['太棒了！', '拼对了！', '稳！', '厉害！'],
    okHinted: ['拼对了', '对啦'],
    bad: ['差一点', '别灰心，看一眼答案', '没关系，记住它']
  };

  var el, body, foot, bar, progress, count;
  var S = null;        // 当前会话
  var input = null;    // 拼写输入框
  var composing = false;
  var lastTyped = 0;   // 上一次输入的字母数，用来判断是否新增了按键

  function $(id) { return document.getElementById(id); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function letters(word) { return word.replace(/-/g, ''); }
  function isActive() { return !!S; }

  function makeItem(id, kind, early) {
    var rec = store.get(id);
    var mode = store.state.settings.mode;
    return {
      w: bank.byId[id],
      kind: kind,                                              // new 新词 / review 复习
      early: !!early,                                          // 提前复习：拼对也不改变原定的复习间隔
      stage: kind === 'new' || rec.s !== 2 ? 'card' : 'spell', // 还没掌握的词先看词卡
      first: true,                                             // 是否为本组第一次考
      hinted: false,
      listen: mode === 'listen' || (mode === 'mixed' && Math.random() < 0.4)
    };
  }

  function start(kind) {
    var items = [];
    if (kind === 'daily') {
      var plan = store.plan();
      plan.review.forEach(function (id) { items.push(makeItem(id, 'review')); });
      plan.fresh.forEach(function (id) { items.push(makeItem(id, 'new')); });
    } else if (kind === 'review') {
      store.dueIds(REVIEW_ROUND).forEach(function (id) { items.push(makeItem(id, 'review')); });
    } else if (kind === 'early') {
      store.earlyIds(EARLY_ROUND).forEach(function (id) { items.push(makeItem(id, 'review', true)); });
    } else {
      store.mistakeIds().sort(function () { return Math.random() - 0.5; }).slice(0, MISTAKE_ROUND)
        .forEach(function (id) { items.push(makeItem(id, 'review')); });
    }
    if (!items.length) {
      ui.toast(kind === 'daily' ? '词库已经学完啦' : kind === 'review' ? '今天没有到期的复习' : kind === 'early' ? '没有可以提前复习的词' : '错词本是空的');
      return false;
    }
    S = {
      kind: kind,
      queue: items,
      total: items.length,
      done: 0,
      stage: '',
      cur: null,
      stats: { mastered: 0, reviewed: 0, correct: 0, wrong: 0, t0: Date.now() }
    };
    input = null;
    // 把焦点从触发按钮移到练习界面上，否则回车会再次触发那个按钮
    if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) {
      document.activeElement.blur();
    }
    el.hidden = false;
    document.body.classList.add('is-learning');
    foot.hidden = false;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    bar.style.width = '0%';
    next();
    return true;
  }

  function stop() {
    S = null;
    input = null;
    el.hidden = true;
    document.body.classList.remove('is-learning');
    audio.stop();
  }

  function next() {
    if (!S) return;
    var item = S.queue.shift();
    if (!item) { finish(); return; }
    S.cur = item;
    if (item.stage === 'card') renderCard(item); else renderSpell(item);
    updateProgress();
    body.scrollTop = 0;
  }

  function updateProgress() {
    var pct = Math.round((S.done / S.total) * 100);
    bar.style.width = pct + '%';
    progress.setAttribute('aria-valuenow', pct);
    count.textContent = Math.min(S.done + 1, S.total) + '/' + S.total;
  }

  function colsHtml(w) {
    return w.cols.map(function (c) {
      return '<li><b>' + ui.highlight(c.en, w.word) + '</b>' + (c.cn ? '<span>' + ui.esc(c.cn) + '</span>' : '') + '</li>';
    }).join('');
  }

  // ---------- 词卡 ----------
  function renderCard(item) {
    var w = item.w;
    S.stage = 'card';
    input = null;
    body.innerHTML =
      '<div class="stage">' +
        '<div class="talk"><div class="talk-mascot">' + ui.mascot('happy') + '</div>' +
          '<div class="bubble bubble--sm">' + pick(item.kind === 'new' ? SAY.newWord : SAY.reviewCard) + '</div></div>' +
        '<article class="card word-card">' +
          '<div class="word-head">' +
            '<div><h2 class="word-title">' + w.word + '</h2>' +
              '<div class="word-ipa">/' + ui.esc(w.ipa) + '/<span class="pos" style="margin-left:8px;margin-right:0">' + ui.esc(w.pos) + '</span></div></div>' +
            '<button class="round-btn" type="button" data-act="speak-word" aria-label="朗读单词" title="朗读单词 (1)">' + ui.icon('speaker', 26) + '</button>' +
          '</div>' +
          '<p class="word-cn">' + ui.esc(w.cn) + '</p>' +
          '<div class="word-tags"><span class="tag tag--lv' + w.level + '">' + bank.levelNames[w.level] + '</span>' +
            '<span class="tag">' + bank.themes[w.theme - 1] + '</span></div>' +
          '<div class="ex"><div class="ex-en">' + ui.highlight(w.ex, w.word) + '</div>' +
            '<div class="ex-cn">' + ui.esc(w.exCn) + '</div>' +
            '<button class="link-btn" type="button" data-act="speak-ex">' + ui.icon('speaker', 18) + '听例句 <kbd>2</kbd></button></div>' +
          '<ul class="cols">' + colsHtml(w) + '</ul>' +
        '</article>' +
      '</div>';
    foot.className = 'learn-foot';
    foot.innerHTML = '<div class="foot-inner">' +
      '<button class="btn btn--ghost" type="button" data-act="known">太简单，已认识</button>' +
      '<button class="btn btn--green" type="button" data-act="to-spell">记住了，拼写试试 <kbd>Enter</kbd></button></div>';
    if (store.state.settings.autoSpeak) audio.speak(w.word);
  }

  // ---------- 拼写 ----------
  function slotsHtml(word) {
    var html = '', k = 0;
    for (var i = 0; i < word.length; i++) {
      var ch = word.charAt(i);
      if (ch === '-') html += '<span class="slot slot--fixed">-</span>';
      else html += '<span class="slot" data-i="' + (k++) + '"></span>';
    }
    return html;
  }

  function renderSpell(item) {
    var w = item.w;
    var target = letters(w.word);
    var n = target.length;
    var slotW = n >= 15 ? 34 : n >= 11 ? 40 : 48;
    S.stage = 'spell';

    var bubble = item.listen
      ? '<div class="listen"><button class="round-btn big-speak" type="button" data-act="speak-word" aria-label="重听单词" title="重听 (1)">' + ui.icon('speaker', 32) + '</button>' +
        '<span>听发音，拼出这个单词<br>按 <kbd>1</kbd> 重听</span></div>'
      : '<div class="prompt-tags"><span class="pos">' + ui.esc(w.pos) + '</span><span class="tag tag--lv' + w.level + '">' + bank.levelNames[w.level] + '</span></div>' +
        '<h2 class="prompt-cn">' + ui.esc(w.cn) + '</h2>';
    var clue = '<div class="ex"><div class="ex-en">' + ui.blank(w.ex, w.word) + '</div>' +
      (item.listen ? '' : '<div class="ex-cn">' + ui.esc(w.exCn) + '</div>') + '</div>';

    body.innerHTML =
      '<div class="stage">' +
        '<div class="talk"><div class="talk-mascot" id="talk-mascot">' + ui.mascot('') + '</div>' +
          '<div class="bubble">' + bubble + '</div></div>' +
        clue +
        '<div class="slots" id="slots" style="--slot-w:' + slotW + 'px">' + slotsHtml(w.word) +
          '<input class="spell-input" id="spell-input" type="text" inputmode="latin" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="' + n + '" aria-label="输入单词拼写"></div>' +
        '<p class="ime-tip" id="ime-tip" hidden>检测到中文输入法，请按 Shift 切换到英文再输入</p>' +
        '<p class="ime-tip" id="spell-tip" hidden></p>' +
      '</div>';
    foot.className = 'learn-foot';
    foot.innerHTML = '<div class="foot-inner"><div class="tools">' +
      '<button class="btn btn--ghost btn--sm" type="button" data-act="hint">' + ui.icon('bulb', 20) + '提示 <kbd>Tab</kbd></button>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-act="reveal">' + ui.icon('eye', 20) + '看答案 <kbd>Ctrl+Enter</kbd></button></div>' +
      '<button class="btn btn--green" type="button" data-act="check">检查 <kbd>Enter</kbd></button></div>';

    input = $('spell-input');
    composing = false;
    lastTyped = 0;
    input.addEventListener('input', onInput);
    input.addEventListener('compositionstart', onCompStart);
    input.addEventListener('compositionend', onCompEnd);
    renderSlots();
    focusInput();
    if (item.listen || store.state.settings.autoSpeak) audio.speak(w.word);
  }

  function typed() { return input ? input.value.toLowerCase().replace(/[^a-z]/g, '') : ''; }

  function renderSlots() {
    var t = typed(), n = t.length;
    var slots = body.querySelectorAll('.slot[data-i]');
    for (var i = 0; i < slots.length; i++) {
      var s = slots[i];
      s.textContent = t.charAt(i) || '';
      s.classList.toggle('is-filled', i < n);
      s.classList.toggle('is-active', i === n);
    }
  }

  function focusInput() {
    if (input && !input.disabled) {
      try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
    }
  }

  function onInput() {
    if (!input) return;
    if (!composing) {
      var clean = typed();
      if (clean !== input.value) input.value = clean;
      if (clean.length > lastTyped) audio.sfx('key');
      else if (clean.length < lastTyped) audio.sfx('delete');
      lastTyped = clean.length;
    }
    renderSlots();
  }

  function onCompStart() {
    composing = true;
    var tip = $('ime-tip');
    if (tip) tip.hidden = false;
  }

  function onCompEnd() {
    composing = false;
    var tip = $('ime-tip');
    if (tip) tip.hidden = true;
    onInput();
  }

  function paintSlots(cls, target, t) {
    var slots = body.querySelectorAll('.slot[data-i]');
    for (var i = 0; i < slots.length; i++) {
      slots[i].classList.remove('is-active', 'is-filled');
      if (!target) {
        slots[i].classList.add(cls);
      } else {
        slots[i].classList.add(t.charAt(i) === target.charAt(i) ? 'is-ok' : 'is-bad');
      }
    }
  }

  function nudge(missing) {
    var slots = $('slots');
    if (slots) {
      slots.classList.remove('is-nudge');
      void slots.offsetWidth;
      slots.classList.add('is-nudge');
    }
    var tip = $('spell-tip');
    if (tip) {
      tip.textContent = '还差 ' + missing + ' 个字母';
      tip.hidden = false;
      window.clearTimeout(tip._timer);
      tip._timer = window.setTimeout(function () { tip.hidden = true; }, 1400);
    }
    focusInput();
  }

  function check() {
    if (!S || S.stage !== 'spell' || !input) return;
    var item = S.cur, target = letters(item.w.word), t = typed();
    if (t.length < target.length) { nudge(target.length - t.length); return; }
    if (t === target) succeed(item); else fail(item, t);
  }

  function succeed(item) {
    var clean = item.first && !item.hinted;
    if (item.first) {
      store.answer(item.w.id, { outcome: clean ? 'clean' : 'hinted', kind: item.kind, early: item.early });
      if (clean) { if (item.kind === 'new') S.stats.mastered++; else S.stats.reviewed++; }
      S.stats.correct++;
    }
    S.done++;
    paintSlots('is-ok');
    audio.sfx('correct');
    setMascot('happy', 'jump');
    showResult(true, item, clean);
    audio.speak(item.w.word);
  }

  function fail(item, t) {
    if (item.first) {
      store.answer(item.w.id, { outcome: 'wrong', kind: item.kind, early: item.early });
      S.stats.wrong++;
      S.queue.push({ w: item.w, kind: item.kind, stage: 'spell', first: false, hinted: false, listen: item.listen });
      S.total++;
    }
    paintSlots('is-bad', letters(item.w.word), t);
    audio.sfx('wrong');
    setMascot('sad', 'shake');
    showResult(false, item);
    audio.speak(item.w.word);
  }

  function hint() {
    if (!S || S.stage !== 'spell' || !input) return;
    var target = letters(S.cur.w.word), t = typed(), i = 0;
    while (i < t.length && t.charAt(i) === target.charAt(i)) i++;
    if (i >= target.length) return;
    input.value = target.slice(0, i + 1);
    lastTyped = input.value.length;
    S.cur.hinted = true;
    renderSlots();
    audio.sfx('tap');
    focusInput();
  }

  function reveal() {
    if (!S || S.stage !== 'spell') return;
    S.cur.hinted = true;
    fail(S.cur, typed());
  }

  function known() {
    if (!S || S.stage !== 'card') return;
    store.markKnown(S.cur.w.id);
    S.done++;
    audio.sfx('tap');
    next();
  }

  function toSpell() {
    if (!S || S.stage !== 'card') return;
    S.cur.stage = 'spell';
    renderSpell(S.cur);
  }

  function setMascot(mood, anim) {
    var m = $('talk-mascot');
    if (m) m.innerHTML = ui.mascot(mood, anim);
  }

  function showResult(ok, item, clean) {
    var w = item.w;
    S.stage = 'result';
    if (input) { input.disabled = true; input = null; }

    var head, note = '', btn;
    if (ok) {
      if (!item.first) { head = '这次对了！'; note = '多写几遍就记住啦'; }
      else if (clean) { head = pick(SAY.ok); }
      else { head = pick(SAY.okHinted); note = '用了提示，这个词不算掌握，明天再练一次'; }
      btn = '<button class="btn btn--green" type="button" data-act="next">继续 <kbd>Enter</kbd></button>';
    } else {
      head = pick(SAY.bad);
      note = item.first ? '稍后会再考你一次' : '明天会再复习这个词';
      btn = '<button class="btn btn--red" type="button" data-act="next">记住了，继续 <kbd>Enter</kbd></button>';
    }

    foot.className = 'learn-foot ' + (ok ? 'is-ok' : 'is-bad');
    foot.innerHTML = '<div class="foot-inner"><div class="result-main"><strong>' + head + '</strong>' +
      '<div class="result-word">' + w.word + '<i>/' + ui.esc(w.ipa) + '/</i>' +
        '<button class="round-btn" type="button" data-act="speak-word" aria-label="朗读单词">' + ui.icon('speaker', 20) + '</button></div>' +
      '<p><span class="pos">' + ui.esc(w.pos) + '</span>' + ui.esc(w.cn) + '</p>' +
      '<div class="result-ex"><div>' + ui.highlight(w.ex, w.word) + '</div><div>' + ui.esc(w.exCn) + '</div></div>' +
      (note ? '<p class="result-note">' + note + '</p>' : '') +
      '</div>' + btn + '</div>';
    updateProgress();
  }

  // ---------- 完成 ----------
  function finish() {
    var st = S.stats;
    var secs = Math.max(1, Math.round((Date.now() - st.t0) / 1000));
    var mm = Math.floor(secs / 60), ss = secs % 60;
    var time = mm + ':' + (ss < 10 ? '0' : '') + ss;
    var total = st.correct + st.wrong;
    var acc = total ? Math.round((st.correct / total) * 100) : 100;
    var goal = store.state.settings.dailyGoal;
    var done = store.masteredToday();
    var title, sub;

    S.stage = 'finish';
    if (S.kind === 'daily') {
      title = '本组完成！';
      sub = done >= goal ? '今日目标 ' + goal + ' 词已达成，明天见！' : '今日已掌握 ' + done + ' / ' + goal + ' 词';
    } else if (S.kind === 'review' || S.kind === 'early') {
      var leftDue = store.dueIds().length;
      title = S.kind === 'early' ? '提前复习完成！' : '本轮复习完成！';
      sub = leftDue ? '还有 ' + leftDue + ' 个词到期，可以再来一组' : '今天的复习都完成啦！';
    } else {
      var left = store.mistakeIds().length;
      title = '错词特训完成！';
      sub = left ? '错词本还剩 ' + left + ' 个词' : '错词本清空啦！';
    }

    body.innerHTML = '<div class="finish">' + ui.mascot('happy') +
      '<h2>' + title + '</h2><p class="finish-sub">' + sub + '</p>' +
      '<div class="stats">' +
        '<div class="stat"><b>' + st.mastered + '</b><span>新掌握</span></div>' +
        '<div class="stat"><b>' + st.reviewed + '</b><span>复习通过</span></div>' +
        '<div class="stat"><b>' + acc + '%</b><span>一次正确率</span></div>' +
      '</div>' +
      '<p class="finish-sub">用时 ' + time + ' · 连续学习 ' + store.streakCount() + ' 天</p>' +
      '<div class="finish-actions">' +
        '<button class="btn btn--ghost" type="button" data-act="go-home">回首页</button>' +
        '<button class="btn btn--green" type="button" data-act="again">' + (S.kind === 'daily' ? '再学一组' : S.kind === 'mistakes' ? '再来一轮' : '再复习一组') + '</button>' +
      '</div></div>';
    foot.className = 'learn-foot';
    foot.innerHTML = '';
    foot.hidden = true;
    bar.style.width = '100%';
    progress.setAttribute('aria-valuenow', 100);
    count.textContent = '';
    body.scrollTop = 0;
    audio.sfx('finish');
    ui.confetti();
  }

  function quit() {
    if (!S) return;
    if (S.stage === 'finish') { goHome(); return; }
    ui.confirm({ title: '退出本组练习？', text: '已经完成的单词进度会保留。', ok: '退出', cancel: '继续练习' }).then(function (yes) {
      if (yes) goHome();
      else focusInput();
    });
  }

  function goHome() {
    stop();
    FW.app.refresh();
  }

  function act(name) {
    if (!S) return;
    if (name === 'speak-word') audio.speak(S.cur.w.word);
    else if (name === 'speak-ex') audio.speak(S.cur.w.ex);
    else if (name === 'known') known();
    else if (name === 'to-spell') toSpell();
    else if (name === 'hint') hint();
    else if (name === 'reveal') reveal();
    else if (name === 'check') check();
    else if (name === 'next') next();
    else if (name === 'go-home') goHome();
    else if (name === 'again') { var kind = S.kind; stop(); start(kind); return; }
    if (S && S.stage === 'spell') focusInput();
  }

  function onKey(e) {
    if (!S) return;
    if (e.isComposing || e.keyCode === 229) return;
    if (document.querySelector('dialog[open]')) return; // 对话框打开时，键盘全部交给对话框

    if (e.key === 'Escape') {
      e.preventDefault();
      quit();
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) {
      if (S.stage === 'spell' && e.key === 'Enter') { e.preventDefault(); reveal(); }
      return;
    }

    // 焦点在按钮上时，回车/空格交给按钮自己处理，避免触发两次
    var onButton = !!(e.target && e.target.closest && e.target.closest('button, a'));

    if (S.stage === 'card') {
      if ((e.key === 'Enter' || e.key === ' ') && !onButton) { e.preventDefault(); toSpell(); }
      else if (e.key === '1') audio.speak(S.cur.w.word);
      else if (e.key === '2') audio.speak(S.cur.w.ex);
    } else if (S.stage === 'spell') {
      if (e.key === 'Enter') { e.preventDefault(); check(); }
      else if (e.key === 'Tab') { e.preventDefault(); hint(); }
      else if (e.key === '1') { e.preventDefault(); audio.speak(S.cur.w.word); }
      else if (e.key === '2') { e.preventDefault(); audio.speak(S.cur.w.ex); }
    } else if (S.stage === 'result') {
      if ((e.key === 'Enter' || e.key === ' ') && !onButton) { e.preventDefault(); next(); }
    }
  }

  function init() {
    el = $('learn');
    body = $('learn-body');
    foot = $('learn-foot');
    bar = $('learn-bar');
    progress = $('learn-progress');
    count = $('learn-count');

    el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-act]') : null;
      if (b) act(b.getAttribute('data-act'));
      else if (S && S.stage === 'spell' && !(e.target.closest && e.target.closest('button'))) focusInput();
    });
    // 鼠标点按钮时不抢走输入框的焦点
    el.addEventListener('mousedown', function (e) {
      if (e.target.closest && e.target.closest('button')) e.preventDefault();
    });
    $('learn-quit').addEventListener('click', quit);
    document.addEventListener('keydown', onKey);
  }

  FW.learn = { init: init, start: start, stop: stop, isActive: isActive };
})();
