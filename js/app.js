/* 页面路由与各页面渲染：首页、词库、错词本、设置 */
(function () {
  'use strict';
  var FW = window.FW;
  var store = FW.store, bank = FW.wordbank, ui = FW.ui, audio = FW.audio;

  var PAGES = ['home', 'review', 'words', 'mistakes', 'settings'];
  var STATUS_NAME = { new: '未学', learning: '学习中', mastered: '已掌握' };
  var page = 'home';
  var filter = { q: '', status: 'all', level: 'all' };
  var searchTimer = null;
  var goalFirst = false;

  function $(id) { return document.getElementById(id); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function statusOf(rec) { return rec.s === 2 ? 'mastered' : rec.s === 1 ? 'learning' : 'new'; }

  // ---------- 导航 ----------
  function navigate(p) {
    page = PAGES.indexOf(p) < 0 ? 'home' : p;
    PAGES.forEach(function (name) { $('page-' + name).hidden = name !== page; });
    document.querySelectorAll('[data-nav]').forEach(function (b) {
      var on = b.getAttribute('data-nav') === page;
      b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    refresh();
    window.scrollTo(0, 0);
  }

  function refresh() {
    renderChrome();
    if (page === 'home') renderHome();
    else if (page === 'review') renderReview();
    else if (page === 'words') renderWords();
    else if (page === 'mistakes') renderMistakes();
    else if (page === 'settings') renderSettings();
  }

  function renderChrome() {
    var s = store.state.settings;
    var done = store.masteredToday();
    var streak = store.streakCount();
    var counts = store.counts();
    var mistakes = counts.mistakes;
    $('side-streak').textContent = streak;
    $('top-streak').textContent = streak;
    $('side-goal').textContent = done + '/' + s.dailyGoal;
    $('top-goal').textContent = done + '/' + s.dailyGoal;
    var badge = $('nav-mistakes');
    badge.hidden = !mistakes;
    badge.textContent = mistakes;
    var dueBadge = $('nav-review');
    dueBadge.hidden = !counts.due;
    dueBadge.textContent = counts.due;
  }

  // ---------- 首页 ----------
  function renderHome() {
    var plan = store.plan();
    var counts = store.counts();
    var pct = Math.min(100, Math.round((plan.done / plan.goal) * 100));
    var hello, cta, sub;

    if (plan.remain <= 0) hello = pick(['今日目标已达成！要不要加练一组？', '太厉害了，今天的词都拿下了！']);
    else if (plan.done === 0) hello = pick(['嗨！今天想拿下 ' + plan.goal + ' 个词？', '新的一天，先热热身吧！']);
    else hello = '还差 ' + plan.remain + ' 个词就达标啦，冲！';

    if (plan.fresh.length) {
      cta = plan.remain > 0 ? '开始学习' : '再学一组';
      sub = (plan.remain > 0 ? '新词 ' : '加练 ') + plan.fresh.length + ' · 复习 ' + plan.review.length;
    } else if (plan.review.length) {
      cta = '开始复习';
      sub = '到期复习 ' + plan.review.length + ' 词';
    } else {
      cta = '词库已学完';
      sub = '可以在设置里换难度或重置进度';
    }

    $('home-mascot').innerHTML = ui.mascot(plan.remain <= 0 ? 'happy' : '');
    $('home-hello').textContent = hello;
    $('goal-done').textContent = plan.done;
    $('goal-total').textContent = plan.goal;
    $('goal-bar').style.width = pct + '%';
    $('goal-progress').setAttribute('aria-valuenow', pct);
    $('goal-foot').innerHTML = '<span>连续学习 <b>' + store.streakCount() + '</b> 天</span>' +
      '<span>累计掌握 <b>' + counts.mastered + '</b> 词</span>' +
      '<button class="link-btn" type="button" data-goto="review">待复习 <b>' + counts.due + '</b> 词</button>';

    var start = $('start-btn');
    start.innerHTML = '<span>' + cta + '</span><small>' + sub + '</small>';
    start.disabled = !plan.fresh.length && !plan.review.length;

    $('home-stats').innerHTML =
      '<div class="stat"><b>' + store.unseenCount() + '</b><span>未学</span></div>' +
      '<div class="stat"><b>' + counts.mistakes + '</b><span>错词</span></div>' +
      '<div class="stat"><b>' + counts.learning + '</b><span>学习中</span></div>' +
      '<div class="stat"><b>' + counts.mastered + '</b><span>已掌握</span></div>';
  }

  // ---------- 词条 ----------
  function rowHtml(w) {
    var rec = store.get(w.id);
    var st = statusOf(rec);
    var action = rec.s === 2
      ? '<button class="btn btn--ghost btn--sm" type="button" data-row-act="reset">重置为未学</button>'
      : '<button class="btn btn--green btn--sm" type="button" data-row-act="known">标记为已掌握</button>';
    var cols = w.cols.map(function (c) {
      return '<li><b>' + ui.highlight(c.en, w.word) + '</b>' + (c.cn ? '<span>' + ui.esc(c.cn) + '</span>' : '') + '</li>';
    }).join('');
    return '<article class="wrow" data-id="' + w.id + '">' +
      '<button class="wrow-main" type="button" aria-expanded="false">' +
        '<span class="wrow-word">' + w.word + '<i>/' + ui.esc(w.ipa) + '/</i></span>' +
        '<span class="wrow-cn"><em>' + ui.esc(w.pos) + '</em>' + ui.esc(w.cn) + '</span></button>' +
      '<span class="tag tag--lv' + w.level + '">' + bank.levelNames[w.level] + '</span>' +
      '<span class="pill pill--' + st + '">' + STATUS_NAME[st] + '</span>' +
      '<button class="round-btn round-btn--sm" type="button" data-speak="' + w.id + '" aria-label="朗读 ' + w.word + '">' + ui.icon('speaker', 18) + '</button>' +
      '<div class="wrow-detail" hidden>' +
        '<div class="ex"><div class="ex-en">' + ui.highlight(w.ex, w.word) + '</div><div class="ex-cn">' + ui.esc(w.exCn) + '</div></div>' +
        '<ul class="cols">' + cols + '</ul>' +
        '<div class="wrow-actions">' + action + '</div>' +
      '</div></article>';
  }

  var WORDS_PAGE = 100;
  var wordsShown = WORDS_PAGE;

  function renderWords(reset) {
    if (reset) wordsShown = WORDS_PAGE;
    var q = filter.q;
    var list = bank.words.filter(function (w) {
      if (filter.level !== 'all' && w.level !== Number(filter.level)) return false;
      var rec = store.get(w.id);
      if (filter.status === 'mistake') { if (!rec.m) return false; }
      else if (filter.status !== 'all' && statusOf(rec) !== filter.status) return false;
      if (q && w.word.indexOf(q) < 0 && w.cn.indexOf(q) < 0) return false;
      return true;
    });
    var part = list.slice(0, wordsShown);
    $('word-list').innerHTML = part.length ? part.map(rowHtml).join('') : '<p class="list-foot">没有符合条件的单词</p>';
    var rest = list.length - part.length;
    $('word-list-foot').innerHTML = '共 ' + list.length + ' 词' +
      (rest > 0 ? ' · <button class="link-btn" type="button" id="words-more">再显示 ' + Math.min(rest, WORDS_PAGE) + ' 词</button>' : '');
  }

  function renderMistakes() {
    var ids = store.mistakeIds();
    var head = $('mistake-head');
    if (!ids.length) {
      head.innerHTML = ui.mascot('happy') + '<h2 class="set-title">错词本还是空的</h2>' +
        '<p>拼错的单词会自动收进这里，方便反复练习；之后一次拼对就会移出。</p>';
      $('mistake-list').innerHTML = '';
      return;
    }
    head.innerHTML = ui.mascot('sad') + '<h2 class="set-title">共 ' + ids.length + ' 个易错词</h2>' +
      '<p>每次随机抽 10 个来拼写，一次拼对就会移出错词本。</p>' +
      '<button class="btn btn--red" type="button" id="mistake-start">' + ui.icon('mistakes') + '练错词</button>';
    $('mistake-list').innerHTML = ids.map(function (id) { return rowHtml(bank.byId[id]); }).join('');
  }

  function bindList(listEl) {
    listEl.addEventListener('click', function (e) {
      var sp = e.target.closest('[data-speak]');
      if (sp) { audio.speak(sp.getAttribute('data-speak')); return; }
      var act = e.target.closest('[data-row-act]');
      if (act) {
        var id = act.closest('.wrow').getAttribute('data-id');
        if (act.getAttribute('data-row-act') === 'known') {
          store.markKnown(id);
          ui.toast('已标记为掌握');
        } else {
          store.resetWord(id);
          ui.toast('已重置为未学');
        }
        refresh();
        return;
      }
      var main = e.target.closest('.wrow-main');
      if (main) {
        var row = main.closest('.wrow');
        var open = row.classList.toggle('is-open');
        main.setAttribute('aria-expanded', open ? 'true' : 'false');
        row.querySelector('.wrow-detail').hidden = !open;
      }
    });
  }

  // ---------- 复习 ----------
  function reviewRowHtml(w) {
    var rec = store.get(w.id);
    var keep = store.retention(w.id);
    var late = -store.daysUntilDue(w.id);
    var cols = w.cols.map(function (c) {
      return '<li><b>' + ui.highlight(c.en, w.word) + '</b>' + (c.cn ? '<span>' + ui.esc(c.cn) + '</span>' : '') + '</li>';
    }).join('');
    return '<article class="wrow rv-row" data-id="' + w.id + '">' +
      '<button class="wrow-main" type="button" aria-expanded="false">' +
        '<span class="wrow-word">' + w.word + '<i>/' + ui.esc(w.ipa) + '/</i></span>' +
        '<span class="wrow-cn"><em>' + ui.esc(w.pos) + '</em>' + ui.esc(w.cn) + '</span></button>' +
      '<span class="rv-meta' + (keep < 75 ? ' is-low' : '') + '"><b>' + keep + '%</b>' +
        '<small>' + (late > 0 ? '逾期 ' + late + ' 天' : '今天到期') + '</small></span>' +
      '<button class="round-btn round-btn--sm" type="button" data-speak="' + w.id + '" aria-label="朗读 ' + w.word + '">' + ui.icon('speaker', 18) + '</button>' +
      '<div class="wrow-detail" hidden>' +
        '<div class="ex"><div class="ex-en">' + ui.highlight(w.ex, w.word) + '</div><div class="ex-cn">' + ui.esc(w.exCn) + '</div></div>' +
        '<ul class="cols">' + cols + '</ul>' +
      '</div></article>';
  }

  function renderReview() {
    var due = store.dueIds();
    var early = store.earlyIds(10);
    var tip = '按遗忘曲线安排：学过的词会在 1、2、4、7、15、30 天后各复习一次，到期时记忆保持率约 85%。';
    var head = $('review-head');
    if (due.length) {
      head.innerHTML = '<div><div class="eyebrow">今日待复习</div>' +
        '<div class="goal-num"><b>' + due.length + '</b><small>词到期</small></div>' +
        '<p class="set-desc">' + tip + '</p></div>' +
        '<button class="btn btn--green" type="button" id="review-start">' + ui.icon('review') + '开始复习</button>';
    } else {
      head.innerHTML = '<div><div class="eyebrow">今日待复习</div>' +
        '<div class="goal-num"><b>0</b><small>词到期</small></div>' +
        '<p class="set-desc">' + (early.length
          ? '今天没有到期的复习。想多练一会儿，可以提前复习快要忘掉的词，拼对也不会改变原定的复习时间。'
          : '今天没有到期的复习。去学几个新词吧，之后会按遗忘曲线自动安排复习。') + '</p></div>' +
        (early.length ? '<button class="btn btn--ghost" type="button" id="review-early">' + ui.icon('review') + '提前复习 ' + early.length + ' 词</button>' : '');
    }

    var sched = store.schedule(7), max = 1;
    sched.forEach(function (d) { if (d.count > max) max = d.count; });
    $('review-sched').innerHTML = sched.map(function (d, i) {
      var label = i === 0 ? '今天' : i === 1 ? '明天' : d.date.slice(5).replace('-', '/');
      var h = d.count ? Math.max(10, Math.round((d.count / max) * 100)) : 6;
      return '<div class="sched-col' + (i === 0 ? ' is-today' : '') + (d.count ? '' : ' is-zero') + '">' +
        '<span class="sched-num">' + d.count + '</span>' +
        '<i class="sched-bar" style="height:' + h + '%"></i>' +
        '<small>' + label + '</small></div>';
    }).join('');

    $('review-list').innerHTML = due.length
      ? due.map(function (id) { return reviewRowHtml(bank.byId[id]); }).join('')
      : '<p class="list-foot">没有到期的单词</p>';
    $('review-list-foot').textContent = due.length ? '共 ' + due.length + ' 词 · 逾期越久越靠前' : '';
  }

  // ---------- 设置 ----------
  function renderSettings() {
    var s = store.state.settings;
    $('set-goal-num').textContent = s.dailyGoal;
    document.querySelectorAll('input[name="set-diff"]').forEach(function (r) { r.checked = r.value === s.difficulty; });
    document.querySelectorAll('input[name="set-mode"]').forEach(function (r) { r.checked = r.value === s.mode; });
    document.querySelectorAll('input[name="set-sfx"]').forEach(function (r) { r.checked = r.value === s.sfx; });
    $('set-keyvol').value = s.keyVolume;
    $('set-keyvol-out').textContent = s.keyVolume + '%';
    document.querySelectorAll('#set-accent .seg-btn').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-v') === s.accent); });
    document.querySelectorAll('#set-rate .seg-btn').forEach(function (b) { b.classList.toggle('is-on', Number(b.getAttribute('data-v')) === s.rate); });
    document.querySelectorAll('[data-toggle]').forEach(function (sw) {
      sw.setAttribute('aria-checked', s[sw.getAttribute('data-toggle')] ? 'true' : 'false');
    });
    $('set-tts-note').hidden = audio.supported;
  }

  function exportData() {
    var d = new Date();
    var name = 'flashword-progress-' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate() + '.json';
    var url = URL.createObjectURL(new Blob([store.exportData()], { type: 'application/json' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    ui.toast('已导出进度文件');
  }

  function importFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        store.importData(String(reader.result));
        ui.toast('导入成功');
        refresh();
      } catch (err) {
        ui.toast('文件格式不对，导入失败');
      }
    };
    reader.onerror = function () { ui.toast('读取文件失败'); };
    reader.readAsText(file);
  }

  function resetData() {
    ui.confirm({
      title: '重置学习进度？',
      text: '所有单词的学习记录、连续天数和错词本都会被清空，设置保留。',
      ok: '重置',
      cancel: '取消'
    }).then(function (yes) {
      if (!yes) return;
      store.resetProgress();
      ui.toast('学习进度已重置');
      refresh();
    });
  }

  // ---------- 每日目标 / 难度弹窗 ----------
  function syncGoalChips() {
    var v = $('goal-input').value;
    document.querySelectorAll('#goal-chips .chip').forEach(function (c) {
      c.classList.toggle('is-on', c.getAttribute('data-goal') === v);
    });
  }

  function stepGoal(delta) {
    var input = $('goal-input');
    var v = Math.round(Number(input.value)) || store.state.settings.dailyGoal;
    input.value = Math.max(1, Math.min(100, v + delta));
    syncGoalChips();
  }

  function openGoal(first) {
    var s = store.state.settings;
    goalFirst = !!first;
    $('goal-dlg-title').textContent = goalFirst ? '欢迎来到 FlashWord' : '学习目标与难度';
    $('goal-dlg-sub').textContent = '每天想掌握多少个单词？';
    $('goal-mascot').innerHTML = ui.mascot('happy');
    $('goal-cancel').hidden = goalFirst;
    $('goal-ok').textContent = goalFirst ? '开始吧' : '保存';
    $('goal-input').value = s.dailyGoal;
    syncGoalChips();
    document.querySelectorAll('input[name="dlg-diff"]').forEach(function (r) { r.checked = r.value === s.difficulty; });
    $('goal-dlg').showModal();
    $('goal-input').focus();
    $('goal-input').select();
  }

  function bindGoal() {
    $('goal-chips').addEventListener('click', function (e) {
      var c = e.target.closest('[data-goal]');
      if (!c) return;
      $('goal-input').value = c.getAttribute('data-goal');
      syncGoalChips();
    });
    $('goal-minus').addEventListener('click', function () { stepGoal(-1); });
    $('goal-plus').addEventListener('click', function () { stepGoal(1); });
    $('goal-input').addEventListener('input', syncGoalChips);
    $('goal-cancel').addEventListener('click', function () { $('goal-dlg').close(); });
    $('goal-dlg').addEventListener('cancel', function (e) { if (goalFirst) e.preventDefault(); });
    $('goal-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var s = store.state.settings;
      var goal = Math.round(Number($('goal-input').value));
      if (!isFinite(goal) || goal < 1) goal = s.dailyGoal;
      store.setSetting('dailyGoal', Math.min(100, goal));
      var diff = document.querySelector('input[name="dlg-diff"]:checked');
      if (diff) store.setSetting('difficulty', diff.value);
      if (goalFirst) store.setSetting('onboarded', true);
      $('goal-dlg').close();
      refresh();
    });
  }

  // ---------- 事件绑定 ----------
  function bind() {
    document.querySelectorAll('[data-nav]').forEach(function (b) {
      b.addEventListener('click', function () { window.location.hash = b.getAttribute('data-nav'); });
    });
    window.addEventListener('hashchange', function () { navigate(window.location.hash.slice(1)); });

    $('start-btn').addEventListener('click', function () { FW.learn.start('daily'); });
    $('mistake-btn').addEventListener('click', function () {
      if (store.mistakeIds().length) FW.learn.start('mistakes');
      else window.location.hash = 'mistakes';
    });
    $('words-btn').addEventListener('click', function () { window.location.hash = 'words'; });
    $('goal-edit').addEventListener('click', function () { openGoal(false); });

    $('page-mistakes').addEventListener('click', function (e) {
      if (e.target.closest('#mistake-start')) FW.learn.start('mistakes');
    });

    $('page-words').addEventListener('click', function (e) {
      if (e.target.closest('#words-more')) { wordsShown += WORDS_PAGE; renderWords(); }
    });

    $('page-review').addEventListener('click', function (e) {
      if (e.target.closest('#review-start')) FW.learn.start('review');
      else if (e.target.closest('#review-early')) FW.learn.start('early');
    });

    $('page-home').addEventListener('click', function (e) {
      var g = e.target.closest('[data-goto]');
      if (g) window.location.hash = g.getAttribute('data-goto');
    });

    bindList($('word-list'));
    bindList($('mistake-list'));
    bindList($('review-list'));

    $('word-search').addEventListener('input', function (e) {
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(function () {
        filter.q = e.target.value.trim().toLowerCase();
        renderWords(true);
      }, 120);
    });
    [['word-status', 'status'], ['word-level', 'level']].forEach(function (pair) {
      $(pair[0]).addEventListener('click', function (e) {
        var c = e.target.closest('.chip');
        if (!c) return;
        filter[pair[1]] = c.getAttribute('data-v');
        $(pair[0]).querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('is-on', x === c); });
        renderWords(true);
      });
    });

    $('set-goal').addEventListener('click', function () { openGoal(false); });
    $('set-diff').addEventListener('change', function (e) { store.setSetting('difficulty', e.target.value); });
    $('set-mode').addEventListener('change', function (e) { store.setSetting('mode', e.target.value); });
    $('set-sfx').addEventListener('change', function (e) {
      store.setSetting('sfx', e.target.value);
      renderSettings();
      audio.preview(e.target.value);
    });
    $('set-keyvol').addEventListener('input', function (e) { $('set-keyvol-out').textContent = e.target.value + '%'; });
    $('set-keyvol').addEventListener('change', function (e) {
      store.setSetting('keyVolume', Number(e.target.value));
      audio.previewKey();
    });
    $('set-accent').addEventListener('click', function (e) {
      var b = e.target.closest('.seg-btn');
      if (!b) return;
      store.setSetting('accent', b.getAttribute('data-v'));
      renderSettings();
      audio.speak('vocabulary');
    });
    $('set-rate').addEventListener('click', function (e) {
      var b = e.target.closest('.seg-btn');
      if (!b) return;
      store.setSetting('rate', Number(b.getAttribute('data-v')));
      renderSettings();
      audio.speak('vocabulary');
    });
    document.querySelectorAll('[data-toggle]').forEach(function (sw) {
      sw.addEventListener('click', function () {
        var k = sw.getAttribute('data-toggle');
        store.setSetting(k, !store.state.settings[k]);
        renderSettings();
        if (k === 'sound') audio.sfx('correct');
      });
    });
    $('set-test').addEventListener('click', function () { audio.speak('Let us practise some vocabulary today.'); });
    $('set-export').addEventListener('click', exportData);
    $('set-import').addEventListener('click', function () { $('set-import-file').click(); });
    $('set-import-file').addEventListener('change', function (e) {
      importFile(e.target.files && e.target.files[0]);
      e.target.value = '';
    });
    $('set-reset').addEventListener('click', resetData);

    bindGoal();
  }

  function init() {
    ui.hydrateIcons();
    FW.learn.init();
    bind();
    navigate(window.location.hash.slice(1) || 'home');
    if (!store.state.settings.onboarded) openGoal(true);
  }

  FW.app = { init: init, refresh: refresh, openGoal: openGoal };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
