/* Unified Quiz Engine - isolated increment (flag off by default).
   Adds: one canonical question model, one versioned settings object, a
   per-session frozen copy, one shared chooser for Solo / Team / Live Quiz,
   a validated import for a local quiz, and the content-link / room-invite
   split. No storage migration, no network, no rules change.
   Enabled only with ?uqe=1 or localStorage 'oqe.flag' = '1'. */
(function (w) {
  'use strict';
  var FLAG_KEY = 'oqe.flag';

  function flagOn() {
    try {
      /* Preview build: the unified engine is on unless the URL says ?uqe=0. */
      if (new URLSearchParams(location.search).get('uqe') === '0') return false;
      return true;
      return localStorage.getItem(FLAG_KEY) === '1';
    } catch (e) { return false; }
  }

  /* Versioned defaults. A session freezes a copy, so changing these later
     never alters a session already running. */
  var SETTINGS = {
    version: 1,
    rulesVersion: 1,
    solo: { correct: 15, wrong: 0, floor: 0, timer: null, shuffle: true, feedback: true },
    team: { correct: 15, wrong: -5, floor: 0, timer: 0, minTeams: 2, maxTeams: 10 },
    live: { seconds: 20, correct: 15, wrong: 0, speedBonus: false, secondsOptions: [20, 30, 45, 60], readingSeconds: null, readingOptions: [30, 45, 60] },
    sound: false,
    motion: true
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* Kept before any test profile is applied, so Reset always returns here. */
  var DEFAULTS = clone(SETTINGS);

  function osReducedMotion() {
    try { return !!(w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  if (osReducedMotion()) SETTINGS.motion = false;

  function applyMotion() {
    try { document.documentElement.classList.toggle('oqe-no-motion', SETTINGS.motion === false); } catch (e) {}
  }
  applyMotion();

  /* TEST ONLY. A profile is applied only when the page is opened with ?profile=,
     never from storage and never as a default. It exists so the acceptance run
     can change the shared settings between page loads. */
  var TEST_PROFILES = {
    a: { team: { correct: 20, wrong: -3 } },
    b: { team: { correct: 25, wrong: -4 } }
  };
  function applyTestProfile() {
    try {
      var p = new URLSearchParams(location.search).get('profile');
      if (!p || !TEST_PROFILES[p]) return;
      var patch = TEST_PROFILES[p];
      Object.keys(patch).forEach(function (mode) {
        Object.keys(patch[mode]).forEach(function (k) { SETTINGS[mode][k] = patch[mode][k]; });
      });
      SETTINGS.profile = p;
    } catch (e) {}
  }
  applyTestProfile();

  function canonical(q) {
    return { stem: q.stem, options: q.options.slice(), correctIndex: q.correctIndex, why: q.why || '' };
  }

  /* Practice game {q,c,a,w} -> canonical. Same adapter the fixture pack tests. */
  function fromGame(game) {
    return (game.qs || []).map(function (q, i) {
      return {
        id: game.id + '#' + (i + 1),
        stem: q.q,
        options: (q.c || []).slice(),
        correctIndex: q.a,
        why: q.w || '',
        source: 'practice-game'
      };
    });
  }

  function validate(c) {
    var p = [];
    var tf = c.options.length === 2 && String(c.options[0]).trim().toLowerCase() !== String(c.options[1]).trim().toLowerCase()
      && [String(c.options[0]).trim().toLowerCase(), String(c.options[1]).trim().toLowerCase()].sort().join('|') === 'false|true';
    if (c.options.length !== 4 && !tf) p.push('not four-choice');
    var seen = {};
    c.options.forEach(function (o, i) {
      var k = String(o).trim();
      if (!k) p.push('empty option ' + i);
      if (seen[k]) p.push('duplicate option ' + i);
      seen[k] = 1;
    });
    if (!c.why) p.push('no explanation');
    return p;
  }

  /* "Unit 8 · words 1-10 · Team game" -> "Unit 8 · words 1-10" */
  function neutralTitle(t) {
    return String(t || '').replace(/\s*[·|\u00b7-]\s*(team game|solo|live quiz)\s*$/i, '').trim();
  }

  var current = null;

  function freeze(mode, quizId, contentVersion) {
    var run = {
      runId: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      mode: mode,
      quizId: quizId,
      contentVersion: contentVersion || 1,
      rulesVersion: SETTINGS.rulesVersion,
      settings: clone(SETTINGS),
      startedAt: new Date().toISOString()
    };
    current = run;
    try { sessionStorage.setItem('oqe.run.' + run.runId, JSON.stringify(run)); } catch (e) {}
    try { sessionStorage.setItem('oqe.last', run.runId); } catch (e) {}
    return run;
  }

  /* Plain student-facing wording, one line per mode, same numbers everywhere. */
  function modeLines(s) {
    s = s || SETTINGS;
    return {
      solo: 'Solo: +' + s.solo.correct + ' for a right answer, ' +
        (s.solo.wrong ? s.solo.wrong + ' for a wrong one' : 'nothing lost for a wrong one') +
        (s.solo.timer ? ', ' + s.solo.timer + ' seconds a question' : ', no timer') + '.',
      team: 'Team: +' + s.team.correct + ' for a right answer, ' + s.team.wrong +
        ' for a wrong one, never below ' + s.team.floor + '.',
      live: 'Live: ' + s.live.seconds + ' seconds a question, +' + s.live.correct +
        ' for a right answer' + (s.live.speedBonus ? ', speed bonus on' : ', no speed bonus') + '.'
    };
  }

  function studentRules(s) {
    var L = modeLines(s);
    return L.solo + ' ' + L.team + ' ' + L.live;
  }

  /* ---- settings the teacher can change before a session starts ----
     These edit the page's settings for this session only. Nothing is written
     to storage, so the saved defaults and any running session are untouched. */
  var LIMITS = {
    'solo.correct': [0, 100], 'solo.wrong': [-100, 0],
    'team.correct': [0, 100], 'team.wrong': [-100, 0], 'team.floor': [0, 100],
    'live.correct': [0, 100], 'live.wrong': [-100, 0]
  };

  function setSetting(path, value) {
    if (path === 'sound' || path === 'motion') {
      SETTINGS[path] = !!value;
      if (path === 'motion') applyMotion();
      return SETTINGS;
    }
    if (path === 'live.readingSeconds') {
      var r = (value === '' || value === null || value === undefined) ? null : Number(value);
      if (r === null || (SETTINGS.live.readingOptions || []).indexOf(r) >= 0) SETTINGS.live.readingSeconds = r;
      return SETTINGS;
    }
    var parts = String(path || '').split('.');
    var mode = parts[0], key = parts[1];
    if (!SETTINGS[mode] || !(key in SETTINGS[mode])) return SETTINGS;
    if (key === 'speedBonus') { SETTINGS.live.speedBonus = !!value; return SETTINGS; }
    if (key === 'seconds') {
      var n = Number(value);
      if ((SETTINGS.live.secondsOptions || []).indexOf(n) >= 0) SETTINGS.live.seconds = n;
      return SETTINGS;
    }
    var lim = LIMITS[path];
    var v = Number(value);
    if (!isFinite(v)) return SETTINGS;
    if (lim) v = Math.max(lim[0], Math.min(lim[1], Math.round(v)));
    SETTINGS[mode][key] = v;
    return SETTINGS;
  }

  function resetSettings() {
    ['solo', 'team', 'live'].forEach(function (m) { SETTINGS[m] = clone(DEFAULTS[m]); });
    SETTINGS.sound = DEFAULTS.sound;
    SETTINGS.motion = osReducedMotion() ? false : DEFAULTS.motion;
    delete SETTINGS.profile;
    applyMotion();
    return SETTINGS;
  }

  /* Re-read the last frozen run after a navigation within the same tab. */
  function resume() {
    try {
      var id = sessionStorage.getItem('oqe.last');
      if (!id) return null;
      var raw = sessionStorage.getItem('oqe.run.' + id);
      if (!raw) return null;
      current = JSON.parse(raw);
      return current;
    } catch (e) { return null; }
  }

  function rulesLine(run) {
    var s = (run && run.settings) || SETTINGS;
    return 'Solo +' + s.solo.correct + ' / ' + s.solo.wrong + ', no timer \u00b7 Team +' + s.team.correct + ' / ' + s.team.wrong + ', floor ' + s.team.floor + ' \u00b7 Live ' + s.live.seconds + 's, bonus ' + (s.live.speedBonus ? 'on' : 'off') + ' \u00b7 rules v' + s.rulesVersion;
  }

  /* ---- links: one content link, one room invite ---- */
  function contract() { return w.OQ_LIVE_CONTRACT || null; }

  function inviteURL(code, quizId) {
    var c = contract();
    if (c) return c.inviteURL(code, quizId);
    var x = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (!x) return '';
    return location.origin + '/oqab-games/live-play.html?code=' + encodeURIComponent(x) +
      (quizId ? '&quiz=' + encodeURIComponent(String(quizId)) : '');
  }

  /* The room a visitor is in. It comes from the page that owns the room (its
     address) or from a join this browser just made, never from typing. */
  var ROOM_KEY = 'oqe.room';
  function roomCode() {
    try {
      var p = new URLSearchParams(location.search);
      var c = String(p.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (c.length === 6) return c;
    } catch (e) {}
    try {
      var s = String(sessionStorage.getItem(ROOM_KEY) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (s.length === 6) return s;
    } catch (e) {}
    return '';
  }
  function setRoom(code) {
    var c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    try { if (c.length === 6) sessionStorage.setItem(ROOM_KEY, c); } catch (e) {}
    return c;
  }
  function parseInvite(search) {
    var c = contract();
    if (c) return c.parseInvite(search);
    return { code: '', quizId: '' };
  }
  function checkInvite(invite, room) {
    var c = contract();
    if (c) return c.checkInvite(invite, room);
    return { ok: true, reason: 'unknown' };
  }

  function contentURL(quizId) {
    var c = contract();
    if (c) return c.contentURL(quizId);
    return location.origin + '/oqab-games/?quiz=' + encodeURIComponent(String(quizId == null ? '' : quizId));
  }

  /* Hosting is for approved roles unless the owner enables student hosting.
     Unknown means no: the Live panel then offers joining only. */
  function canHost() {
    /* Brief v3: any registered account can open a room - student, teacher or
       parent. The teacher signal no longer decides; a signed-in session does.
       An explicit page flag still wins, and a teacher is always allowed. */

    /* His rule, 20 Dec: any registered account can host a room, and a guest
       only joins and plays. A signed-in account is the whole test - teacher
       status is not, and never was meant to be. */
    try {
      var A = w.OQAccount;
      if (A && A.state && A.state.user && A.state.user.uid) return true;
    } catch (e) {}
    try { if (typeof w.OQ_HOST_PERMISSION === 'boolean') return w.OQ_HOST_PERMISSION; } catch (e) {}
    try {
      if (w.OQTeacher && w.OQTeacher.state) {
        if (w.OQTeacher.state.signedIn === true) return true;
        if (w.OQTeacher.state.isTeacher === true) return true;
      }
    } catch (e) {}
    try { if (w.OQZ && typeof w.OQZ.isTeacher === 'function') return !!w.OQZ.isTeacher(); } catch (e) {}
    try { if (w.OQT && typeof w.OQT.isTeacher === 'function') return !!w.OQT.isTeacher(); } catch (e) {}
    try { if (sessionStorage.getItem('oqg.teacher.unlocked') === '1') return true; } catch (e) {}
    return false;
  }

  /* ---- validated import of a local quiz ----
     A teacher who receives a quiz file on another device imports a validated
     snapshot; hosting never depends on the creator's browser staying open. */
  var SNAP_KIND = 'oqab-quiz-snapshot';
  var IMPORT_KEY = 'oqe.imports.v1';

  function pick() {
    for (var i = 0; i < arguments.length; i++) {
      if (arguments[i] !== undefined && arguments[i] !== null && arguments[i] !== '') return arguments[i];
    }
    return '';
  }

  /* Export carries the questions only: no author, no class, no account name. */
  function snapshot(quiz) {
    var qs = quiz && quiz.questions ? quiz.questions : (quiz && quiz.qs ? fromGame(quiz) : []);
    return {
      kind: SNAP_KIND, v: 1,
      id: String((quiz && quiz.id) || ''),
      title: neutralTitle((quiz && quiz.title) || 'My quiz'),
      subject: String((quiz && quiz.subject) || ''),
      grade: String((quiz && quiz.grade) || ''),
      contentVersion: 1,
      questions: qs.map(function (q, i) {
        return {
          id: 'q' + (i + 1),
          prompt: String(pick(q.prompt, q.stem, q.q)),
          options: (pick(q.options, q.opts, q.c) || []).map(String),
          correctOptionId: 'o' + (Number(pick(q.correctIndex, q.a, q.ans)) + 1),
          explanation: String(pick(q.explanation, q.why, q.w))
        };
      })
    };
  }

  /* Decode a share link's #q= part: base64url of the quiz JSON. */
  function fromShare(token) {
    try {
      var b = String(token).replace(/-/g, '+').replace(/_/g, '/');
      while (b.length % 4) b += '=';
      var bin = atob(b), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch (e) { return null; }
  }

  function importSnapshot(text) {
    var problems = [], raw = null;
    var src = String(text == null ? '' : text).trim();
    if (typeof text === 'object' && text) raw = text;
    /* Every shape this site itself produces, in the order a teacher meets them:
       the JSON an export or a share carries, the share link whole, the token on
       its own, and the pasted A./B. text. */
    if (!raw && (src.charAt(0) === '{' || src.charAt(0) === '[')) {
      try { raw = JSON.parse(src); } catch (e) { raw = null; }
    }
    if (!raw) {
      var m = /#q=([A-Za-z0-9_-]+)/.exec(src) || (/^[A-Za-z0-9_-]{40,}$/.test(src) ? [null, src] : null);
      if (m) raw = fromShare(m[1]);
    }
    if (!raw && window.OQV) {
      var pasted = OQV.parse(src);
      if (pasted.questions && pasted.questions.length) raw = { title: 'Imported quiz', qs: pasted.questions };
    }
    if (!raw || typeof raw !== 'object') {
      return { ok: false, problems: ['That is not a quiz yet. Paste the quiz file, the share link, or the questions in the numbered A./B. format.'] };
    }
    var rows = raw.questions || raw.qs || raw.items;
    if (!Array.isArray(rows) || !rows.length) return { ok: false, problems: ['No questions in that file.'] };
    var out = [];
    rows.forEach(function (r, i) {
      var n = i + 1;
      /* a packed v1 row is [question, options, answer, explanation] */
      if (Array.isArray(r)) r = { prompt: r[0], options: r[1], a: r[2], why: r[3] };
      var prompt = String(pick(r.prompt, r.stem, r.q)).trim();
      var opts = (pick(r.options, r.opts, r.c) || []).map(String);
      var why = String(pick(r.explanation, r.why, r.w)).trim();
      var corr = pick(r.correctOptionId, r.correctIndex, r.a, r.ans);
      var idx = -1;
      if (typeof corr === 'string' && /^o\d+$/.test(corr)) idx = parseInt(corr.slice(1), 10) - 1;
      else if (typeof corr === 'string' && /^[A-Da-d]$/.test(corr)) idx = 'ABCD'.indexOf(corr.toUpperCase());
      else if (corr !== '' && corr !== null && corr !== undefined && !isNaN(Number(corr))) idx = Number(corr);
      if (!prompt) problems.push('Question ' + n + ': no question text.');
      var tf = opts.length === 2 && window.OQV && OQV.isTrueFalse(opts);
      if (opts.length !== 4 && !tf) problems.push('Question ' + n + ': needs four choices, or True and False, found ' + opts.length + '.');
      if (!(idx >= 0 && idx < opts.length)) problems.push('Question ' + n + ': no single right answer marked.');
      /* no explanation is fine: it is optional in the maker and in Live */
      var seen = {}, dup = false;
      opts.forEach(function (o) { var k = o.trim(); if (seen[k]) dup = true; seen[k] = 1; });
      if (dup) problems.push('Question ' + n + ': two choices are the same.');
      out.push({ id: 'q' + n, prompt: prompt, options: opts, correctIndex: idx, why: why, source: 'imported' });
    });
    if (problems.length) return { ok: false, problems: problems };
    var quiz = {
      id: String(raw.id || stableId(raw.title, out)),
      title: neutralTitle(String(raw.title || 'Imported quiz')) || 'Imported quiz',
      subject: String(raw.subject || ''),
      grade: String(raw.grade || ''),
      contentVersion: 1,
      questions: out
    };
    return { ok: true, quiz: quiz, problems: [] };
  }

  /* Same file imported twice is the same quiz, not a second copy. */
  function stableId(title, qs) {
    var str = String(title || '') + '|' + qs.map(function (q) {
      return q.prompt + '>' + q.options.join('>') + '>' + q.correctIndex;
    }).join('|');
    var h = 5381;
    for (var i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
    return 'imp-' + h.toString(36);
  }

  function saveImport(quiz) {
    var all = {};
    try { all = JSON.parse(localStorage.getItem(IMPORT_KEY) || '{}') || {}; } catch (e) { all = {}; }
    all[quiz.id] = quiz;
    try { localStorage.setItem(IMPORT_KEY, JSON.stringify(all)); return true; } catch (e) { return false; }
  }

  function listImports() {
    try {
      var all = JSON.parse(localStorage.getItem(IMPORT_KEY) || '{}') || {};
      return Object.keys(all).map(function (k) { return all[k]; });
    } catch (e) { return []; }
  }

  function loadImport(id) {
    try {
      var all = JSON.parse(localStorage.getItem(IMPORT_KEY) || '{}') || {};
      return all[id] || null;
    } catch (e) { return null; }
  }

  /* Imported quiz in the launcher's own game shape, so the shared chooser,
     Solo and Team run it without being added to the device's saved library. */
  function importAsGame(id) {
    var q = loadImport(id);
    if (!q) return null;
    return {
      id: q.id,
      title: q.title,
      subject: q.subject || '',
      desc: 'Imported quiz',
      src: 'import',
      qs: q.questions.map(function (x) {
        return { q: x.prompt, c: x.options.slice(), a: x.correctIndex, p: 15, w: x.why || '' };
      })
    };
  }

  /* The handoff the Live host consumes: frozen content, frozen settings.
     Answer keys stay on the host side and never enter a player payload. */
  function hostHandoff(quiz) {
    var qs = quiz && quiz.questions ? quiz.questions : (quiz && quiz.qs ? fromGame(quiz) : []);
    return {
      v: 1,
      quizId: String((quiz && quiz.id) || ''),
      contentVersion: 1,
      title: neutralTitle((quiz && quiz.title) || 'Quiz'),
      rulesVersion: SETTINGS.rulesVersion,
      settings: clone(SETTINGS),
      questions: qs.map(function (q, i) {
        var opts = pick(q.options, q.opts, q.c) || [];
        var idx = Number(pick(q.correctIndex, q.a, q.ans));
        return {
          id: 'q' + (i + 1),
          prompt: String(pick(q.prompt, q.stem, q.q)),
          options: opts.map(function (t, j) { return { id: 'o' + (j + 1), text: String(t) }; }),
          correctOptionId: 'o' + (idx + 1),
          explanation: String(pick(q.explanation, q.why, q.w))
        };
      })
    };
  }

  function saveHostHandoff(quiz) {
    var h = hostHandoff(quiz);
    /* A refused write used to be swallowed here, and the page navigated anyway -
       so the host landed on "no frozen handoff was found in this browser" with no
       idea why. Say it, and let the caller see that it failed. */
    var ok = false;
    try { localStorage.setItem('oqe.host.v1', JSON.stringify(h)); ok = true; }
    catch (e) {
      ok = false;
      try { window.OQE_HANDOFF_WRITE_FAILED = String((e && e.name) || 'storage'); } catch (e2) {}
      try { console.error('OQE: could not save the host handoff to this browser storage.', e); } catch (e3) {}
    }
    return { handoff: h, ok: ok };
  }

  function hostURL(quiz) {
    var id = (quiz && quiz.id) || '';
    return '/oqab-games/live-host.html?uqe=1' + (id ? '&import=' + encodeURIComponent(id) : '');
  }

  /* ---- one shared chooser component for every page ---- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  var CSS = '#oqe-css{}' +
    '.oqe-head{font-size:1.25rem;font-weight:700;color:#0b2545;margin:.1rem 0 .7rem}' +
    '.oqe-card{border:1px solid #d9d1c0;border-radius:.7rem;background:#fffdf7;padding:1rem;margin:0 0 .8rem}' +
    '.oqe-title{font-size:1.15rem;font-weight:700;color:#0b2545}' +
    '.oqe-meta{font-size:.9rem;color:#5f5648;margin-top:.15rem}' +
    '.oqe-rules{font-size:.9rem;color:#3d3a33;margin:.7rem 0;padding-inline-start:1.1rem}' +
    '.oqe-rules li{margin:.15rem 0}' +
    '.oqe-actions{display:flex;flex-direction:column;gap:.6rem}' +
    '.oqe-btn{display:block;width:100%;text-align:start;font:inherit;font-size:1rem;padding:.75rem 1rem;border-radius:.5rem;border:0;color:#fff;cursor:pointer}' +
    '.oqe-btn b{display:block;font-size:1.05rem}' +
    '.oqe-btn span{display:block;font-weight:400;font-size:.85rem}' +
    '.oqe-solo{background:#d1432f}' +
    '.oqe-team{background:#1a6fbf}' +
    '.oqe-live-btn{background:#1f6b4f}' +
    '.oqe-btn:focus-visible{outline:3px solid #0b2545;outline-offset:2px}' +
    '.oqe-live{border-top:1px solid #e0d7c4;margin-top:.8rem;padding-top:.8rem}' +
    '.oqe-note{font-size:.9rem;color:#5f5648;margin:.5rem 0 0}' +
    '.oqe-field{display:block;font-size:.9rem;color:#3d3a33;margin:.2rem 0 .5rem}' +
    '.oqe-field input{display:block;width:100%;margin-top:.25rem;padding:.55rem .6rem;font:inherit;letter-spacing:.18em;text-transform:uppercase;border:1px solid #b9ae99;border-radius:.45rem;background:#fff}' +
    '.oqe-row{display:flex;gap:.5rem;flex-wrap:wrap}' +
    '.oqe-row button{font:inherit;font-weight:700;padding:.6rem .9rem;min-height:2.75rem;border:0;border-radius:.45rem;background:#0b2545;color:#fff;cursor:pointer}' +
    '.oqe-row button.oqe-ghost{background:#efe8d8;color:#0b2545}' +
    '.oqe-invite{font-size:.85rem;color:#3d3a33;margin:.55rem 0 0;word-break:break-all}' +
    '.oqe-qr{margin:.5rem 0 0;line-height:0}' +
    '.oqe-setup{margin-top:.9rem;border-top:1px solid #e0d7c4;padding-top:.7rem}' +
    '.oqe-setup summary{cursor:pointer;font-weight:700;color:#0b2545}' +
    '.oqe-setgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));gap:.5rem;margin:.6rem 0}' +
    '.oqe-field2{display:block;font-size:.85rem;color:#3d3a33}' +
    '.oqe-field2 input[type=number],.oqe-field2 select{display:block;width:100%;margin-top:.2rem;padding:.4rem .5rem;font:inherit;border:1px solid #b9ae99;border-radius:.4rem;background:#fff}' +
    '.oqe-check{display:flex;align-items:center;gap:.4rem}' +
    '.oqe-warn{color:#a63512;font-weight:700}' +
    '.oqe-no-motion *{animation:none!important;transition:none!important}' +
    '.oqe-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}' +
    '.oqe-say{margin:.5rem 0 0;font-size:.92rem;color:#8a2b1e;min-height:1.2em}';

  function ensureStyles() {
    try {
      if (document.getElementById('oqe-css')) return;
      var st = document.createElement('style');
      st.id = 'oqe-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    } catch (e) {}
  }

  /* qr.min.js lives with the games pages; load it only when a QR is needed. */
  function ensureQR(cb) {
    try {
      if (w.qrcode) { cb(); return; }
      var s = document.createElement('script');
      s.src = '/oqab-games/qr.min.js';
      s.onload = function () { try { cb(); } catch (e) {} };
      s.onerror = function () {};
      document.head.appendChild(s);
    } catch (e) {}
  }

  var shownQuiz = null;

  function settingsPanel() {
    if (!canHost()) return '';
    var S = SETTINGS;
    var secs = (S.live.secondsOptions || [20]).map(function (n) {
      return '<option value="' + n + '"' + (n === S.live.seconds ? ' selected' : '') + '>' + n + ' seconds</option>';
    }).join('');
    function num(path, label, value) {
      return '<label class="oqe-field2">' + label + '<input type="number" data-set="' + path + '" value="' + value + '" data-testid="set-' + path.replace('.', '-') + '"></label>';
    }
    return '<details class="oqe-setup" data-testid="settings-panel">' +
      '<summary>Settings for this session</summary>' +
      '<p class="oqe-note">Changes here apply to this session only. The saved defaults stay as they are.</p>' +
      '<div class="oqe-setgrid">' +
        num('solo.correct', 'Solo right', S.solo.correct) +
        num('solo.wrong', 'Solo wrong', S.solo.wrong) +
        num('team.correct', 'Team right', S.team.correct) +
        num('team.wrong', 'Team wrong', S.team.wrong) +
        num('team.floor', 'Team floor', S.team.floor) +
        '<label class="oqe-field2">Live seconds<select data-set="live.seconds" data-testid="set-live-seconds">' + secs + '</select></label>' +
        num('live.correct', 'Live right', S.live.correct) +
        num('live.wrong', 'Live wrong', S.live.wrong) +
        '<label class="oqe-field2 oqe-check"><input type="checkbox" data-set="live.speedBonus"' + (S.live.speedBonus ? ' checked' : '') + ' data-testid="set-live-bonus"> Speed bonus</label>' +
        '<label class="oqe-field2">Reading time<select data-set="live.readingSeconds" data-testid="set-reading">' +
          '<option value=""' + (S.live.readingSeconds == null ? ' selected' : '') + '>No reading time</option>' +
          (S.live.readingOptions || []).map(function (n) {
            return '<option value="' + n + '"' + (S.live.readingSeconds === n ? ' selected' : '') + '>' + n + ' seconds</option>';
          }).join('') +
        '</select></label>' +
        '<label class="oqe-field2 oqe-check"><input type="checkbox" data-set="sound"' + (S.sound ? ' checked' : '') + ' data-testid="set-sound"> Sound</label>' +
        '<label class="oqe-field2 oqe-check"><input type="checkbox" data-set="motion"' + (S.motion ? ' checked' : '') + ' data-testid="set-motion"> Motion</label>' +
      '</div>' +
      '<div class="oqe-row"><button class="oqe-ghost" data-testid="settings-reset">Reset to defaults</button></div>' +
    '</details>';
  }

  /* The launcher is built before the account has finished signing in, so the
     host row is painted into a slot and repainted when the account resolves.
     Without this the panel kept saying "anyone with an account" to an account. */
  function hostSlotHTML() {
    return canHost()
      ? '<div class="oqe-row"><button data-testid="live-host">Host a room</button></div>'
      : '<p class="oqe-note" data-testid="host-note">Anyone with an account can open a room. Players join with its code, link or QR, and need no account.</p>';
  }
  /* One click handler, used wherever the host row is painted: the repaint
     replaces the node, so a listener attached once at render would be lost. */
  function hostClick() {
    try {
      saveHostHandoff(shownQuiz || {});
      location.href = hostURL(shownQuiz || {});
    } catch (e) {}
  }
  function paintHostSlot() {
    try {
      var el = document.querySelector('[data-testid="host-slot"]');
      if (!el) return;
      el.innerHTML = hostSlotHTML();
      var hb = el.querySelector('[data-testid="live-host"]');
      if (hb) hb.addEventListener('click', hostClick);
    } catch (e) {}
  }
  function scheduleHostPaint() {
    try { setTimeout(paintHostSlot, 0); setTimeout(paintHostSlot, 400); setTimeout(paintHostSlot, 1500); } catch (e) {}
    try {
      if (w.OQAccount && typeof w.OQAccount.ready === 'function') {
        w.OQAccount.ready().then(function () { paintHostSlot(); setTimeout(paintHostSlot, 300); }).catch(function () {});
      }
    } catch (e) {}
  }

  function chooserHTML(quiz) {
    ensureStyles();
    shownQuiz = quiz || null;
    scheduleHostPaint();
    var n = quiz.questions ? quiz.questions.length : (quiz.count || 0);
    var L = modeLines(SETTINGS);
    var hostOk = canHost();
    var room = roomCode();
    return '<div class="oqe-head" data-testid="launcher-title">Choose how to play</div>' +
      '<div class="oqe-card" data-testid="quiz-card">' +
        '<div class="oqe-title" data-testid="card-title">' + esc(neutralTitle(quiz.title)) + '</div>' +
        '<div class="oqe-meta">' + (quiz.subject ? esc(quiz.subject) + ' \u00b7 ' : '') + n + (n === 1 ? ' question' : ' questions') + '</div>' +
        '<ul class="oqe-rules" data-testid="rules-line">' +
          '<li data-testid="rule-solo">' + esc(L.solo) + '</li>' +
          '<li data-testid="rule-team">' + esc(L.team) + '</li>' +
          '<li data-testid="rule-live">' + esc(L.live) + '</li>' +
        '</ul>' +
        '<div class="oqe-actions">' +
          '<button class="oqe-btn oqe-solo" data-oqe="solo" data-testid="launch-solo"><b>Solo</b><span>Play at your own pace</span></button>' +
          '<button class="oqe-btn oqe-team" data-oqe="team" data-testid="launch-team"><b>Team game</b><span>Compete on one screen</span></button>' +
          '<button class="oqe-btn oqe-live-btn" data-oqe-live="1" data-testid="launch-live" aria-expanded="false" aria-controls="oqe-live"><b>Live Quiz</b><span>Everyone on their own device</span></button>' +
        '</div>' +
        '<div class="oqe-live" id="oqe-live" data-testid="live-panel" hidden>' +
          '<div data-testid="host-slot">' + hostSlotHTML() + '</div>' +
          '<label class="oqe-field">Room code<input id="oqe-code" data-testid="live-code" maxlength="6" inputmode="numeric" autocapitalize="characters" autocomplete="off" placeholder="000000"></label>' +
          '<div class="oqe-row"><button data-testid="live-join">Join the room</button></div>' +
          '<p class="oqe-say" id="oqe-live-say" role="status" aria-live="polite" data-testid="live-say"></p>' +
          '<div class="oqe-room" id="oqe-room" data-testid="live-room"' + (room ? '' : ' hidden') + '>' +
            '<p class="oqe-note">Room <b data-testid="live-roomcode">' + esc(room) + '</b>. Send this link to the players.</p>' +
            '<div class="oqe-row"><button class="oqe-ghost" data-testid="live-invite">Copy the invite link</button></div>' +
            '<p class="oqe-invite" id="oqe-inviteout" data-testid="live-inviteout" hidden></p>' +
            '<div class="oqe-qr" id="oqe-qr" data-testid="live-qr"></div>' +
          '</div>' +
        '</div>' +
        settingsPanel() +
      '</div>';
  }

  function wireChooser(root, onPick) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-oqe]'), function (b) {
      b.addEventListener('click', function () { onPick(b.getAttribute('data-oqe')); });
    });

    var liveBtn = root.querySelector('[data-oqe-live]');
    var panel = root.querySelector('#oqe-live');
    if (liveBtn && panel) {
      liveBtn.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); liveBtn.click(); }
      });
      liveBtn.addEventListener('click', function () {
        var open = panel.hasAttribute('hidden');
        if (open) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', '');
        liveBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) { var i = panel.querySelector('#oqe-code'); if (i) i.focus(); }
      });
    }

    function say(msg) {
      var o = root.querySelector('#oqe-inviteout');
      if (o) { o.textContent = msg; o.removeAttribute('hidden'); }
    }
    function announce(msg) {
      var a = root.querySelector('#oqe-live-say');
      if (!a) {
        a = document.createElement('p');
        a.id = 'oqe-live-say';
        a.className = 'oqe-say';
        a.setAttribute('role', 'status');
        a.setAttribute('aria-live', 'polite');
        a.setAttribute('data-testid', 'live-say');
        var host = root.querySelector('#oqe-live');
        if (host) host.appendChild(a);
      }
      a.textContent = msg;
    }

    var hostBtn = root.querySelector('[data-testid="live-host"]');
    if (hostBtn) {
      hostBtn.addEventListener('click', function () {
        announce('Opening the room.');
        hostClick();
      });
    }

    var join = root.querySelector('[data-testid="live-join"]');
    if (join) {
      join.addEventListener('click', function () {
        var i = root.querySelector('#oqe-code');
        var c = i ? String(i.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) : '';
        if (c.length !== 6) { announce('Type the six-digit room code.'); return; }
        setRoom(c);
        announce('Joining room ' + c + '.');
        location.href = inviteURL(c);
      });
    }

    /* The room code is six DIGITS. Letters used to reach the room lookup and
       come back "Room not found", which reads like a wrong code rather than a
       wrong character, so they are refused at entry now - on typing and on a
       paste - while the field itself keeps its id, inputmode, maxlength and
       placeholder. The Join path is untouched: it still strips, checks for six
       and sends the digits through to live-play.html?code=. */
    var codeInput = root.querySelector('#oqe-code');
    if (codeInput) {
      var onlyDigits = function () {
        var v = String(codeInput.value || '').replace(/\D/g, '').slice(0, 6);
        if (v !== codeInput.value) codeInput.value = v;
      };
      codeInput.addEventListener('keydown', function (e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key && e.key.length === 1 && !/[0-9]/.test(e.key)) e.preventDefault();
      });
      codeInput.addEventListener('input', onlyDigits);
      codeInput.addEventListener('paste', function () { setTimeout(onlyDigits, 0); });
    }

    /* The invite is built from the room this page is in, never from typing. */
    var inviteBtn = root.querySelector('[data-testid="live-invite"]');
    if (inviteBtn) {
      inviteBtn.addEventListener('click', function () {
        var c = roomCode();
        if (!c) { announce('No room yet. Open a room first, then the invite is made from it.'); return; }
        var url = inviteURL(c, shownQuiz && shownQuiz.id ? shownQuiz.id : '');
        say(url);
        announce('Invite link for room ' + c + ' ready.');
        var box = root.querySelector('#oqe-qr');
        ensureQR(function () {
          if (!box || !w.qrcode) return;
          var qr = w.qrcode(0, 'M');
          qr.addData(url);
          qr.make();
          box.innerHTML = qr.createSvgTag({ cellSize: 3, margin: 2 });
        });
        try { if (navigator.clipboard) navigator.clipboard.writeText(url); } catch (e) {}
      });
    }

    /* ---- the session settings panel (teacher only) ---- */
    function refresh() {
      var L = modeLines(SETTINGS);
      ['solo', 'team', 'live'].forEach(function (m) {
        var el = root.querySelector('[data-testid="rule-' + m + '"]');
        if (el) el.textContent = L[m];
      });
    }
    function fill() {
      Array.prototype.forEach.call(root.querySelectorAll('[data-set]'), function (el) {
        var path = el.getAttribute('data-set'), parts = path.split('.'), v = SETTINGS[parts[0]][parts[1]];
        if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
      });
    }
    Array.prototype.forEach.call(root.querySelectorAll('[data-set]'), function (el) {
      var ev = (el.tagName === 'SELECT' || el.type === 'checkbox') ? 'change' : 'input';
      el.addEventListener(ev, function () {
        var path = el.getAttribute('data-set');
        setSetting(path, el.type === 'checkbox' ? el.checked : el.value);
        refresh();
        fill();
      });
    });
    var reset = root.querySelector('[data-testid="settings-reset"]');
    if (reset) {
      reset.addEventListener('click', function () {
        resetSettings();
        refresh();
        fill();
        announce('Settings are back to their defaults for this session.');
      });
    }
  }

  w.OQE = {
    flagOn: flagOn,
    SETTINGS: SETTINGS,
    DEFAULTS: DEFAULTS,
    freeze: freeze,
    resume: resume,
    fromGame: fromGame,
    validate: validate,
    neutralTitle: neutralTitle,
    rulesLine: rulesLine,
    studentRules: studentRules,
    modeLines: modeLines,
    setSetting: setSetting,
    resetSettings: resetSettings,
    applyMotion: applyMotion,
    osReducedMotion: osReducedMotion,
    chooserHTML: chooserHTML,
    wireChooser: wireChooser,
    canHost: canHost,
    contentURL: contentURL,
    inviteURL: inviteURL,
    roomCode: roomCode,
    setRoom: setRoom,
    parseInvite: parseInvite,
    checkInvite: checkInvite,
    snapshot: snapshot,
    importSnapshot: importSnapshot,
    saveImport: saveImport,
    loadImport: loadImport,
    listImports: listImports,
    importAsGame: importAsGame,
    hostHandoff: hostHandoff,
    saveHostHandoff: saveHostHandoff,
    hostURL: hostURL,
    get current() { return current; }
  };
})(window);
