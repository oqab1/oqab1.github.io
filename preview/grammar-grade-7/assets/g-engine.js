/* Oqab Grammar – Grade 7 engine: units, lessons, practice sessions, Mastery Meter.
   Reuses the MAP Training profile and the Skill Practice UI helpers, so the whole
   site shares one saved progress store and one set of question components. */
(function () {
  var G = (window.G = window.G || {});
  G.ROOT = '/preview/grammar-grade-7/';
  G.VERSION = 'v0.1 · 12 Dec 2026';

  G.load = function () {
    if (G.data) return Promise.resolve(G.data);
    return fetch(G.ROOT + 'data/units.json', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) { G.data = d; return d; })
      .catch(function () { G.data = { units: [] }; return G.data; });
  };
  G.unit = function (id) { return (G.data.units || []).filter(function (u) { return u.id === id; })[0]; };
  G.allLessons = function () {
    var out = [];
    (G.data.units || []).forEach(function (u) { (u.lessons || []).forEach(function (l) { out.push(l); }); });
    return out;
  };
  G.lesson = function (id) { return G.allLessons().filter(function (l) { return l.id === id; })[0]; };
  G.ready = function (u) { return (u.lessons || []).filter(function (l) { return l.ready; }); };

  /* progress lives in the MAP profile under `grammar`, next to the other sections */
  G.store = function () { var p = MAP.store.load(); if (!p.grammar) p.grammar = {}; return p; };
  G.state = function (p, id) {
    if (!p.grammar[id]) p.grammar[id] = { meter: 0, state: 'new', attempts: 0, correct: 0, level: 2, locked: 0, last: null, due: null, masteredAt: null, reached95: null };
    return p.grammar[id];
  };
  G.save = function (p) { MAP.store.save(p); };

  G.meter = {
    label: function (m, attempts) {
      if (m >= 100) return { en: 'Mastered', cls: 'ok' };
      if (m >= 80) return { en: 'Secure', cls: 'ok' };
      if (m >= 60) return { en: 'Learning well', cls: 'warn' };
      if (m > 0) return { en: 'Learning', cls: 'warn' };
      if (attempts > 0) return { en: 'Started', cls: 'new' };
      return { en: 'Not started', cls: 'new' };
    },
    /* a miss never costs more than a correct answer gains, and never breaks a locked milestone */
    record: function (st, correct, level, opts) {
      level = level || 2;
      opts = opts || {};
      var wasMastered = st.state === 'mastered';
      var gain = [4, 6, 8][level - 1] || 6;
      var loss = Math.min(gain, [2, 3, 4][level - 1] || 3);
      st.attempts++; if (correct) st.correct++;
      if (correct) st.meter = Math.min(100, st.meter + gain);
      else st.meter = Math.max(st.locked, st.meter - loss);
      [60, 80].forEach(function (m) { if (st.meter >= m && st.locked < m) st.locked = m; });
      if (st.meter >= 95 && !st.reached95) st.reached95 = new Date().toISOString();
      if (st.meter >= 100) {
        var ok = st.reached95 && (Date.now() - new Date(st.reached95).getTime() >= 86400000);
        if (!ok) st.meter = 99;
        else { st.state = 'mastered'; st.masteredAt = st.masteredAt || new Date().toISOString(); }
      }
      if (st.state !== 'mastered') st.state = st.meter >= 80 ? 'secure' : st.meter >= 60 ? 'learning-well' : st.meter > 0 ? 'learning' : 'new';
      st.last = new Date().toISOString();
      if (!correct) st.due = new Date(Date.now() + 86400000).toISOString();
      if (opts.retry) {
        if (st.meter >= 100) st.meter = 99;
        if (!wasMastered) {
          st.state = st.meter >= 80 ? 'secure' : st.meter >= 60 ? 'learning-well' : st.meter > 0 ? 'learning' : 'new';
          st.masteredAt = null;
        }
      }
      return st;
    }
  };

  G.lessonPack = {
    cache: {},
    load: function (id) {
      /* No lesson chosen yet: there is no file to ask for, and asking for
         data/lessons/null.json only produced a 404 in the console. */
      if (!id || id === 'null' || id === 'undefined') return Promise.resolve(null);
      if (G.lessonPack.cache[id]) return Promise.resolve(G.lessonPack.cache[id]);
      return fetch(G.ROOT + 'data/lessons/' + id + '.json', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('no lesson'); return r.json(); })
        .then(function (d) { G.lessonPack.cache[id] = d; return d; })
        .catch(function () { return null; });
    }
  };

  G.bank = {
    cache: {},
    load: function (id) {
      if (G.bank.cache[id]) return Promise.resolve(G.bank.cache[id]);
      return fetch(G.ROOT + 'data/items/' + id + '.json', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('no items'); return r.json(); })
        .then(function (d) { G.bank.cache[id] = d.items || []; return G.bank.cache[id]; })
        .catch(function () { G.bank.cache[id] = []; return []; });
    }
  };

  G.passages = {};
  G.passage = function (id) {
    if (!id) return Promise.resolve(null);
    if (G.passages[id]) return Promise.resolve(G.passages[id]);
    return fetch(G.ROOT + 'data/passages/' + id + '.json', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('no passage'); return r.json(); })
      .then(function (p) { G.passages[id] = p; return p; })
      .catch(function () { return null; });
  };

  /* a session is the lesson's own questions, in order of level */
  G.session = {
    LENGTH: 30,
    build: function (lessonId, p) {
      return G.bank.load(lessonId).then(function (items) {
        var st = G.state(p, lessonId);
        var lvl = st.level || 2;
        var order = items.slice().sort(function (a, b) {
          return Math.abs((a.level || 2) - lvl) - Math.abs((b.level || 2) - lvl);
        });
        return order.slice(0, G.session.LENGTH).map(function (it) { return { item: it, level: it.level || 2 }; });
      });
    }
  };

  G.unitProgress = function (p, u) {
    var list = u.lessons || [];
    if (!list.length) return 0;
    var sum = 0;
    list.forEach(function (l) { sum += G.state(p, l.id).meter; });
    return Math.round(sum / list.length);
  };

  G.nAnswers = function (n) { return n + (n === 1 ? ' answer' : ' answers'); };

  /* Passage box, same pattern as Skill Practice: capped height, a mini-bar that stays
     reachable while answering, and a tap to hide or show the text again. */
  G.passageBox = function (p) {
    if (!p) return '';
    var body = (p.text || '').split(/\n+/).map(function (par) { return '<p>' + MAP.esc(par) + '</p>'; }).join('');
    return '<div class="passbox" id="passbox">' +
      '<button type="button" class="passbar" id="passtoggle" aria-expanded="true" aria-controls="passtext">' +
        '<span class="plabel">Passage</span><span class="pact">Tap to hide</span></button>' +
      '<div class="passtext" id="passtext"><h3>' + MAP.esc(p.title) + '</h3>' + body + '</div></div>';
  };
})();
