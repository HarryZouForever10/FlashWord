/* 词库加载：把 data/words-*.js 里的文本行解析成单词对象 */
(function () {
  'use strict';
  var FW = (window.FW = window.FW || {});

  // 前 8 个是自编词库的主题；第 9 个起是 Word Atlas 导入的 19 个话题
  var THEMES = ['环境生态', '科技媒体', '教育经济', '健康心理', '社会法律', '文化城市', '学术动词', '学术形容词',
    '教育', '工作', '科技', '科学', '环境', '健康', '社会', '政府', '经济', '媒体', '艺术', '旅行', '城市', '自然', '日常', '情感', '思维', '运动', '历史'];
  var LEVELS = { 1: '基础高频', 2: '进阶核心', 3: '高阶拓展' };
  // 不同难度设置下，各等级的出现顺序
  var RANK = {
    'easy-first': [1, 2, 3],
    'skip-basic': [2, 3, 1],
    'hard-only': [3, 2]
  };

  function parseCols(raw) {
    return raw.split(';').map(function (s) { return s.trim(); }).filter(Boolean).map(function (item) {
      var i = item.indexOf('=');
      return i < 0 ? { en: item, cn: '' } : { en: item.slice(0, i).trim(), cn: item.slice(i + 1).trim() };
    });
  }

  function parseLine(line, part) {
    var f = line.split('|');
    if (f.length !== 8) return null;
    var word = f[0].trim().toLowerCase();
    if (!/^[a-z]+(-[a-z]+)*$/.test(word)) return null;
    var level = parseInt(f[7], 10);
    if (!(level >= 1 && level <= 3)) level = 2;
    return {
      id: word,
      word: word,
      ipa: f[1].trim(),
      pos: f[2].trim(),
      cn: f[3].trim(),
      ex: f[4].trim(),
      exCn: f[5].trim(),
      cols: parseCols(f[6]),
      level: level,
      theme: part
    };
  }

  var words = [];
  var byId = Object.create(null);
  var skipped = 0;

  // 每个主题可以拆成多个分片文件：FW_WORDS_1、FW_WORDS_1A、FW_WORDS_1B……
  ['', 'A', 'B'].forEach(function (suffix) {
    for (var p = 1; p <= THEMES.length; p++) {
      var raw = window['FW_WORDS_' + p + suffix];
      if (typeof raw !== 'string') continue;
      raw.split(/\r?\n/).forEach(function (line) {
        line = line.trim();
        if (!line || line.charAt(0) === '/' || line.indexOf('word|ipa|') === 0) return;
        var w = parseLine(line, p);
        if (!w) { skipped++; return; }
        if (byId[w.id]) { skipped++; return; }
        byId[w.id] = w;
        words.push(w);
      });
    }
  });

  var orderCache = {};

  // 某一难度设置下新词的学习顺序：先按等级，同一等级内在各主题间轮流抽取，避免连续背同一话题
  function order(difficulty) {
    var rank = RANK[difficulty] || RANK['skip-basic'];
    if (orderCache[difficulty]) return orderCache[difficulty];
    var out = [];
    rank.forEach(function (lv) {
      var buckets = THEMES.map(function () { return []; });
      words.forEach(function (w) { if (w.level === lv) buckets[w.theme - 1].push(w); });
      var left = true;
      while (left) {
        left = false;
        for (var t = 0; t < buckets.length; t++) {
          if (buckets[t].length) { out.push(buckets[t].shift()); left = true; }
        }
      }
    });
    orderCache[difficulty] = out;
    return out;
  }

  FW.wordbank = { words: words, byId: byId, themes: THEMES, levelNames: LEVELS, order: order, skipped: skipped };
})();
