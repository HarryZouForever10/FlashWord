/* 发音（浏览器语音合成）与音效（Web Audio 合成，无外部素材） */
(function () {
  'use strict';
  var FW = window.FW;
  var synth = window.speechSynthesis || null;
  var voices = [];
  var token = 0;

  function loadVoices() {
    if (synth) voices = synth.getVoices() || [];
  }
  if (synth) {
    loadVoices();
    if ('onvoiceschanged' in synth) synth.onvoiceschanged = loadVoices;
  }

  // 优先选择发音更自然的语音
  var PREFERRED = ['Natural', 'Online', 'Google', 'Sonia', 'Libby', 'Ryan', 'Thomas', 'Aria', 'Jenny', 'Guy', 'Andrew', 'Emma', 'Daniel', 'Serena', 'Samantha', 'Alex', 'Zira', 'David', 'Hazel', 'George'];

  function langOf(v) { return String(v.lang || '').toLowerCase().replace('_', '-'); }

  function pickVoice(lang) {
    if (!voices.length) loadVoices();
    var pools = [
      voices.filter(function (v) { return langOf(v) === lang.toLowerCase(); }),
      voices.filter(function (v) { return langOf(v).indexOf('en') === 0; })
    ];
    for (var i = 0; i < pools.length; i++) {
      var pool = pools[i];
      for (var j = 0; j < PREFERRED.length; j++) {
        for (var k = 0; k < pool.length; k++) {
          if (pool[k].name.indexOf(PREFERRED[j]) >= 0) return pool[k];
        }
      }
      if (pool.length) return pool[0];
    }
    return null;
  }

  function speak(text, opts) {
    if (!synth || !text) return false;
    var s = FW.store.state.settings;
    var u = new SpeechSynthesisUtterance(text);
    u.lang = s.accent;
    var v = pickVoice(s.accent);
    if (v) u.voice = v;
    u.rate = (opts && opts.rate) || Number(s.rate) || 1;
    u.pitch = 1;
    var mine = ++token;
    try { synth.cancel(); } catch (e) { /* 忽略 */ }
    // 部分浏览器在 cancel() 之后立刻 speak() 会丢失这次朗读，延后一点更稳妥
    window.setTimeout(function () {
      if (mine === token) synth.speak(u);
    }, 60);
    return true;
  }

  function stop() {
    token++;
    if (synth) { try { synth.cancel(); } catch (e) { /* 忽略 */ } }
  }

  // ---- 音效 ----
  var ctx = null;
  var keyScale = 1;   // 按键音的音量倍率，来自设置里的「按键音量」

  function audioCtx() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { try { ctx = new AC(); } catch (e) { ctx = null; } }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, at, dur, type, vol, slide) {
    var c = audioCtx();
    if (!c) return;
    var peak = (vol || 0.15) * keyScale;
    if (peak < 0.0005) return;   // 音量为 0 时不出声
    var t = c.currentTime + at;
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // 可选的音效风格：key 是拼写时每敲一个字母的按键音
  var PRESETS = {
    classic: {
      correct: function () { tone(659.25, 0, 0.1, 'sine', 0.16); tone(987.77, 0.09, 0.22, 'sine', 0.16); },
      wrong: function () { tone(233.08, 0, 0.14, 'triangle', 0.16); tone(174.61, 0.13, 0.26, 'triangle', 0.16); },
      finish: function () {
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, i * 0.11, 0.28, 'sine', 0.15); });
      },
      tap: function () { tone(440, 0, 0.05, 'sine', 0.08); },
      key: function () { tone(880, 0, 0.06, 'sine', 0.2); }
    },
    marimba: {
      correct: function () {
        tone(783.99, 0, 0.16, 'sine', 0.18); tone(1567.98, 0, 0.08, 'sine', 0.05);
        tone(1046.5, 0.1, 0.22, 'sine', 0.18); tone(2093, 0.1, 0.1, 'sine', 0.05);
      },
      wrong: function () { tone(311.13, 0, 0.18, 'triangle', 0.16); tone(233.08, 0.12, 0.26, 'triangle', 0.16); },
      finish: function () {
        [523.25, 587.33, 659.25, 783.99, 880, 1046.5].forEach(function (f, i) {
          tone(f, i * 0.1, 0.24, 'sine', 0.16); tone(f * 2, i * 0.1, 0.1, 'sine', 0.04);
        });
      },
      tap: function () { tone(587.33, 0, 0.07, 'sine', 0.09); },
      key: function () { tone(1174.66, 0, 0.07, 'sine', 0.2); }
    },
    arcade: {
      correct: function () {
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, i * 0.06, 0.07, 'square', 0.06); });
      },
      wrong: function () { tone(196, 0, 0.1, 'square', 0.07); tone(147, 0.1, 0.18, 'square', 0.07); },
      finish: function () {
        [523.25, 523.25, 523.25, 659.25, 783.99, 659.25, 783.99, 1046.5].forEach(function (f, i) {
          tone(f, i * 0.09, 0.09, 'square', 0.06);
        });
      },
      tap: function () { tone(660, 0, 0.04, 'square', 0.05); },
      key: function () { tone(1320, 0, 0.05, 'square', 0.09); }
    },
    bubble: {
      correct: function () { tone(420, 0, 0.12, 'sine', 0.16, 900); tone(600, 0.1, 0.14, 'sine', 0.16, 1250); },
      wrong: function () { tone(520, 0, 0.22, 'sine', 0.16, 190); },
      finish: function () {
        [380, 480, 600, 760].forEach(function (f, i) { tone(f, i * 0.12, 0.14, 'sine', 0.15, f * 2); });
      },
      tap: function () { tone(500, 0, 0.06, 'sine', 0.08, 720); },
      key: function () { tone(700, 0, 0.06, 'sine', 0.2, 1000); }
    },
    piano: {
      correct: function () {
        [523.25, 659.25, 783.99].forEach(function (f, i) {
          tone(f, i * 0.08, 0.4, 'triangle', 0.13); tone(f * 2, i * 0.08, 0.2, 'sine', 0.03);
        });
      },
      wrong: function () { tone(146.83, 0, 0.3, 'triangle', 0.15); tone(138.59, 0.02, 0.32, 'triangle', 0.13); },
      finish: function () {
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
          tone(f, i * 0.14, 0.6, 'triangle', 0.13); tone(f * 2, i * 0.14, 0.3, 'sine', 0.03);
        });
      },
      tap: function () { tone(659.25, 0, 0.09, 'triangle', 0.08); },
      key: function () { tone(440, 0, 0.08, 'triangle', 0.2); }
    }
  };

  function keyGain() {
    var v = Number(FW.store.state.settings.keyVolume);
    if (isNaN(v)) v = 70;
    return Math.max(0, Math.min(150, v)) / 100;
  }

  // 删除字母时的提示音：固定一种，不跟随风格变化
  function deleteSound() { tone(330, 0, 0.07, 'triangle', 0.2, 210); }

  function play(id, name) {
    var p = PRESETS[id] || PRESETS.classic;
    var fn = p[name];
    if (!fn) return;
    keyScale = name === 'key' ? keyGain() : 1;
    try { fn(); } catch (e) { /* 忽略 */ }
  }

  function sfx(name) {
    if (!FW.store.state.settings.sound) return;
    if (name === 'delete') {
      keyScale = keyGain();
      try { deleteSound(); } catch (e) { /* 忽略 */ }
      return;
    }
    play(FW.store.state.settings.sfx, name);
  }

  // 设置页试听：点选风格时播放，不受「音效」开关影响
  function preview(id) {
    play(id, 'correct');
    window.setTimeout(function () { play(id, 'wrong'); }, 420);
  }

  // 设置页调「按键音量」时试听当前风格的按键音
  function previewKey() {
    play(FW.store.state.settings.sfx, 'key');
  }

  // 第一次按键或点击时就创建并启动音频上下文，避免第一声被浏览器的自动播放策略吞掉
  function warm() { audioCtx(); }
  document.addEventListener('keydown', warm, true);
  document.addEventListener('pointerdown', warm, true);

  FW.audio = { speak: speak, stop: stop, sfx: sfx, preview: preview, previewKey: previewKey, supported: !!synth };
})();
