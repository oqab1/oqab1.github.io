/* Oqab Sound - the site's one sound layer.
   Synthesised cues only: nothing to download, nothing to host, ours.
   Rules it follows:
   - Browsers block audio until the page has had a real gesture. We unlock on the
     first pointer/key/touch anywhere, and hold a cue until the audio clock is
     actually running instead of throwing it into a frozen context.
   - Mute and volume belong to the device (localStorage), shared by every page.
   - A page never pretends: if the browser is still holding the sound after the
     first gesture, the control shows it. */
(function (window, document) {
  'use strict';
  if (window.OqabSound) return;

  var KEY = 'oqab.sound.v1';
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, comp = null, analyser = null, meterBuf = null;
  var muted = false, volume = 0.7, blocked = false, unlocked = false;
  var pending = null, pendingAt = 0, legacyRead = false;
  var ui = null, uiMute = null, uiVol = null, uiTest = null, uiDot = null;

  function clamp(v, a, b) { v = +v; if (!isFinite(v)) v = a; return Math.max(a, Math.min(b, v)); }

  function load() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (raw) {
        var o = JSON.parse(raw) || {};
        if (typeof o.muted === 'boolean') muted = o.muted;
        if (typeof o.volume === 'number') volume = clamp(o.volume, 0, 1);
        legacyRead = true;
      }
    } catch (e) {}
    if (!legacyRead) {
      /* One-time carry-over: older game pages kept their own on/off flag.
         If a device had sound switched off there, keep it off - and now it shows. */
      try {
        var old = window.localStorage.getItem('oq8.settings.v1');
        if (old) { var s = JSON.parse(old) || {}; if (s.sound === false) muted = true; }
      } catch (e) {}
    }
  }
  function save() {
    try { window.localStorage.setItem(KEY, JSON.stringify({ muted: muted, volume: volume })); } catch (e) {}
  }

  function gainNow() { return muted ? 0 : Math.pow(volume, 1.5) * 0.9; }

  function build() {
    if (ctx || !AC) return ctx;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = gainNow();
      /* A limiter keeps a fanfare and a chime from clipping when they overlap. */
      try {
        comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4;
        comp.attack.value = 0.003; comp.release.value = 0.2;
        master.connect(comp); comp.connect(ctx.destination);
      } catch (e) { master.connect(ctx.destination); }
      /* A meter on the master bus: lets the control (and a test) see that
         sound is really leaving the graph, not just that a node was created. */
      try {
        analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
        meterBuf = new Float32Array(analyser.fftSize);
        master.connect(analyser);
      } catch (e) { analyser = null; }
      ctx.onstatechange = function () { paint(); };
    } catch (e) { ctx = null; }
    return ctx;
  }

  function unlock() {
    if (!build()) { blocked = true; paint(); return false; }
    if (ctx.state === 'running') {
      if (!unlocked) { unlocked = true; blocked = false; paint(); }
      return true;
    }
    blocked = true;
    try {
      var p = ctx.resume();
      if (p && p.then) p.then(function () {
        if (ctx && ctx.state === 'running') {
          unlocked = true; blocked = false; paint();
          if (pending && Date.now() - pendingAt < 500) { var c = pending; pending = null; play(c); }
          else pending = null;
        }
      }, function () { paint(); });
    } catch (e) {}
    paint();
    return false;
  }

  /* ---- the cues ---- */
  /* f: frequency, at: seconds after now, d: length, g: peak gain,
     t: waveform, lp: low-pass ceiling, h: 2nd-harmonic blend */
  var CUES = {
    click:   [{ f: 700, d: 0.045, g: 0.10, t: 'triangle' }],
    pick:    [{ f: 520, d: 0.05, g: 0.12, t: 'triangle' }, { f: 660, at: 0.05, d: 0.06, g: 0.12, t: 'triangle' }],
    correct: [{ f: 880, d: 0.11, g: 0.17, h: 0.22 }, { f: 1174.7, at: 0.09, d: 0.24, g: 0.17, h: 0.18 }],
    wrong:   [{ f: 311, d: 0.16, g: 0.15, t: 'triangle', lp: 900 }, { f: 233, at: 0.13, d: 0.24, g: 0.15, t: 'triangle', lp: 800 }],
    tick:    [{ f: 1046, d: 0.05, g: 0.07 }],
    timeup:  [{ f: 523, d: 0.12, g: 0.14 }, { f: 415, at: 0.11, d: 0.12, g: 0.14 }, { f: 330, at: 0.22, d: 0.24, g: 0.14 }],
    question:[{ f: 392, d: 0.09, g: 0.12 }, { f: 523, at: 0.08, d: 0.13, g: 0.12 }],
    reveal:  [{ f: 587, d: 0.18, g: 0.12, h: 0.2 }, { f: 880, at: 0.02, d: 0.14, g: 0.05 }],
    power:   [{ f: 523, d: 0.06, g: 0.10, t: 'triangle' }, { f: 659, at: 0.05, d: 0.06, g: 0.10, t: 'triangle' },
              { f: 784, at: 0.10, d: 0.07, g: 0.10, t: 'triangle' }, { f: 1047, at: 0.16, d: 0.14, g: 0.10, t: 'triangle' }],
    win:     [{ f: 523, d: 0.14, g: 0.14, t: 'triangle' }, { f: 659, at: 0.14, d: 0.14, g: 0.14, t: 'triangle' },
              { f: 784, at: 0.28, d: 0.16, g: 0.14, t: 'triangle' }, { f: 1047, at: 0.42, d: 0.34, g: 0.15, t: 'triangle' },
              { f: 523, at: 0.62, d: 0.60, g: 0.08 }, { f: 659, at: 0.62, d: 0.60, g: 0.08 },
              { f: 784, at: 0.62, d: 0.60, g: 0.08 }, { f: 1319, at: 0.62, d: 0.50, g: 0.07 }],
    join:    [{ f: 659, d: 0.07, g: 0.11, t: 'triangle' }, { f: 880, at: 0.07, d: 0.11, g: 0.11, t: 'triangle' }],
    leave:   [{ f: 440, d: 0.08, g: 0.10, t: 'triangle' }, { f: 330, at: 0.08, d: 0.14, g: 0.10, t: 'triangle' }],
    steal:   [{ f: 392, d: 0.10, g: 0.12, t: 'triangle' }, { f: 330, at: 0.09, d: 0.12, g: 0.12, t: 'triangle' }],
    swap:    [{ f: 523, d: 0.09, g: 0.12, t: 'triangle' }, { f: 392, at: 0.10, d: 0.09, g: 0.12, t: 'triangle' }],
    freeze:  [{ f: 1047, d: 0.12, g: 0.11, t: 'triangle' }, { f: 1319, at: 0.07, d: 0.10, g: 0.11, t: 'triangle' }],
    double:  [{ f: 440, d: 0.10, g: 0.11, t: 'triangle' }, { f: 587, at: 0.09, d: 0.10, g: 0.11, t: 'triangle' }, { f: 784, at: 0.18, d: 0.14, g: 0.11, t: 'triangle' }],
    fifty:   [{ f: 784, d: 0.08, g: 0.11, t: 'triangle' }, { f: 659, at: 0.07, d: 0.08, g: 0.11, t: 'triangle' }],
    shield:  [{ f: 523, d: 0.12, g: 0.11, t: 'triangle' }, { f: 784, at: 0.10, d: 0.16, g: 0.11, t: 'triangle' }]
  };

  function note(n) {
    var t = ctx.currentTime + (n.at || 0);
    var dur = n.d || 0.12, peak = n.g || 0.12, att = n.att || 0.006;
    var o = ctx.createOscillator();
    o.type = n.t || 'sine';
    o.frequency.setValueAtTime(n.f, t);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var tail = g;
    if (n.lp) {
      var bq = ctx.createBiquadFilter();
      bq.type = 'lowpass'; bq.frequency.value = n.lp; bq.Q.value = 0.4;
      g.connect(bq); tail = bq;
    }
    o.connect(g);
    if (n.h) {
      var o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o2.type = 'sine'; o2.frequency.setValueAtTime(n.f * 2, t); g2.gain.value = n.h;
      o2.connect(g2); g2.connect(g); o2.start(t); o2.stop(t + dur + 0.02);
    }
    tail.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function play(name, opt) {
    var cue = (opt && opt.kind && CUES[opt.kind]) ? CUES[opt.kind] : CUES[name];
    if (!cue) return false;
    if (muted) return false;
    if (!build()) return false;
    if (ctx.state !== 'running') {
      pending = name; pendingAt = Date.now();
      unlock();
      return false;
    }
    try { for (var i = 0; i < cue.length; i++) note(cue[i]); } catch (e) { return false; }
    return true;
  }

  /* ---- the control: one mute toggle, one volume slider, one test ---- */
  var CSS = '' +
    '.oqs{position:fixed;right:10px;bottom:10px;z-index:2147483000;display:flex;align-items:center;gap:6px;' +
      'padding:5px 8px;border-radius:999px;background:rgba(11,37,69,.92);border:1px solid rgba(255,255,255,.35);' +
      'box-shadow:0 3px 10px rgba(0,0,0,.35);font:600 13px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;' +
      'color:#fff;user-select:none;-webkit-user-select:none;touch-action:manipulation}' +
    '.oqs button{all:unset;cursor:pointer;display:flex;align-items:center;justify-content:center;' +
      'height:30px;border-radius:999px;background:rgba(255,255,255,.14);color:#fff;font-size:15px;line-height:1}' +
    '.oqs button:active{transform:translateY(1px)}' +
    '.oqs button:focus-visible{outline:2px solid #ffd166;outline-offset:2px}' +
    '.oqs .oqs-mute{min-width:66px;padding:0 10px;gap:6px;font-size:13px;font-weight:700}' +
    '.oqs .oqs-mute.off{background:#c0392b}' +
    '.oqs .oqs-test{width:30px}' +
    '.oqs input[type=range]{width:88px;height:26px;accent-color:#ffd166;cursor:pointer;background:transparent}' +
    '.oqs .oqs-dot{width:8px;height:8px;border-radius:50%;background:#2fb36a;flex:0 0 auto}' +
    '.oqs .oqs-dot.blocked{background:#f2a900}' +
    '.oqs .oqs-dot.off{background:#8b97a8}' +
    '@media (max-width:719px){.oqs{right:8px;bottom:8px;gap:4px;padding:4px 6px}' +
      '.oqs input[type=range]{width:64px}.oqs .oqs-mute{min-width:56px;padding:0 8px;font-size:12px}}' +
    'body.oqs-pad{padding-bottom:58px}';

  function style() {
    if (document.getElementById('oqs-style')) return;
    var s = document.createElement('style');
    s.id = 'oqs-style'; s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function paint() {
    if (!ui) return;
    var off = muted;
    uiMute.innerHTML = (off ? '🔇' : '🔊') + '<span>' + (off ? 'Muted' : 'Sound') + '</span>';
    uiMute.classList.toggle('off', off);
    uiMute.setAttribute('aria-pressed', off ? 'true' : 'false');
    uiMute.setAttribute('aria-label', off ? 'Sound is off. Turn sound on' : 'Sound is on. Turn sound off');
    if (uiVol) uiVol.value = String(Math.round(volume * 100));
    if (uiDot) {
      uiDot.className = 'oqs-dot' + (muted ? ' off' : (blocked ? ' blocked' : ''));
      uiDot.title = muted ? 'Muted' : (blocked ? 'The browser is holding the sound until you tap the page' : 'Sound is ready');
    }
    ui.title = muted ? 'Sound is off on this device' : (blocked ? 'Tap the page once to let sound through' : 'Sound on - volume ' + Math.round(volume * 100) + '%');
  }

  function mount(opts) {
    opts = opts || {};
    if (ui) return ui;
    style();
    ui = document.createElement('div');
    ui.className = 'oqs';
    ui.setAttribute('role', 'group');
    ui.setAttribute('aria-label', 'Sound');
    ui.innerHTML = '<span class="oqs-dot"></span>' +
      '<button type="button" class="oqs-mute"></button>' +
      '<input type="range" min="0" max="100" step="5" aria-label="Volume">' +
      '<button type="button" class="oqs-test" aria-label="Play a test sound" title="Play a test sound">&#9834;</button>';
    (document.body || document.documentElement).appendChild(ui);
    uiDot = ui.querySelector('.oqs-dot');
    uiMute = ui.querySelector('.oqs-mute');
    uiVol = ui.querySelector('input');
    uiTest = ui.querySelector('.oqs-test');
    if (opts.padBody !== false && window.matchMedia && window.matchMedia('(max-width: 899px)').matches) {
      document.body.classList.add('oqs-pad');
    }
    uiMute.addEventListener('click', function (e) {
      e.stopPropagation();
      setMuted(!muted);
      if (!muted) play('correct');
    });
    uiVol.addEventListener('input', function () { setVolume(uiVol.value / 100); });
    uiVol.addEventListener('change', function () { if (!muted) play('click'); });
    uiTest.addEventListener('click', function (e) { e.stopPropagation(); unlock(); play('correct'); });
    ['pointerdown', 'touchstart'].forEach(function (ev) {
      ui.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true });
    });
    paint();
    return ui;
  }

  function setMuted(v) { muted = !!v; save(); paint(); return muted; }
  function setVolume(v) {
    volume = clamp(v, 0, 1); save();
    if (master && ctx) master.gain.setTargetAtTime(gainNow(), ctx.currentTime, 0.02);
    paint(); return volume;
  }

  /* ---- unlock on the first real gesture, anywhere on the page ---- */
  function firstGesture() {
    unlock();
    if (ctx && ctx.state === 'running') {
      window.removeEventListener('pointerdown', firstGesture, true);
      window.removeEventListener('touchstart', firstGesture, true);
      window.removeEventListener('keydown', firstGesture, true);
    }
  }

  window.addEventListener('pointerdown', firstGesture, true);
  window.addEventListener('touchstart', firstGesture, true);
  window.addEventListener('keydown', firstGesture, true);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) unlock(); });
  window.addEventListener('storage', function (e) { if (e && e.key === KEY) { load(); paint(); } });

  load();

  /* The control belongs on the page whether or not the page asks for it: a
     sound layer with no visible control is how a muted device stayed silent. */
  function autoMount() {
    if (window.OQAB_SOUND_NO_UI) return;
    try { mount(); } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoMount);
  else autoMount();

  window.OqabSound = {
    play: play,
    unlock: unlock,
    mount: mount,
    muted: function () { return muted; },
    setMuted: setMuted,
    volume: function () { return volume; },
    setVolume: setVolume,
    state: function () { return { muted: muted, volume: volume, ctx: ctx ? ctx.state : 'none', blocked: blocked, unlocked: unlocked }; },
    /* Peak level currently leaving the master bus, 0 when nothing is playing. */
    level: function () {
      if (!analyser) return 0;
      try {
        analyser.getFloatTimeDomainData(meterBuf);
        var m = 0;
        for (var i = 0; i < meterBuf.length; i++) { var v = Math.abs(meterBuf[i]); if (v > m) m = v; }
        return Math.round(m * 1000) / 1000;
      } catch (e) { return 0; }
    },
    cues: Object.keys(CUES)
  };
})(window, document);
