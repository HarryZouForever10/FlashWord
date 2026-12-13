/* 学习进度与设置：保存在浏览器 localStorage */
(function () {
  'use strict';
  var FW = window.FW;
  var bank = FW.wordbank;

  var KEY = 'flashword.progress.v1';
  var INTERVALS = [1, 2, 4, 7, 15, 30]; // 复习间隔（天），下标 = 复习通过次数
  var EXTRA = 5;        // 每日目标达成后的加练词数
  var MAX_REVIEW = 20;  // 每组最多复习多少个到期词

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dateStr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return dateStr(new Date()); }
  function addDays(str, n) {
    var p = str.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    d.setDate(d.getDate() + n);
    return dateStr(d);
  }

  function defaults() {
    return {
      v: 1,
      settings: { dailyGoal: 15, difficulty: 'skip-basic', mode: 'meaning', accent: 'en-GB', rate: 1, autoSpeak: true, sound: true, sfx: 'classic', keyVolume: 70, onboarded: false },
      words: {},
      daily: {},
      streak: { count: 0, last: '', best: 0 }
    };
  }

  function clampGoal(n) {
    n = Math.round(Number(n));
    if (!isFinite(n) || n < 1) n = 1;
    if (n > 100) n = 100;
    return n;
  }

  function cleanRecord(r) {
    r = r && typeof r === 'object' ? r : {};
    return {
      s: r.s === 2 ? 2 : r.s === 1 ? 1 : 0,       // 0 未学 / 1 学习中 / 2 已掌握
      box: Math.max(0, Math.min(INTERVALS.length - 1, r.box | 0)),
      due: typeof r.due === 'string' ? r.due : '',
      ok: r.ok | 0,
      err: r.err | 0,
      m: r.m ? 1 : 0,                             // 是否在错词本里
      at: typeof r.at === 'string' ? r.at : '',
      last: typeof r.last === 'string' ? r.last : ''
    };
  }

  // 把任意来源的数据整理成合法状态；不合法时返回 null
  function normalize(data) {
    if (!data || typeof data !== 'object' || !data.settings || !data.words || typeof data.words !== 'object') return null;
    var d = defaults();
    Object.keys(d.settings).forEach(function (k) {
      if (typeof data.settings[k] === typeof d.settings[k]) d.settings[k] = data.settings[k];
    });
    d.settings.dailyGoal = clampGoal(d.settings.dailyGoal);
    if (d.settings.rate !== 1 && d.settings.rate !== 0.75) d.settings.rate = 1;
    if (['easy-first', 'skip-basic', 'hard-only'].indexOf(d.settings.difficulty) < 0) d.settings.difficulty = 'skip-basic';
    if (['meaning', 'listen', 'mixed'].indexOf(d.settings.mode) < 0) d.settings.mode = 'meaning';
    if (d.settings.accent !== 'en-US') d.settings.accent = 'en-GB';

    Object.keys(data.words).forEach(function (id) {
      if (bank.byId[id]) d.words[id] = cleanRecord(data.words[id]);
    });

    if (data.daily && typeof data.daily === 'object') {
      Object.keys(data.daily).forEach(function (date) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
        var src = data.daily[date] || {};
        var m = Array.isArray(src.m) ? src.m.filter(function (id) { return !!d.words[id] && d.words[id].at === date; }) : [];
        d.daily[date] = { m: m, c: src.c | 0, w: src.w | 0 };
      });
    }

    var st = data.streak && typeof data.streak === 'object' ? data.streak : {};
    d.streak = { count: Math.max(0, st.count | 0), last: typeof st.last === 'string' ? st.last : '', best: Math.max(0, st.best | 0) };
    return d;
  }

  var memory = null; // localStorage 不可用时退化为内存保存

  function read() {
    try {
      var raw = window.localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return memory;
    }
  }

  function write() {
    memory = state;
    try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 忽略：隐私模式或空间已满 */ }
  }

  var state = normalize(read()) || defaults();

  function has(id) { return Object.prototype.hasOwnProperty.call(state.words, id); }

  function get(id) {
    return has(id) ? state.words[id] : { s: 0, box: 0, due: '', ok: 0, err: 0, m: 0, at: '', last: '' };
  }

  function daily(date) {
    if (!state.daily[date]) state.daily[date] = { m: [], c: 0, w: 0 };
    return state.daily[date];
  }

  function prune() {
    var keys = Object.keys(state.daily).sort();
    while (keys.length > 120) delete state.daily[keys.shift()];
  }

  function touchStreak() {
    var t = today(), s = state.streak;
    if (s.last === t) return;
    s.count = s.last === addDays(t, -1) ? s.count + 1 : 1;
    s.last = t;
    if (s.count > s.best) s.best = s.count;
  }

  function streakCount() {
    var s = state.streak, t = today();
    return s.last === t || s.last === addDays(t, -1) ? s.count : 0;
  }

  function masteredToday() { return daily(today()).m.length; }

  // 记录一次作答。outcome: clean 一次拼对且没用提示 / hinted 用了提示 / wrong 拼错或看答案
  function answer(id, o) {
    if (!bank.byId[id]) return;
    var t = today();
    var rec = has(id) ? state.words[id] : (state.words[id] = cleanRecord(null));
    var d = daily(t);
    rec.last = t;
    if (o.outcome === 'clean') {
      rec.ok++;
      rec.m = 0;
      if (rec.s === 2) {
        if (!o.early) rec.box = Math.min(rec.box + 1, INTERVALS.length - 1);   // 提前复习不拉长间隔
      } else if (o.kind === 'new') {
        rec.s = 2;
        rec.box = 0;
        rec.at = t;
        if (d.m.indexOf(id) < 0) d.m.push(id);
      } else {
        rec.s = 2;
        rec.box = 0;
      }
      rec.due = o.early && rec.due ? rec.due : addDays(t, INTERVALS[rec.box]);
      d.c++;
    } else if (o.outcome === 'hinted') {
      rec.ok++;
      if (rec.s === 0) rec.s = 1;
      rec.box = 0;
      rec.due = addDays(t, 1);
      d.c++;
    } else {
      rec.err++;
      rec.m = 1;
      if (rec.s === 0) rec.s = 1;
      rec.box = 0;
      rec.due = addDays(t, 1);
      d.w++;
    }
    touchStreak();
    prune();
    write();
  }

  // 手动标记为已掌握（不计入每日目标）
  function markKnown(id) {
    if (!bank.byId[id]) return;
    var t = today();
    var rec = has(id) ? state.words[id] : (state.words[id] = cleanRecord(null));
    rec.s = 2;
    rec.box = 0;
    rec.due = addDays(t, 1);
    rec.m = 0;
    if (!rec.at) rec.at = t;
    write();
  }

  function resetWord(id) {
    delete state.words[id];
    var t = today();
    if (state.daily[t]) {
      state.daily[t].m = state.daily[t].m.filter(function (x) { return x !== id; });
    }
    write();
  }

  function dueIds(limit) {
    var t = today(), out = [];
    Object.keys(state.words).forEach(function (id) {
      var r = state.words[id];
      if (r.s > 0 && r.due && r.due <= t) out.push(id);
    });
    out.sort(function (a, b) {
      var ra = state.words[a], rb = state.words[b];
      return ra.due < rb.due ? -1 : ra.due > rb.due ? 1 : ra.box - rb.box;
    });
    return typeof limit === 'number' ? out.slice(0, limit) : out;
  }

  function dayNum(str) {
    var p = str.split('-');
    return Math.round(new Date(+p[0], +p[1] - 1, +p[2]).getTime() / 86400000);
  }

  // 距今天还有几天到期，负数表示已经逾期
  function daysUntilDue(id) {
    var r = get(id);
    return r.due ? dayNum(r.due) - dayNum(today()) : 0;
  }

  // 记忆保持率估算：艾宾浩斯遗忘曲线 R = e^(-t/S)。稳定度 S 由当前复习间隔推算，到期时约为 85%
  function retention(id) {
    var r = get(id);
    if (!r.s || !r.last) return 0;
    var stability = (INTERVALS[r.box] || 1) / 0.1625;
    var t = Math.max(0, dayNum(today()) - dayNum(r.last));
    return Math.round(100 * Math.exp(-t / stability));
  }

  // 未来 n 天每天有多少词到期；已经逾期的词计入今天
  function schedule(n) {
    var t = today(), out = [], idx = {};
    for (var i = 0; i < n; i++) {
      var d = addDays(t, i);
      idx[d] = i;
      out.push({ date: d, count: 0 });
    }
    Object.keys(state.words).forEach(function (id) {
      var r = state.words[id];
      if (!r.s || !r.due) return;
      if (r.due <= t) out[0].count++;
      else if (idx[r.due] !== undefined) out[idx[r.due]].count++;
    });
    return out;
  }

  // 还没到期、可以提前复习的词：越早到期的越先
  function earlyIds(limit) {
    var t = today();
    var ids = Object.keys(state.words).filter(function (id) {
      var r = state.words[id];
      return r.s > 0 && r.due > t && bank.byId[id];
    });
    ids.sort(function (a, b) {
      var ra = state.words[a], rb = state.words[b];
      return ra.due < rb.due ? -1 : ra.due > rb.due ? 1 : ra.box - rb.box;
    });
    return typeof limit === 'number' ? ids.slice(0, limit) : ids;
  }

  function freshIds(limit) {
    var arr = bank.order(state.settings.difficulty), out = [];
    for (var i = 0; i < arr.length && out.length < limit; i++) {
      if (!has(arr[i].id)) out.push(arr[i].id);
    }
    return out;
  }

  function unseenCount() {
    var arr = bank.order(state.settings.difficulty), n = 0;
    for (var i = 0; i < arr.length; i++) if (!has(arr[i].id)) n++;
    return n;
  }

  function mistakeIds() {
    return Object.keys(state.words).filter(function (id) { return state.words[id].m === 1 && bank.byId[id]; });
  }

  // 今日这一组：到期复习 + 补足每日目标的新词；目标已达成时给少量加练
  function plan() {
    var goal = state.settings.dailyGoal;
    var done = masteredToday();
    var remain = goal - done;
    return {
      goal: goal,
      done: done,
      remain: remain,
      fresh: freshIds(remain > 0 ? remain : EXTRA),
      review: dueIds(MAX_REVIEW)
    };
  }

  function counts() {
    var t = today();
    var c = { mastered: 0, learning: 0, unseen: 0, due: 0, mistakes: 0 };
    bank.words.forEach(function (w) {
      if (!has(w.id)) { c.unseen++; return; }
      var r = state.words[w.id];
      if (r.s === 2) c.mastered++; else c.learning++;
      if (r.due && r.due <= t) c.due++;
      if (r.m) c.mistakes++;
    });
    return c;
  }

  function setSetting(key, value) {
    state.settings[key] = value;
    write();
  }

  function exportData() { return JSON.stringify(state, null, 2); }

  function importData(text) {
    var next = normalize(JSON.parse(text));
    if (!next) throw new Error('invalid');
    state = next;
    api.state = next;
    write();
  }

  // 只清空学习进度，保留设置
  function resetProgress() {
    state.words = {};
    state.daily = {};
    state.streak = { count: 0, last: '', best: 0 };
    write();
  }

  var api = {
    state: state,
    intervals: INTERVALS,
    get: get,
    answer: answer,
    markKnown: markKnown,
    resetWord: resetWord,
    dueIds: dueIds,
    earlyIds: earlyIds,
    daysUntilDue: daysUntilDue,
    retention: retention,
    schedule: schedule,
    freshIds: freshIds,
    unseenCount: unseenCount,
    mistakeIds: mistakeIds,
    masteredToday: masteredToday,
    streakCount: streakCount,
    plan: plan,
    counts: counts,
    setSetting: setSetting,
    exportData: exportData,
    importData: importData,
    resetProgress: resetProgress
  };
  FW.store = api;
})();
