/* Oqab Skill Practice engine — 48 micro-skills, Mastery Meter, session builder.
   Reuses the MAP Training profile (same localStorage key) so both sections share progress. */
(function () {
  var SP = (window.SP = window.SP || {});
  SP.ROOT = '/preview/skill-practice/';
  SP.VERSION = 'v0.1 · 12 Dec 2026';

  SP.load = function () {
    if (SP.data) return Promise.resolve(SP.data);
    return fetch(SP.ROOT + 'data/skills.json', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) { SP.data = d; return d; })
      .catch(function () { SP.data = { units: [], skills: [] }; return SP.data; });
  };
  SP.skill = function (id) { return (SP.data.skills || []).filter(function (s) { return s.id === id; })[0]; };
  SP.unit = function (id) { return (SP.data.units || []).filter(function (u) { return u.id === id; })[0]; };

  /* progress lives in the MAP profile under `micro`, so one store serves both sections */
  SP.store = function () {
    var p = MAP.store.load();
    if (!p.micro) p.micro = {};
    return p;
  };
  SP.state = function (p, id) {
    if (!p.micro[id]) p.micro[id] = { meter: 0, state: 'new', attempts: 0, correct: 0, level: 2, locked: 0, last: null, due: null, masteredAt: null, reached95: null };
    return p.micro[id];
  };
  SP.save = function (p) { MAP.store.save(p); };

  SP.meter = {
    MILESTONES: [60, 80, 100],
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
        if (!ok) st.meter = 99; /* mastery waits for the delayed check */
        else { st.state = 'mastered'; st.masteredAt = st.masteredAt || new Date().toISOString(); }
      }
      if (st.state !== 'mastered') st.state = st.meter >= 80 ? 'secure' : st.meter >= 60 ? 'learning-well' : st.meter > 0 ? 'learning' : 'new';
      st.last = new Date().toISOString();
      if (!correct) { st.due = new Date(Date.now() + 86400000).toISOString(); }
      if (opts.retry) {
        /* a retry counts and earns normal credit, but a retry alone never completes mastery:
           mastery still needs a correct check a day or more after reaching 95. */
        if (st.meter >= 100) st.meter = 99;
        if (!wasMastered) {
          st.state = st.meter >= 80 ? 'secure' : st.meter >= 60 ? 'learning-well' : st.meter > 0 ? 'learning' : 'new';
          st.masteredAt = null;
        }
      }
      return st;
    }
  };

  SP.bank = {
    cache: {},
    load: function (skillId) {
      if (SP.bank.cache[skillId]) return Promise.resolve(SP.bank.cache[skillId]);
      return fetch(SP.ROOT + 'data/items/' + skillId + '.json', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('no items'); return r.json(); })
        .then(function (d) { SP.bank.cache[skillId] = d.items || []; return SP.bank.cache[skillId]; })
        .catch(function () { SP.bank.cache[skillId] = []; return []; });
    }
  };
  SP.passages = {};
  SP.passage = function (id) {
    if (!id) return Promise.resolve(null);
    if (SP.passages[id]) return Promise.resolve(SP.passages[id]);
    return fetch(SP.ROOT + 'data/passages/' + id + '.json', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('no passage'); return r.json(); })
      .then(function (p) { SP.passages[id] = p; return p; })
      .catch(function () { return null; });
  };

  SP.lesson = {
    load: function (skillId) {
      /* No skill chosen yet: nothing to fetch, so do not ask for null.json. */
      if (!skillId || skillId === 'null' || skillId === 'undefined') return Promise.resolve(null);
      return fetch(SP.ROOT + 'data/lessons/' + skillId + '.json', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('no lesson'); return r.json(); })
        .catch(function () { return null; });
    }
  };

  /* Passage box for practice: capped height, a mini-bar that stays reachable while
     answering, and a tap to hide or show the text again. */
  /* answer counts read correctly at one: "1 answer", "2 answers" */
  SP.nAnswers = function (n) { return n + (n === 1 ? ' answer' : ' answers'); };

  SP.passageBox = function (p) {
    if (!p) return '';
    var body = (p.text || '').split(/\n+/).map(function (par) { return '<p>' + MAP.esc(par) + '</p>'; }).join('');
    return '<div class="passbox" id="passbox">' +
      '<button type="button" class="passbar" id="passtoggle" aria-expanded="true" aria-controls="passtext">' +
        '<span class="plabel">Passage</span><span class="pact">Tap to hide</span></button>' +
      '<div class="passtext" id="passtext"><h3>' + MAP.esc(p.title) + '</h3>' + body + '</div></div>';
  };

  SP.session = {
    LENGTH: 10,
    build: function (skillId, p) {
      return SP.bank.load(skillId).then(function (items) {
        var st = SP.state(p, skillId);
        var lvl = st.level || 2;
        /* the same ten used to come back every session: nothing was shuffled and
           nothing remembered what had already been answered */
        var seen = st.seen || [];
        var fresh = items.filter(function (it) { return seen.indexOf(it.id) < 0; });
        var pool = fresh.length >= SP.session.LENGTH ? fresh : items.slice();
        var shuffled = pool.slice();
        for (var i = shuffled.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var t = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = t;
        }
        var order = shuffled.sort(function (a, b) {
          return Math.abs((a.level || 2) - lvl) - Math.abs((b.level || 2) - lvl);
        });
        var pick = order.slice(0, SP.session.LENGTH);
        st.seen = (st.seen || []).concat(pick.map(function (x) { return x.id; })).slice(-60);
        SP.save(p);
        return pick.map(function (it) { return { item: it, level: it.level || 2 }; });
      });
    }
  };

  /* MAP stores the finished diagnostic in profile.diag, not profile.diagnostic.
     Read whichever is there, and take the next five from diag.gaps when the
     older next5 list is not present. */
  SP.diagOf = function (p) { return (p && (p.diag || p.diagnostic)) || null; };
  /* The stored diagnostic keeps each subject as {level, W, n, correct}: there is
     no band field. Turn a level into "Band C" with MAP's own bands, and print
     nothing at all when the diagnostic has not produced a level yet (an
     unfinished run is saved with no reading or language block). */
  SP.bandText = function (x) {
    if (x === null || x === undefined) return '';
    if (typeof x === 'string') return 'Band ' + x;
    if (x.band) return 'Band ' + x.band;
    if (typeof x.level === 'number') {
      return (typeof MAP !== 'undefined' && MAP.level && MAP.level.short) ? MAP.level.short(x.level) : 'Band ' + x.level;
    }
    return '';
  };
  SP.diagLine = function (d) {
    if (!d) return '';
    var r = SP.bandText(d.reading), l = SP.bandText(d.language);
    if (r && l) return 'Reading ' + r + ' · Language ' + l;
    if (r || l) return (r ? 'Reading ' + r : 'Language ' + l);
    if (d.overall && typeof MAP !== 'undefined' && MAP.level && MAP.level.short) return MAP.level.short(d.overall);
    return '';
  };
  SP.nextFive = function (d) {
    if (!d) return [];
    if (d.next5 && d.next5.length) return d.next5;
    return (d.gaps || []).map(function (g) {
      var m = (typeof MAP !== 'undefined' && MAP.skill) ? MAP.skill(g.skill) : null;
      return { n: m ? m.n : g.skill, name: m ? m.name : String(g.skill) };
    });
  };
  SP.recommend = function (p) {
    var out = [];
    var d = SP.diagOf(p);
    var five = SP.nextFive(d);
    if (five.length) {
      five.forEach(function (sk) {
        var first = (SP.data.skills || []).filter(function (s) { return s.map_skill === sk.n && s.starred; })[0];
        if (first && !out.some(function (x) { return x.id === first.id; })) out.push({ skill: first, why: 'Your MAP diagnostic put ' + sk.name + ' in the next five' });
      });
    }
    (SP.data.skills || []).forEach(function (s) {
      var st = p.micro && p.micro[s.id];
      if (st && st.due && new Date(st.due) <= new Date() && out.length < 5 && !out.some(function (x) { return x.id === s.id; }))
        out.push({ skill: s, why: 'Review due: you missed this one earlier' });
    });
    if (!out.length) {
      (SP.data.skills || []).filter(function (s) { return s.starred; }).slice(0, 5).forEach(function (s) {
        out.push({ skill: s, why: 'Start here: first skill in ' + s.unit });
      });
    }
    return out.slice(0, 5);
  };

  SP.ring = function (pct, size) {
    size = size || 46;
    var r = (size - 8) / 2, c = 2 * Math.PI * r, off = c * (1 - Math.min(100, pct) / 100);
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true">' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="#e2d9c8" stroke-width="6"/>' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="#4a3fa8" stroke-width="6" stroke-linecap="round" stroke-dasharray="' + c + '" stroke-dashoffset="' + off + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/></svg>';
  };

  SP.unitProgress = function (p, unitId) {
    var list = (SP.data.skills || []).filter(function (s) { return s.unit === unitId && s.starred; });
    if (!list.length) return 0;
    var sum = 0;
    list.forEach(function (s) { var st = p.micro && p.micro[s.id]; sum += st ? st.meter : 0; });
    return Math.round(sum / list.length);
  };
})();
