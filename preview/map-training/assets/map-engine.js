/* MAP Training engine v2 — Oqab Level adaptive system (spec 2026-12-12).
   One engine for the diagnostic, training, mock, report and study plan.
   Reading and Language Usage only. Student-facing text is English only. */
(function (root) {
  var MAP = (root.MAP = root.MAP || {});
  var hasWindow = (typeof window !== 'undefined');

  MAP.ROOT = '/preview/map-training/';
  MAP.VERSION = 'v2.0 · 12 Dec 2026';
  MAP.LENGTH = { diagnostic: 48, mock: 40, train: 12, trainSkill: 10, probe: 8, review: 6, mission: 10 };
  MAP.STAGES = [12, 36, 48];              /* break after item 12 and item 36 */
  MAP.PER_SKILL_DIAG = 4;                 /* 48 / 12 skills */

  MAP.DISCLAIMER = 'MAP-style training by Mr. Ahmed Oqab. Not an official NWEA test and not a RIT score. ' +
    'It measures Reading and Language Usage only — not listening, speaking, or writing production.';

  MAP.SUBJECTS = [
    { id: 'reading', name: 'Reading' },
    { id: 'language', name: 'Language Usage' }
  ];

  MAP.SKILLS = [
    { id: 'vocab-context', n: 1, subject: 'reading', name: 'Vocabulary in context', short: 'R1' },
    { id: 'word-parts', n: 2, subject: 'reading', name: 'Word parts and academic words', short: 'R2' },
    { id: 'literary-theme', n: 3, subject: 'reading', name: 'Literary text: theme, character, plot', short: 'R3' },
    { id: 'literary-craft', n: 4, subject: 'reading', name: 'Literary text: structure and craft', short: 'R4' },
    { id: 'info-central-idea', n: 5, subject: 'reading', name: 'Informational text: central idea and summary', short: 'R5' },
    { id: 'info-inference', n: 6, subject: 'reading', name: 'Informational text: inference and evidence', short: 'R6' },
    { id: 'grammar', n: 7, subject: 'language', name: 'Grammar usage', short: 'L1' },
    { id: 'sentences', n: 8, subject: 'language', name: 'Sentence structure', short: 'L2' },
    { id: 'mechanics-punctuation', n: 9, subject: 'language', name: 'Mechanics: capitals and punctuation', short: 'L3' },
    { id: 'mechanics-spelling', n: 10, subject: 'language', name: 'Mechanics: spelling and confused words', short: 'L4' },
    { id: 'writing-revision', n: 11, subject: 'language', name: 'Writing revision', short: 'L5' },
    { id: 'writing-organization', n: 12, subject: 'language', name: 'Writing organization', short: 'L6' }
  ];

  MAP.BANDS = [
    { id: 'A', name: 'Foundation', min: 100, max: 159, sub: [[100, 119, 'low'], [120, 139, 'mid'], [140, 159, 'high']] },
    { id: 'B', name: 'Developing', min: 160, max: 199, sub: [[160, 172, 'low'], [173, 185, 'mid'], [186, 199, 'high']] },
    { id: 'C', name: 'Grade level', min: 200, max: 239, sub: [[200, 212, 'low'], [213, 225, 'mid'], [226, 239, 'high']] },
    { id: 'D', name: 'Advanced', min: 240, max: 300, sub: [[240, 259, 'low'], [260, 279, 'mid'], [280, 300, 'high']] }
  ];

  MAP.SECTIONS = [
    { id: 'beginner', name: 'Beginner', bands: ['A'], start: 130, desc: 'Foundation: elementary, about A2' },
    { id: 'intermediate', name: 'Intermediate', bands: ['B', 'C'], start: 200, desc: 'Developing and grade level' },
    { id: 'advanced', name: 'Advanced', bands: ['D'], start: 250, desc: 'Native and near-native texts' }
  ];

  MAP.GRADE_START = { '2-4': 120, '5-6': 140, '7-8': 160, '9+': 180 };
  MAP.DEFAULT_START = 140;

  MAP.CAN_DO = {
    A: 'Reads short simple texts and finds stated facts; knows everyday words; recognizes correct simple sentences.',
    B: 'Understands main ideas of clear texts; guesses new words from context; controls common grammar with some errors.',
    C: 'Reads grade-level literary and informational texts; infers, compares, and cites evidence; chooses revisions that improve clarity.',
    D: 'Handles complex, native-level texts, subtle meaning, precise word choice, and sophisticated sentence control.'
  };
  MAP.CEFR = { A: 'roughly A2', B: 'roughly B1', C: 'roughly B2', D: 'roughly C1' };
  MAP.NEXT_LEVEL = {
    A: 'Next level (B): understand main ideas of clear texts, guess new words from context, and control common grammar.',
    B: 'Next level (C): read grade-level literary and informational texts, infer and cite evidence, and choose revisions that improve clarity.',
    C: 'Next level (D): handle complex native-level texts, subtle meaning, precise word choice, and sophisticated sentence control.',
    D: 'Keep stretching: read widely and precisely at the top band; the next step is finer control of subtle meaning.'
  };

  MAP.SKILL_ALIASES = {
    'grammar-parts': 'grammar', 'grammar-usage': 'grammar',
    'mechanics-caps': 'mechanics-punctuation', 'mechanics': 'mechanics-punctuation',
    'punctuation': 'mechanics-punctuation', 'spelling': 'mechanics-spelling',
    'vocabulary': 'vocab-context', 'writing-organisation': 'writing-organization'
  };
  /* The short codes (R1-R6, L1-L6) are printed on the progress page and in the
     reports, so a student can arrive with ?skill=R1 in the address. They have to
     resolve to the same skill as the long id, in any case. */
  MAP.SKILLS.forEach(function (s) {
    if (s.short) MAP.SKILL_ALIASES[String(s.short).toLowerCase()] = s.id;
    MAP.SKILL_ALIASES[String(s.id).toLowerCase()] = s.id;
  });
  MAP.normSkill = function (id) {
    var k = String(id == null ? '' : id).trim();
    return MAP.SKILL_ALIASES[k.toLowerCase()] || MAP.SKILL_ALIASES[k] || k;
  };
  MAP.skill = function (id) { id = MAP.normSkill(id); for (var i = 0; i < MAP.SKILLS.length; i++) if (MAP.SKILLS[i].id === id) return MAP.SKILLS[i]; return null; };
  MAP.skillsOf = function (subject) { return MAP.SKILLS.filter(function (s) { return !subject || s.subject === subject; }); };
  MAP.bandIndex = function (id) {
    for (var i = 0; i < MAP.BANDS.length; i++) if (MAP.BANDS[i].id === id) return i;
    return -1;
  };
  MAP.band = function (id) { for (var i = 0; i < MAP.BANDS.length; i++) if (MAP.BANDS[i].id === id) return MAP.BANDS[i]; return null; };
  MAP.section = function (id) { for (var i = 0; i < MAP.SECTIONS.length; i++) if (MAP.SECTIONS[i].id === id) return MAP.SECTIONS[i]; return null; };
  MAP.sectionForBand = function (bandId) {
    for (var i = 0; i < MAP.SECTIONS.length; i++) if (MAP.SECTIONS[i].bands.indexOf(bandId) >= 0) return MAP.SECTIONS[i];
    return MAP.SECTIONS[1];
  };

  /* ---------------- small helpers ---------------- */
  MAP.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  MAP.clamp = function (v) { return Math.max(100, Math.min(300, Math.round(v))); };
  MAP.now = function () { return new Date().toISOString(); };
  /* Every page that shows a review date calls this; without it a finished
     session throws before its summary renders. */
  MAP.fmtDate = function (v) {
    var d = (v instanceof Date) ? v : new Date(v);
    if (!d || isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  MAP.dayMs = 86400000;
  MAP.round = function (v, d) { var f = Math.pow(10, d || 0); return Math.round(v * f) / f; };
  MAP.seedRandom = function (seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s += 0x6D2B79F5;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* ---------------- levels ---------------- */
  MAP.level = {
    bandOf: function (l) {
      l = MAP.clamp(l);
      for (var i = 0; i < MAP.BANDS.length; i++) if (l <= MAP.BANDS[i].max) return MAP.BANDS[i];
      return MAP.BANDS[MAP.BANDS.length - 1];
    },
    subOf: function (l) {
      l = MAP.clamp(l);
      var b = MAP.level.bandOf(l);
      for (var i = 0; i < b.sub.length; i++) if (l >= b.sub[i][0] && l <= b.sub[i][1]) return { key: b.sub[i][2], index: i };
      return { key: 'mid', index: 1 };
    },
    name: function (l) {
      var b = MAP.level.bandOf(l), s = MAP.level.subOf(l);
      return 'Band ' + b.id + ', ' + s.key;
    },
    short: function (l) { return 'Band ' + MAP.level.bandOf(l).id; },
    line: function (l) {
      var b = MAP.level.bandOf(l), s = MAP.level.subOf(l);
      return MAP.sectionForBand(b.id).name + ' — Band ' + b.id + ', ' + s.key + ' (Oqab Level ' + MAP.clamp(l) + ')';
    },
    canDo: function (l) { return MAP.CAN_DO[MAP.level.bandOf(l).id]; },
    nextNeeds: function (l) { return MAP.NEXT_LEVEL[MAP.level.bandOf(l).id]; }
  };

  /* ---------------- bank ----------------
     Everything is loaded once: 480 items across four bands plus the passages.
     An item can only be served adaptively when it carries an authored difficulty
     (100-300). Band B/C items wait for the Muse tag file, so they stay in the
     bank but out of adaptive selection until then. */
  MAP.bank = {
    manifest: null, links: null, items: [], byId: {}, passages: {}, cells: {}, ready: null, base: null,
    init: function (base) {
      if (MAP.bank.ready) return MAP.bank.ready;
      MAP.bank.base = base || MAP.ROOT;
      var get = function (url) {
        return fetch(url, { cache: 'no-store' }).then(function (r) {
          if (!r.ok) throw new Error(url + ' ' + r.status);
          return r.json();
        });
      };
      MAP.bank.ready = get(MAP.bank.base + 'data/bank.json').then(function (m) {
        MAP.bank.manifest = m;
        var files = (m.batches || []).map(function (b) { return b.file; });
        return Promise.all(files.map(function (f) { return get(MAP.bank.base + f).catch(function () { return { items: [] }; }); }));
      }).then(function (lists) {
        lists.forEach(function (d) {
          var arr = d && d.items ? d.items : (Array.isArray(d) ? d : []);
          arr.forEach(MAP.bank.add);
        });
        var ids = (MAP.bank.manifest.passages || []).map(function (p) {
          return String(p).replace(/^data\/passages\//, '').replace(/\.json$/, '');
        });
        return Promise.all(ids.map(function (id) {
          return get(MAP.bank.base + 'data/passages/' + id + '.json').catch(function () { return null; });
        }));
      }).then(function (ps) {
        ps.forEach(function (p) { if (p && p.id) MAP.bank.passages[p.id] = p; });
        return get(MAP.bank.base + 'data/links.json').catch(function () { return null; });
      }).then(function (links) {
        MAP.bank.links = links || {};
        return MAP.bank;
      }).catch(function (e) {
        MAP.bank.manifest = MAP.bank.manifest || { bank_version: 'missing', batches: [], passages: [] };
        return MAP.bank;
      });
      return MAP.bank.ready;
    },
    add: function (it) {
      if (!it || !it.id || MAP.bank.byId[it.id]) return;
      it.skill = MAP.normSkill(it.skill);
      it.difficulty = (it.difficulty === null || it.difficulty === undefined) ? null : Number(it.difficulty);
      it.subject = String(it.subject || '').toLowerCase();
      MAP.bank.items.push(it);
      MAP.bank.byId[it.id] = it;
      var k = it.subject + '/' + it.skill + '/' + it.band;
      (MAP.bank.cells[k] = MAP.bank.cells[k] || []).push(it);
    },
    /* test seam: inject items without the network */
    setData: function (items, passages, links) {
      MAP.bank.items = []; MAP.bank.byId = {}; MAP.bank.cells = {}; MAP.bank.passages = passages || {};
      MAP.bank.links = links || {};
      MAP.bank.manifest = { bank_version: 'test', batches: [], passages: [] };
      (items || []).forEach(MAP.bank.add);
      MAP.bank.ready = Promise.resolve(MAP.bank);
      return MAP.bank;
    },
    cell: function (subject, skill, band) { return MAP.bank.cells[subject + '/' + MAP.normSkill(skill) + '/' + band] || []; },
    tagged: function (subject) {
      return MAP.bank.items.filter(function (it) {
        return it.difficulty !== null && (!subject || it.subject === subject);
      });
    },
    counts: function () {
      var out = { total: MAP.bank.items.length, tagged: 0, byBand: {}, byCell: {} };
      MAP.bank.items.forEach(function (it) {
        out.byBand[it.band] = (out.byBand[it.band] || 0) + 1;
        if (it.difficulty !== null) out.tagged++;
        var k = it.subject + '/' + it.skill + '/' + it.band;
        out.byCell[k] = (out.byCell[k] || 0) + 1;
      });
      return out;
    },
    passage: function (id) { return id ? MAP.bank.passages[id] || null : null; },
    link: function (mapSkillN) { return (MAP.bank.links || {})[String(mapSkillN)] || null; }
  };

  /* ---------------- profile store ----------------
     One store for MAP and Skill Practice (SP reads MAP.store and writes profile.micro). */
  MAP.profile = MAP.store = {
    KEY: 'oqab-map-profile-v1',
    key: function () {
      try { if (hasWindow && window.OQAccount && OQAccount.scopeKey) return OQAccount.scopeKey(MAP.profile.KEY); } catch (e) {}
      return MAP.profile.KEY;
    },
    blank: function () {
      return {
        version: 2, createdAt: null, updatedAt: null, name: '', grade: null,
        section: null, schedule: '3x', goal: null,
        skills: {}, micro: {}, history: [], sessions: [], reports: [], review: [],
        notebook: [], plan: null, diag: null, mission: null, settings: {}, remote: null
      };
    },
    load: function () {
      var p;
      try {
        var raw = hasWindow ? localStorage.getItem(MAP.profile.key()) : null;
        p = raw ? JSON.parse(raw) : null;
      } catch (e) { p = null; }
      if (!p || typeof p !== 'object') p = MAP.profile.blank();
      var b = MAP.profile.blank();
      for (var k in b) if (!(k in p)) p[k] = b[k];
      return p;
    },
    save: function (p) {
      p.updatedAt = MAP.now();
      if (!p.createdAt) p.createdAt = p.updatedAt;
      try { if (hasWindow) localStorage.setItem(MAP.profile.key(), JSON.stringify(p)); } catch (e) {}
      if (MAP.profile.onSave) { try { MAP.profile.onSave(p); } catch (e) {} }
      return p;
    },
    reset: function () {
      try { if (hasWindow) localStorage.removeItem(MAP.profile.key()); } catch (e) {}
      return MAP.profile.blank();
    },
    /* merge on login: never lowers mastery, plan progress or a finished diagnostic */
    merge: function (local, remote) {
      if (!remote) return local;
      var out = JSON.parse(JSON.stringify(local));
      if (!out.diag && remote.diag) out.diag = remote.diag;
      else if (out.diag && remote.diag && new Date(remote.diag.at) > new Date(out.diag.at)) out.diag = remote.diag;
      Object.keys(remote.skills || {}).forEach(function (id) {
        var r = remote.skills[id], l = out.skills[id];
        if (!l) { out.skills[id] = r; return; }
        if ((r.mastery || 0) > (l.mastery || 0)) l.mastery = r.mastery;
        l.attempts = Math.max(l.attempts || 0, r.attempts || 0);
        l.correct = Math.max(l.correct || 0, r.correct || 0);
        l.evidence = Math.max(l.evidence || 0, r.evidence || 0);
        l.streak = Math.max(l.streak || 0, r.streak || 0);
      });
      Object.keys(remote.micro || {}).forEach(function (id) {
        var r = remote.micro[id], l = out.micro[id];
        if (!l) { out.micro[id] = r; return; }
        if ((r.meter || 0) > (l.meter || 0)) l.meter = r.meter;
      });
      if (remote.plan && out.plan) {
        var rp = remote.plan, lp = out.plan;
        rp.steps.forEach(function (rs) {
          var ls = lp.steps.filter(function (s) { return s.n === rs.n; })[0];
          if (ls && rs.status === 'done' && ls.status !== 'done') { ls.status = 'done'; ls.doneAt = rs.doneAt; }
        });
        lp.generatedAt = lp.generatedAt || rp.generatedAt;
      } else if (remote.plan && !out.plan) out.plan = remote.plan;
      var seen = {};
      (out.history || []).forEach(function (h) { seen[h.id + '@' + h.ts] = 1; });
      (remote.history || []).forEach(function (h) { if (!seen[h.id + '@' + h.ts]) { out.history.push(h); seen[h.id + '@' + h.ts] = 1; } });
      out.history.sort(function (a, b) { return new Date(a.ts) - new Date(b.ts); });
      if ((remote.goal && !out.goal)) out.goal = remote.goal;
      if (!out.section && remote.section) out.section = remote.section;
      return out;
    }
  };
  /* old engine names kept so pages and Skill Practice keep working */
  MAP.store.load = MAP.profile.load;
  MAP.store.save = MAP.profile.save;
  MAP.store.blank = MAP.profile.blank;
  MAP.store.reset = MAP.profile.reset;

  MAP.skillState = function (profile, skillId) {
    skillId = MAP.normSkill(skillId);
    var s = profile.skills[skillId];
    if (!s) {
      s = profile.skills[skillId] = {
        E: null, n: 0, attempts: 0, correct: 0, streak: 0, bestStreak: 0,
        mastery: 0, evidence: 0, lastSeenAt: null, missedSubskills: {}, lastLevel: null,
        masteredAt: null, proficientAt: null, reviewStage: 0, dueAt: null, misses: 0
      };
    }
    return s;
  };

  /* ---------------- exposure ---------------- */
  MAP.exposure = {
    seenWithin: function (profile, itemId, days) {
      var cut = Date.now() - (days || 30) * MAP.dayMs;
      for (var i = profile.history.length - 1; i >= 0; i--) {
        var h = profile.history[i];
        if (h.id === itemId) return new Date(h.ts).getTime() >= cut;
      }
      return false;
    },
    seenEver: function (profile, itemId) {
      for (var i = 0; i < profile.history.length; i++) if (profile.history[i].id === itemId) return true;
      return false;
    }
  };

  /* ---------------- scoring ---------------- */
  MAP.score = {
    stepFor: function (n) {
      if (n <= 6) return 20;
      if (n <= 14) return 15;
      if (n <= 20) return 10;
      return 5;
    },
    /* deterministic confidence-width heuristic; never presented as a measured standard error */
    widthFor: function (n) { return Math.max(10, 60 - 2.5 * n); },
    weights: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6],
    /* weighted mean of (difficulty +20 correct / -20 wrong) over the last 12 answers.
       A rapid-guess flagged correct counts difficulty+10 and half weight. */
    weighted: function (answers) {
      var last = (answers || []).slice(-12);
      if (!last.length) return null;
      var num = 0, den = 0;
      last.forEach(function (a, i) {
        var w = MAP.score.weights[i] !== undefined ? MAP.score.weights[i] : 6;
        var v = a.difficulty + (a.correct ? (a.rapid ? 10 : 20) : -20);
        if (a.rapid && a.correct) w = w * 0.5;
        num += v * w; den += w;
      });
      return den ? num / den : null;
    },
    finalLevel: function (answers) {
      var v = MAP.score.weighted(answers);
      return v === null ? null : MAP.clamp(v);
    }
  };

  /* ---------------- selection ---------------- */
  MAP.select = {
    pick: function (pool, opts) {
      opts = opts || {};
      var rnd = opts.rnd || Math.random;
      var E = opts.E || 140;
      function filt(o) {
        return (pool || []).filter(function (it) {
          if (it.difficulty === null || it.difficulty === undefined) return false;
          if (opts.used && opts.used[it.id]) return false;
          if (opts.exclude && opts.exclude[it.id]) return false;
          if (o.skills && o.skills.length && o.skills.indexOf(it.skill) < 0) return false;
          if (o.lastSkill && it.skill === o.lastSkill && o.allowSameSkill !== true) return false;
          if (o.noBackToBackPassage && it.passage_id && it.passage_id === o.lastPassage) return false;
          if (o.passageCap && it.passage_id && (o.passageUse && o.passageUse[it.passage_id] || 0) >= o.passageCap) return false;
          if (o.onlyPassage && !it.passage_id) return false;
          if (o.maxDistance !== null && o.maxDistance !== undefined && Math.abs(it.difficulty - E) > o.maxDistance) return false;
          return true;
        });
      }
      var cands = filt(opts);
      if (!cands.length && opts.onlyPassage) return MAP.select.pick(pool, Object.assign({}, opts, { onlyPassage: false }));
      if (!cands.length && opts.lastSkill) return MAP.select.pick(pool, Object.assign({}, opts, { lastSkill: null }));
      if (!cands.length && opts.maxDistance) return MAP.select.pick(pool, Object.assign({}, opts, { maxDistance: null }));
      if (!cands.length) return null;
      cands.sort(function (a, b) { return Math.abs(a.difficulty - E) - Math.abs(b.difficulty - E); });
      var top = cands.slice(0, Math.min(5, cands.length));
      return top[Math.floor(rnd() * top.length)];
    }
  };

  /* ---------------- diagnostic ---------------- */
  MAP.diag = {
    create: function (opts) {
      opts = opts || {};
      var profile = opts.profile || MAP.profile.blank();
      var startE;
      if (opts.returning !== false && profile.diag && profile.diag.overall) startE = profile.diag.overall - 10;
      else if (opts.section && MAP.section(opts.section)) startE = MAP.section(opts.section).start;
      else if (opts.grade && MAP.GRADE_START[opts.grade]) startE = MAP.GRADE_START[opts.grade];
      else startE = MAP.DEFAULT_START;
      var st = {
        v: 2, id: 'diag-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        startedAt: MAP.now(), updatedAt: MAP.now(), status: 'active',
        grade: opts.grade || null, sectionPicked: opts.section || null, startE: startE,
        bySubject: { reading: { E: startE, n: 0 }, language: { E: startE, n: 0 } },
        bySkill: {}, answers: [], used: {}, seen: {}, lastSkill: {}, lastPassage: {}, passageUse: {},
        rapidFlags: 0, breakPending: false, breaksSeen: [],
        seed: opts.seed || Math.floor(Math.random() * 1e9)
      };
      (profile.history || []).forEach(function (h) {
        if (Date.now() - new Date(h.ts).getTime() < 30 * MAP.dayMs) st.seen[h.id] = 1;
      });
      return st;
    },
    stageOf: function (state) {
      var n = state.answers.length;
      return n < 12 ? 1 : (n < 36 ? 2 : 3);
    },
    next: function (state) {
      if (!state || state.status !== 'active') return null;
      var i = state.answers.length;
      if (i >= MAP.LENGTH.diagnostic) return null;
      var rnd = MAP.seedRandom((state.seed || 1) + i * 7919);
      var subject = (i % 2 === 0) ? 'reading' : 'language';
      var stage = MAP.diag.stageOf(state);
      var E = state.bySubject[subject].E;
      var counts = {};
      state.answers.forEach(function (a) { counts[a.skill] = (counts[a.skill] || 0) + 1; });
      var skills = MAP.skillsOf(subject).filter(function (s) { return (counts[s.id] || 0) < MAP.PER_SKILL_DIAG; });
      if (!skills.length) skills = MAP.skillsOf(subject);
      if (stage === 3) {
        skills = skills.slice().sort(function (a, b) { return (counts[a.id] || 0) - (counts[b.id] || 0) || a.n - b.n; });
      }
      var ids = skills.map(function (s) { return s.id; });
      var pool = MAP.bank.tagged(subject).filter(function (it) {
        if (state.used[it.id] || state.seen[it.id]) return false;
        if (ids.indexOf(it.skill) < 0) return false;
        if (it.passage_id && (state.passageUse[it.passage_id] || 0) >= 4) return false;
        return true;
      });
      var opts = {
        E: E, rnd: rnd, skills: ids,
        lastSkill: state.lastSkill[subject] || null,
        lastPassage: state.lastPassage[subject] || null,
        noBackToBackPassage: stage === 1, passageCap: 4, passageUse: state.passageUse
      };
      if (stage === 2 && subject === 'reading') opts.onlyPassage = true;
      if (stage === 3) opts.maxDistance = 15;
      var it = MAP.select.pick(pool, opts);
      if (!it) it = MAP.select.pick(pool, { E: E, rnd: rnd, skills: ids });
      if (!it) {
        var any = MAP.bank.tagged(subject).filter(function (x) { return !state.used[x.id] && !state.seen[x.id]; });
        it = MAP.select.pick(any, { E: E, rnd: rnd });
      }
      return it || null;
    },
    answer: function (state, item, choice, ms) {
      if (!state || state.status !== 'active' || !item) return null;
      var correct = choice === item.correct_index;
      var rapid = (ms !== null && ms !== undefined) && ms < (item.passage_id ? 3000 : 2000);
      var rec = {
        itemId: item.id, subject: item.subject, skill: item.skill, band: item.band,
        difficulty: item.difficulty, correct: correct, rapid: !!rapid, ms: (ms === undefined ? null : ms),
        at: MAP.now(), stage: MAP.diag.stageOf(state)
      };
      state.answers.push(rec);
      state.used[item.id] = 1;
      if (item.passage_id) state.passageUse[item.passage_id] = (state.passageUse[item.passage_id] || 0) + 1;
      state.lastSkill[item.subject] = item.skill;
      if (item.passage_id) state.lastPassage[item.subject] = item.passage_id;
      var s = state.bySubject[item.subject];
      s.n += 1;
      var step = MAP.score.stepFor(s.n);
      var delta = step * (correct ? 1 : -1);
      if (rapid && correct) delta = delta * 0.5;
      s.E = Math.max(100, Math.min(300, s.E + delta));
      var sk = state.bySkill[item.skill];
      if (!sk) sk = state.bySkill[item.skill] = { E: s.E, n: 0, correct: 0 };
      sk.n += 1; if (correct) sk.correct += 1;
      var sstep = MAP.score.stepFor(sk.n);
      var sdelta = sstep * (correct ? 1 : -1);
      if (rapid && correct) sdelta = sdelta * 0.5;
      sk.E = Math.max(100, Math.min(300, sk.E + sdelta));
      if (rapid) state.rapidFlags += 1;
      state.updatedAt = MAP.now();
      var n = state.answers.length;
      if (n === 12 || n === 36) { state.breakPending = true; state.breaksSeen.push(n); }
      if (n >= MAP.LENGTH.diagnostic) state.status = 'complete';
      return rec;
    },
    complete: function (state) {
      return !!(state && state.answers && state.answers.length >= MAP.LENGTH.diagnostic);
    },
    report: function (state) {
      if (!MAP.diag.complete(state)) return null;
      var r = state.answers.filter(function (a) { return a.subject === 'reading'; });
      var l = state.answers.filter(function (a) { return a.subject === 'language'; });
      var rl = MAP.score.finalLevel(r), ll = MAP.score.finalLevel(l);
      if (rl === null || ll === null) return null;
      var overall = MAP.clamp(Math.round((rl + ll) / 2));
      var counts = {}, corrects = {};
      state.answers.forEach(function (a) {
        counts[a.skill] = (counts[a.skill] || 0) + 1;
        if (a.correct) corrects[a.skill] = (corrects[a.skill] || 0) + 1;
      });
      var skills = {};
      MAP.SKILLS.forEach(function (sk) {
        var subjE = sk.subject === 'reading' ? rl : ll;
        var b = state.bySkill[sk.id] || { E: subjE, n: 0, correct: 0 };
        var n = counts[sk.id] || 0;
        var label = 'unknown';
        if (n >= 4) label = b.E >= subjE + 15 ? 'strong' : (b.E <= subjE - 15 ? 'needs' : 'developing');
        skills[sk.id] = { E: MAP.clamp(b.E), n: n, correct: corrects[sk.id] || 0, label: label };
      });
      var gaps = Object.keys(skills).filter(function (k) { return skills[k].label === 'needs'; })
        .map(function (k) {
          var sk = MAP.skill(k);
          var subjE = sk.subject === 'reading' ? rl : ll;
          return { skill: k, subject: sk.subject, gap: Math.round(subjE - skills[k].E), E: skills[k].E, n: skills[k].n };
        })
        .sort(function (a, b) { return b.gap - a.gap; });
      var durationMs = new Date(state.updatedAt).getTime() - new Date(state.startedAt).getTime();
      return {
        id: state.id, at: MAP.now(), startedAt: state.startedAt, durationMs: durationMs,
        items: state.answers.length, grade: state.grade, sectionPicked: state.sectionPicked,
        startE: state.startE,
        reading: { level: rl, W: MAP.score.widthFor(r.length), n: r.length, correct: r.filter(function (a) { return a.correct; }).length },
        language: { level: ll, W: MAP.score.widthFor(l.length), n: l.length, correct: l.filter(function (a) { return a.correct; }).length },
        overall: overall, band: MAP.level.bandOf(overall).id, sublevel: MAP.level.subOf(overall).key,
        line: MAP.level.line(overall), section: MAP.sectionForBand(MAP.level.bandOf(overall).id).id,
        canDo: MAP.level.canDo(overall), nextNeeds: MAP.level.nextNeeds(overall),
        skills: skills, gaps: gaps, answers: state.answers.slice(),
        rapidFlags: state.rapidFlags, seed: state.seed
      };
    }
  };

  /* ---------------- mastery ---------------- */
  MAP.mastery = {
    label: function (s) {
      var m = s.mastery || 0, ev = s.evidence || 0;
      if (m >= 100 && ev >= 25) return { key: 'mastered', text: 'Mastered' };
      if (m >= 80 && ev >= 15) return { key: 'proficient', text: 'Proficient' };
      if (m >= 60) return { key: 'familiar', text: 'Familiar' };
      if (m >= 40) return { key: 'developing', text: 'Developing' };
      if (m > 0) return { key: 'learning', text: 'Learning' };
      return { key: 'none', text: 'Not started' };
    },
    update: function (profile, item, correct, opts) {
      opts = opts || {};
      var s = MAP.skillState(profile, item.skill);
      if (s.E === null || s.E === undefined) s.E = opts.subjectE || item.difficulty || 140;
      var bandFloor = MAP.band(MAP.level.bandOf(s.E).id).min;
      var delta = correct ? (item.difficulty >= bandFloor ? 8 : 4) : -4;
      s.mastery = Math.max(0, Math.min(100, (s.mastery || 0) + delta));
      s.attempts += 1;
      s.evidence = (s.evidence || 0) + 1;
      if (correct) {
        s.correct += 1;
        s.streak = (s.streak || 0) + 1;
        s.bestStreak = Math.max(s.bestStreak || 0, s.streak);
      } else {
        s.streak = 0;
        s.misses = (s.misses || 0) + 1;
        if (item.subskill) s.missedSubskills[item.subskill] = (s.missedSubskills[item.subskill] || 0) + 1;
      }
      s.lastSeenAt = MAP.now();
      if (s.mastery >= 80 && !s.proficientAt) s.proficientAt = MAP.now();
      if (s.mastery >= 100) {
        var ok = (s.streak || 0) >= 5 &&
          (item.band === 'C' || item.band === 'D') &&
          s.proficientAt && (Date.now() - new Date(s.proficientAt).getTime() >= MAP.dayMs);
        if (!ok) s.mastery = 99;
        else s.masteredAt = s.masteredAt || MAP.now();
      }
      /* mastery estimate follows the same adaptive rule as the diagnostic */
      var step = MAP.score.stepFor(Math.min(24, (s.n || 0) + 1));
      s.n = (s.n || 0) + 1;
      s.E = Math.max(100, Math.min(300, s.E + (correct ? step : -step)));
      return { delta: delta, mastery: s.mastery, label: MAP.mastery.label(s) };
    }
  };

  /* ---------------- spaced review and the mistake notebook ---------------- */
  MAP.review = {
    intervals: [1, 3, 7, 14, 30],
    schedule: function (profile, skillId, stage) {
      var s = MAP.skillState(profile, skillId);
      var st = Math.max(0, Math.min(MAP.review.intervals.length - 1, stage || 0));
      s.reviewStage = st;
      s.dueAt = new Date(Date.now() + MAP.review.intervals[st] * MAP.dayMs).toISOString();
      var exists = profile.review.filter(function (r) { return r.skill === skillId && !r.done; })[0];
      if (exists) { exists.dueAt = s.dueAt; exists.stage = st; }
      else profile.review.push({ skill: skillId, dueAt: s.dueAt, stage: st, done: false });
      return s.dueAt;
    },
    due: function (profile) {
      var now = Date.now();
      return (profile.review || []).filter(function (r) { return !r.done && new Date(r.dueAt).getTime() <= now; });
    },
    /* Compatibility: the Skill Practice progress page counts due reviews with
       dueCount(), which v2 renamed to due(). Keep the name so that page works. */
    dueCount: function (profile) {
      return (MAP.review.due(profile) || []).length;
    },
    /* mistake notebook: 1 / 3 / 7 days, retried with a NEW item on the same point */
    note: function (profile, item) {
      var entry = (profile.notebook || []).filter(function (n) { return n.itemId === item.id && !n.done; })[0];
      var dueAt = new Date(Date.now() + MAP.dayMs).toISOString();
      if (entry) { entry.tries = (entry.tries || 1) + 1; entry.dueAt = new Date(Date.now() + [1, 3, 7][Math.min(2, entry.tries - 1)] * MAP.dayMs).toISOString(); return entry; }
      entry = { itemId: item.id, skill: item.skill, subskill: item.subskill || null, band: item.band, tries: 1, dueAt: dueAt, done: false, at: MAP.now() };
      profile.notebook.push(entry);
      if (profile.notebook.length > 200) profile.notebook = profile.notebook.slice(-200);
      return entry;
    },
    notebookDue: function (profile) {
      var now = Date.now();
      return (profile.notebook || []).filter(function (n) { return !n.done && new Date(n.dueAt).getTime() <= now; });
    }
  };

  /* ---------------- error patterns ----------------
     Grouping uses the authored subskill of each missed item; when an item carries
     distractor-level error_patterns tags (Muse's tag file), those win. */
  MAP.errors = {
    record: function (profile, item, correct) {
      if (correct) return;
      var key = (item.error_patterns && item.error_patterns[item.correct_index]) || item.subskill || item.skill;
      var m = profile.settings.errorPatterns || (profile.settings.errorPatterns = {});
      m[key] = m[key] || { key: key, skill: item.skill, count: 0, last: null, example: null };
      m[key].count += 1;
      m[key].last = MAP.now();
      m[key].example = item.stem;
    },
    top: function (profile, n) {
      var m = profile.settings.errorPatterns || {};
      return Object.keys(m).map(function (k) { return m[k]; })
        .sort(function (a, b) { return b.count - a.count; }).slice(0, n || 2);
    }
  };

  /* ---------------- study plan ---------------- */
  MAP.plan = {
    CYCLE: 12,
    FIXED: { 4: 'mixed', 8: 'review', 12: 'mixed' },
    PREREQ: {
      'vocab-context': ['word-parts'],
      'info-inference': ['info-central-idea'],
      'literary-craft': ['literary-theme'],
      'sentences': ['grammar'],
      'writing-revision': ['sentences'],
      'writing-organization': ['writing-revision']
    },
    MECHANICS: { 'mechanics-punctuation': 1, 'mechanics-spelling': 1 },
    scheduleDays: function (mode, n) {
      if (mode === '5x') return [0, 1, 2, 3, 4, 7, 8, 9, 10, 11, 14, 15];
      if (mode === 'own') return null;
      return [0, 2, 4, 7, 9, 11, 14, 16, 18, 21, 23, 25];
    },
    skillStep: function (profile, skillId, band, kind) {
      var sk = MAP.skill(skillId);
      var links = MAP.bank.link(sk.n) || { skillPractice: [], comingSoon: [], grammar: [], vocabulary: null };
      var step = { skill: skillId, subject: sk.subject, band: band };
      if (kind === 'probe') {
        step.type = 'probe';
        step.title = 'Probe session: ' + sk.name;
        step.detail = '8 questions to find out where you are in this skill.';
        step.link = MAP.ROOT + 'train/?skill=' + skillId + '&mode=probe';
        step.gate = { kind: 'items', need: 8 };
        return step;
      }
      if (sk.subject === 'language' && links.grammar && links.grammar.length && MAP.bandIndex(band) >= 1) {
        var g = links.grammar[0];
        step.type = 'grammar';
        step.title = 'Grammar: ' + g.name;
        step.detail = 'Lesson ' + g.n + ' (Unit ' + g.unit_n + '), then its 20-question practice.';
        step.link = '/preview/grammar-grade-7/lesson/?lesson=' + g.id;
        step.gate = { kind: 'confirm', need: 1 };
        return step;
      }
      if ((skillId === 'vocab-context' || skillId === 'word-parts') && links.vocabulary && (band === 'B' || band === 'C')) {
        step.type = 'vocabulary';
        step.unit = ((profile.settings.vocabUnit || 0) % 15) + 1;
        step.title = 'Vocabulary Unit ' + step.unit + ' (20 words)';
        step.detail = 'Study the set, then the quiz. Open Vocabulary and pick Unit ' + step.unit + '.';
        step.link = links.vocabulary.url;
        step.gate = { kind: 'confirm', need: 1 };
        return step;
      }
      if (links.skillPractice && links.skillPractice.length) {
        var sp = links.skillPractice[0];
        step.type = 'learn';
        step.title = 'Skill Practice: ' + sp.name;
        step.detail = 'Lesson, then practice to 70% and mastery 60.';
        step.link = '/preview/skill-practice/skill/?skill=' + sp.id;
        step.gate = { kind: 'skill', need: 70, mastery: 60 };
        return step;
      }
      step.type = 'learn';
      step.title = 'MAP practice: ' + sk.name;
      step.detail = 'This micro-skill is coming soon in Skill Practice, so this step runs inside MAP training.';
      step.link = MAP.ROOT + 'train/?skill=' + skillId;
      step.gate = { kind: 'items', need: 10 };
      return step;
    },
    build: function (profile, opts) {
      opts = opts || {};
      var rep = profile.diag;
      if (!rep || !rep.overall) return null;
      var schedule = opts.schedule || profile.schedule || '3x';
      var readingE = rep.reading.level, languageE = rep.language.level;
      var gapSubjects = Math.abs(readingE - languageE);
      var candidates = [];
      MAP.SKILLS.forEach(function (sk) {
        var st = rep.skills[sk.id] || { label: 'unknown', E: sk.subject === 'reading' ? readingE : languageE, n: 0 };
        var subjE = sk.subject === 'reading' ? readingE : languageE;
        var gap = Math.round(subjE - st.E);
        if (st.label === 'unknown') candidates.push({ skill: sk.id, subject: sk.subject, tier: 0, gap: 99, unknown: true });
        else if (st.label === 'needs') candidates.push({ skill: sk.id, subject: sk.subject, tier: 1, gap: gap });
        else if (st.label === 'developing') candidates.push({ skill: sk.id, subject: sk.subject, tier: 2, gap: gap });
      });
      if (!candidates.length) candidates.push({ skill: 'vocab-context', subject: 'reading', tier: 2, gap: 0 });
      candidates.sort(function (a, b) { return a.tier - b.tier || b.gap - a.gap; });
      /* lower subject first when the gap is 20 or more, otherwise interleave */
      if (gapSubjects >= 20) {
        var lower = readingE <= languageE ? 'reading' : 'language';
        candidates.sort(function (a, b) {
          if (a.tier !== b.tier) return a.tier - b.tier;
          var al = a.subject === lower ? 0 : 1, bl = b.subject === lower ? 0 : 1;
          return al - bl || b.gap - a.gap;
        });
      } else {
        var alt = [], r = candidates.filter(function (c) { return c.subject === 'reading'; }), l = candidates.filter(function (c) { return c.subject === 'language'; });
        while (r.length || l.length) { if (r.length) alt.push(r.shift()); if (l.length) alt.push(l.shift()); }
        candidates = alt;
      }
      /* prerequisites first */
      var ordered = [], placed = {}, remaining = candidates.slice();
      var guard = 0;
      while (remaining.length && guard++ < 60) {
        var pick = -1;
        for (var i = 0; i < remaining.length; i++) {
          var pre = MAP.plan.PREREQ[remaining[i].skill] || [];
          var ok = pre.every(function (p) { return placed[p] || !candidates.some(function (c) { return c.skill === p; }); });
          if (ok) { pick = i; break; }
        }
        if (pick < 0) pick = 0;
        var c = remaining.splice(pick, 1)[0];
        ordered.push(c); placed[c.skill] = 1;
      }
      /* mechanics never 3 in a row: spread them one in three */
      var mech = ordered.filter(function (c) { return MAP.plan.MECHANICS[c.skill]; });
      if (mech.length) {
        var rest = ordered.filter(function (c) { return !MAP.plan.MECHANICS[c.skill]; });
        var mixed = [], mi = 0;
        rest.forEach(function (c, idx) {
          mixed.push(c);
          if ((idx + 1) % 2 === 0 && mi < mech.length) mixed.push(mech[mi++]);
        });
        while (mi < mech.length) mixed.push(mech[mi++]);
        ordered = mixed;
      }
      var band = rep.band;
      var steps = [], si = 0;
      for (var n = 1; n <= MAP.plan.CYCLE; n++) {
        var fixed = MAP.plan.FIXED[n];
        if (fixed === 'mixed') {
          steps.push({ n: n, type: 'mixed', title: 'MAP mixed training', detail: '12 mixed questions across both subjects.', link: MAP.ROOT + 'train/?mode=mixed&step=' + n, gate: { kind: 'session', need: 1 }, status: 'open' });
        } else if (fixed === 'review') {
          steps.push({ n: n, type: 'review', title: 'Review session', detail: '6 questions on skills you have already met.', link: MAP.ROOT + 'train/?mode=review&step=' + n, gate: { kind: 'items', need: 6 }, status: 'open' });
        } else {
          var c2 = ordered[si % ordered.length]; si++;
          var step = MAP.plan.skillStep(profile, c2.skill, band, c2.unknown ? 'probe' : null);
          step.n = n; step.status = 'open'; step.gap = c2.gap; step.unknown = !!c2.unknown;
          steps.push(step);
        }
      }
      var days = MAP.plan.scheduleDays(schedule, MAP.plan.CYCLE);
      var start = opts.startDate ? new Date(opts.startDate) : new Date();
      steps.forEach(function (s, i) {
        if (days) { var d = new Date(start.getTime() + days[i] * MAP.dayMs); s.date = d.toISOString().slice(0, 10); }
        else s.date = null;
      });
      steps[0].status = 'current';
      return {
        cycle: 1, generatedAt: MAP.now(), schedule: schedule, startDate: start.toISOString().slice(0, 10),
        steps: steps, mock: { type: 'mock', title: 'Mock checkpoint', detail: '40 questions. The plan is rebuilt after this.', link: MAP.ROOT + 'mock/', afterStep: 12 }
      };
    },
    current: function (profile) {
      if (!profile.plan) return null;
      return profile.plan.steps.filter(function (s) { return s.status === 'current'; })[0] || null;
    },
    gateMet: function (profile, step) {
      if (!step || !step.gate) return false;
      var g = step.gate;
      if (g.kind === 'skill') {
        var sp = null;
        var links = MAP.bank.link(MAP.skill(step.skill).n) || {};
        if (links.skillPractice && links.skillPractice.length) sp = profile.micro[links.skillPractice[0].id];
        return !!(sp && (sp.meter || 0) >= g.mastery && (sp.attempts || 0) >= 10);
      }
      if (g.kind === 'session' || g.kind === 'items') {
        var done = (profile.settings.stepItems || {})[step.n] || 0;
        return done >= g.need;
      }
      if (g.kind === 'confirm') return !!(profile.settings.stepConfirmed || {})[step.n];
      return false;
    },
    complete: function (profile, stepN) {
      if (!profile.plan) return null;
      var step = profile.plan.steps.filter(function (s) { return s.n === stepN; })[0];
      if (!step) return null;
      step.status = 'done'; step.doneAt = MAP.now();
      var next = profile.plan.steps.filter(function (s) { return s.status !== 'done'; })[0];
      profile.plan.steps.forEach(function (s) { if (s.status === 'current' && s.n !== stepN) s.status = 'open'; });
      if (next) next.status = 'current';
      return next;
    },
    /* three failed attempts on one step: split it and reorder */
    fail: function (profile, stepN) {
      if (!profile.plan) return null;
      var step = profile.plan.steps.filter(function (s) { return s.n === stepN; })[0];
      if (!step) return null;
      step.fails = (step.fails || 0) + 1;
      if (step.fails < 3) return step;
      step.split = true;
      step.title = 'Easier step: ' + step.title;
      step.detail = 'Replay the micro-lesson, then an easier band session. Ask Mr. Ahmed on WhatsApp if it still feels hard.';
      var strong = MAP.SKILLS.filter(function (sk) {
        var st = profile.skills[sk.id];
        return st && st.mastery >= 60 && sk.id !== step.skill;
      })[0];
      if (strong) {
        var conf = { n: -1, type: 'mixed', title: 'Confidence step: ' + strong.name, detail: 'A quick win before you return to the hard step.', link: MAP.ROOT + 'train/?skill=' + strong.id, gate: { kind: 'items', need: 8 }, status: 'open', temp: true };
        var i = profile.plan.steps.indexOf(step);
        profile.plan.steps.splice(i, 0, conf);
      }
      return step;
    }
  };

  /* ---------------- sessions: training, mock, mission ---------------- */
  MAP.train = {
    build: function (profile, opts) {
      opts = opts || {};
      var mode = opts.mode || 'mixed';
      var subject = opts.subject || null;
      var skill = opts.skill ? MAP.normSkill(opts.skill) : null;
      /* an address we do not recognise must give a mixed session, not a crash */
      if (skill && !MAP.skill(skill)) skill = null;
      var count = opts.count || (skill ? MAP.LENGTH.trainSkill : MAP.LENGTH.train);
      if (mode === 'probe') count = MAP.LENGTH.probe;
      if (mode === 'review') count = MAP.LENGTH.review;
      var rep = profile.diag || {};
      var E = opts.E || (skill ? (MAP.skillState(profile, skill).E || (MAP.skill(skill).subject === 'reading' ? rep.reading && rep.reading.level : rep.language && rep.language.level) || 140)
        : (subject === 'reading' ? (rep.reading && rep.reading.level) : subject === 'language' ? (rep.language && rep.language.level) : null) || rep.overall || 140);
      var pool = MAP.bank.tagged(skill ? MAP.skill(skill).subject : subject);
      var used = {}, out = [];
      var roles = [];
      if (mode === 'mission') {
        roles = ['review', 'review', 'weak', 'weak', 'weak', 'weak', 'weak', 'weak', 'stretch', 'stretch'];
      } else if (mode === 'review') {
        for (var i = 0; i < count; i++) roles.push('review');
      } else {
        for (var j = 0; j < count; j++) roles.push(j === count - 1 ? 'stretch' : 'practice');
      }
      var weakSkills = MAP.train.weakest(profile, subject || (skill ? MAP.skill(skill).subject : null), 3);
      roles.forEach(function (role, idx) {
        var skillsAllowed;
        if (skill) skillsAllowed = [skill];
        else if (role === 'review') {
          var due = MAP.review.due(profile);
          skillsAllowed = due.length ? [due[idx % due.length].skill] : weakSkills;
        } else if (role === 'weak') skillsAllowed = weakSkills;
        else if (role === 'stretch') skillsAllowed = weakSkills.slice(0, 2);
        else skillsAllowed = subject ? MAP.skillsOf(subject).map(function (s) { return s.id; }) : MAP.SKILLS.map(function (s) { return s.id; });
        var skillId = skillsAllowed[idx % Math.max(1, skillsAllowed.length)];
        var skE = MAP.skillState(profile, skillId).E || E;
        var targetE = role === 'stretch' ? skE + 20 : skE;
        var it = MAP.select.pick(pool, { E: targetE, used: used, skills: [skillId], rnd: Math.random, maxDistance: 60 });
        if (!it) it = MAP.select.pick(pool, { E: targetE, used: used, rnd: Math.random });
        if (it) { used[it.id] = 1; out.push({ item: it, role: role }); }
      });
      return { mode: mode, skill: skill, subject: subject, items: out, startedAt: MAP.now(), E: E };
    },
    weakest: function (profile, subject, n) {
      var list = MAP.skillsOf(subject);
      list.sort(function (a, b) {
        var sa = profile.skills[a.id] || {}, sb = profile.skills[b.id] || {};
        var va = sa.E || 0, vb = sb.E || 0;
        return va - vb || a.n - b.n;
      });
      return list.slice(0, n || 3).map(function (s) { return s.id; });
    },
    record: function (profile, item, correct, opts) {
      opts = opts || {};
      var res = MAP.mastery.update(profile, item, correct, opts);
      MAP.errors.record(profile, item, correct);
      profile.history.push({ id: item.id, skill: item.skill, band: item.band, difficulty: item.difficulty, correct: !!correct, ts: MAP.now(), session: opts.sessionId || null, mode: opts.mode || 'train' });
      if (profile.history.length > 3000) profile.history = profile.history.slice(-3000);
      if (!correct) MAP.review.note(profile, item);
      else {
        var nb = profile.notebook.filter(function (n2) { return n2.itemId === item.id && !n2.done; })[0];
        if (nb) nb.done = true;
      }
      if (opts.confidence === 'unsure' && correct) {
        var st = MAP.skillState(profile, item.skill);
        MAP.review.schedule(profile, item.skill, Math.max(0, (st.reviewStage || 0)));
      }
      if (opts.confidence === 'sure' && !correct) {
        var st2 = MAP.skillState(profile, item.skill);
        st2.misconceptions = (st2.misconceptions || 0) + 1;
      }
      var s = MAP.skillState(profile, item.skill);
      if (s.mastery >= 80) MAP.review.schedule(profile, item.skill, Math.min(4, (s.reviewStage || 0) + 1));
      if (opts.stepN) {
        profile.settings.stepItems = profile.settings.stepItems || {};
        profile.settings.stepItems[opts.stepN] = (profile.settings.stepItems[opts.stepN] || 0) + 1;
      }
      return res;
    }
  };

  MAP.mock = {
    build: function (profile) {
      var rep = profile.diag || {};
      var E = rep.overall || 140;
      var out = [], used = {};
      for (var i = 0; i < MAP.LENGTH.mock; i++) {
        var subject = i % 2 === 0 ? 'reading' : 'language';
        var it = MAP.select.pick(MAP.bank.tagged(subject), { E: E, used: used, rnd: Math.random, maxDistance: 80 });
        if (it) { used[it.id] = 1; out.push({ item: it }); }
      }
      return { mode: 'mock', items: out, startedAt: MAP.now(), E: E };
    },
    report: function (answers, profile) {
      var r = answers.filter(function (a) { return a.subject === 'reading'; });
      var l = answers.filter(function (a) { return a.subject === 'language'; });
      var rl = MAP.score.finalLevel(r), ll = MAP.score.finalLevel(l);
      var prev = profile.diag;
      var res = {
        at: MAP.now(), items: answers.length,
        reading: rl === null ? null : { level: rl, W: MAP.score.widthFor(r.length), correct: r.filter(function (a) { return a.correct; }).length, n: r.length },
        language: ll === null ? null : { level: ll, W: MAP.score.widthFor(l.length), correct: l.filter(function (a) { return a.correct; }).length, n: l.length }
      };
      if (rl !== null && ll !== null) {
        res.overall = MAP.clamp(Math.round((rl + ll) / 2));
        res.growth = prev && prev.overall ? res.overall - prev.overall : null;
      }
      return res;
    }
  };

  MAP.mission = {
    build: function (profile) { return MAP.train.build(profile, { mode: 'mission' }); },
    doneToday: function (profile) {
      var m = profile.mission;
      if (!m) return false;
      return new Date(m.at).toDateString() === new Date().toDateString();
    }
  };

  /* ---------------- report assembly ---------------- */
  MAP.report = {
    skillLabel: function (label) {
      return { strong: 'Strong', developing: 'Developing', needs: 'Needs work', unknown: 'Not enough evidence yet' }[label] || 'Not enough evidence yet';
    },
    build: function (profile) {
      var rep = profile.diag;
      if (!rep) return null;
      var rows = MAP.SKILLS.map(function (sk) {
        var r = rep.skills[sk.id] || { label: 'unknown', E: rep.overall, n: 0 };
        var st = profile.skills[sk.id] || {};
        return {
          id: sk.id, n: sk.n, short: sk.short, name: sk.name, subject: sk.subject,
          label: r.label, labelText: MAP.report.skillLabel(r.label), E: r.E, items: r.n,
          mastery: st.mastery || 0, masteryLabel: MAP.mastery.label(st).text,
          evidence: st.evidence || 0
        };
      });
      var growth = (profile.reports || []).slice(-10).map(function (r) { return { at: r.at, overall: r.overall }; });
      return {
        at: rep.at, overall: rep.overall, band: rep.band, sublevel: rep.sublevel, line: rep.line,
        section: rep.section, canDo: rep.canDo, nextNeeds: rep.nextNeeds,
        reading: rep.reading, language: rep.language, skills: rows, gaps: rep.gaps,
        growth: growth, plan: profile.plan, disclaimer: MAP.DISCLAIMER,
        cefr: MAP.CEFR[rep.band]
      };
    },
    /* the one-screen parent report: one win, one repeated mistake, one home action */
    parent: function (profile) {
      var r = MAP.report.build(profile);
      if (!r) return null;
      var strong = r.skills.filter(function (s) { return s.label === 'strong'; })[0];
      var needs = r.gaps[0] ? r.skills.filter(function (s) { return s.id === r.gaps[0].skill; })[0] : null;
      var mistake = MAP.errors.top(profile, 1)[0];
      var current = MAP.plan.current(profile);
      return {
        overall: r.overall, line: r.line, reading: r.reading, language: r.language,
        win: strong ? strong.name : (r.reading.level >= r.language.level ? 'Reading' : 'Language Usage'),
        winLine: strong ? 'Strong in ' + strong.name + '.' : 'Steady work across both subjects.',
        mistake: mistake ? mistake.key.replace(/-/g, ' ') : null,
        mistakeLine: mistake ? 'Repeated mistake: ' + mistake.key.replace(/-/g, ' ') + ' (' + mistake.count + ' times).' : null,
        action: current ? current.title : 'Start the free diagnostic.',
        actionLine: current ? 'At home: ' + current.title + ' (' + (current.detail || '') + ')' : 'At home: 10 minutes on the free diagnostic.',
        steps: profile.plan ? profile.plan.steps.slice(0, 3) : [],
        disclaimer: MAP.DISCLAIMER
      };
    }
  };

  /* ---------------- teacher aggregation ---------------- */
  MAP.teacher = {
    rows: function (students) {
      return (students || []).map(function (s) {
        var rep = s.diag || null;
        var top = null;
        var patterns = (s.settings && s.settings.errorPatterns) || {};
        Object.keys(patterns).forEach(function (k) {
          if (!top || patterns[k].count > patterns[top].count) top = k;
        });
        return {
          id: s.id || s.uid || '', name: s.name || s.displayName || 'Student',
          cls: s.classCode || s.cls || null,
          level: rep ? rep.overall : null, band: rep ? rep.band : null,
          reading: rep ? rep.reading.level : null, language: rep ? rep.language.level : null,
          topMistake: top, step: s.plan ? (MAP.plan.current(s) || {}).title : null,
          skills: rep ? rep.skills : null
        };
      });
    },
    groups: function (students) {
      var rows = MAP.teacher.rows(students), g = {};
      rows.forEach(function (r) {
        var k = r.topMistake || 'no evidence yet';
        (g[k] = g[k] || []).push(r);
      });
      return Object.keys(g).map(function (k) { return { mistake: k, students: g[k] }; })
        .sort(function (a, b) { return b.students.length - a.students.length; });
    },
    heat: function (students) {
      var cells = {};
      MAP.teacher.rows(students).forEach(function (r) {
        if (!r.skills) return;
        Object.keys(r.skills).forEach(function (id) {
          var s = r.skills[id];
          var k = id + '|' + (s.label || 'unknown');
          cells[k] = (cells[k] || 0) + 1;
        });
      });
      return cells;
    },
    trouble: function (students, n) {
      var counts = {};
      (students || []).forEach(function (s) {
        var pats = (s.settings && s.settings.errorPatterns) || {};
        Object.keys(pats).forEach(function (k) {
          var c = counts[k] = counts[k] || { key: k, skill: pats[k].skill, count: 0, example: pats[k].example };
          c.count += pats[k].count;
        });
      });
      return Object.keys(counts).map(function (k) { return counts[k]; })
        .sort(function (a, b) { return b.count - a.count; }).slice(0, n || 5);
    },
    csv: function (students) {
      var head = ['name', 'class', 'overall', 'band', 'reading', 'language', 'top mistake', 'current step'];
      var lines = [head.join(',')].concat(MAP.teacher.rows(students).map(function (r) {
        return [r.name, r.cls, r.level, r.band, r.reading, r.language, r.topMistake, r.step]
          .map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(',');
      }));
      return lines.join('\n');
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = MAP;
})(typeof window !== 'undefined' ? window : globalThis);
