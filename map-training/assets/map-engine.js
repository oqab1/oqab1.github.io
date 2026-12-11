/* MAP Training engine — data model, profile store, bank loader, adaptive rules, session builder.
   Item format is exactly the one in the build spec (section 8.1). Questions and explanations
   are English only. */
(function () {
  var MAP = (window.MAP = window.MAP || {});
  MAP.ROOT = '/map-training/';
  MAP.VERSION = 'v0.1 · 12 Dec 2026';

  MAP.SUBJECTS = [
    { id: 'reading', name: 'Reading', ar: 'القراءة', accent: 'reading' },
    { id: 'language', name: 'Language Usage', ar: 'استخدام اللغة', accent: 'language' }
  ];

  MAP.SKILLS = [
    { id: 'vocab-context', n: 1, subject: 'reading', name: 'Vocabulary in context', ar: 'المفردات من السياق' },
    { id: 'word-parts', n: 2, subject: 'reading', name: 'Word parts and academic words', ar: 'أجزاء الكلمة والمفردات الأكاديمية' },
    { id: 'literary-theme', n: 3, subject: 'reading', name: 'Literary text: theme, character, plot', ar: 'النصوص الأدبية: الفكرة والشخصيات والأحداث' },
    { id: 'literary-craft', n: 4, subject: 'reading', name: 'Literary text: structure and craft', ar: 'النصوص الأدبية: البناء والأسلوب' },
    { id: 'info-central-idea', n: 5, subject: 'reading', name: 'Informational text: central idea and summary', ar: 'النصوص المعلوماتية: الفكرة الرئيسية والتلخيص' },
    { id: 'info-inference', n: 6, subject: 'reading', name: 'Informational text: inference and evidence', ar: 'النصوص المعلوماتية: الاستنتاج والدليل' },
    { id: 'grammar', n: 7, subject: 'language', name: 'Grammar: parts of speech and agreement', ar: 'القواعد: أقسام الكلام والمطابقة' },
    { id: 'sentences', n: 8, subject: 'language', name: 'Sentences: clauses, fragments, run-ons', ar: 'الجمل: التراكيب والجمل الناقصة والمتداخلة' },
    { id: 'mechanics-punctuation', n: 9, subject: 'language', name: 'Mechanics: capitals and punctuation', ar: 'الكتابة: الحروف الكبيرة وعلامات الترقيم' },
    { id: 'mechanics-spelling', n: 10, subject: 'language', name: 'Mechanics: spelling and confused words', ar: 'الكتابة: الإملاء والكلمات المتشابهة' },
    { id: 'writing-revision', n: 11, subject: 'language', name: 'Revision: clarity and sentence combining', ar: 'المراجعة: الوضوح ودمج الجمل' },
    { id: 'writing-organization', n: 12, subject: 'language', name: 'Organization: transitions and relevance', ar: 'التنظيم: أدوات الربط وترتيب الأفكار' }
  ];

  MAP.BANDS = [
    { id: 'A', name: 'Foundation', ar: 'التأسيس', rit: 'RIT below 200' },
    { id: 'B', name: 'Building', ar: 'البناء', rit: 'RIT 200–209' },
    { id: 'C', name: 'Grade level', ar: 'مستوى الصف', rit: 'RIT 210–219' },
    { id: 'D', name: 'Challenge', ar: 'التحدي', rit: 'RIT 220 and above' }
  ];

  // batch files may use shorter skill names; normalise them to the engine ids
  MAP.SKILL_ALIASES = {
    'grammar-parts': 'grammar', 'grammar-usage': 'grammar',
    'mechanics-caps': 'mechanics-punctuation', 'mechanics': 'mechanics-punctuation',
    'punctuation': 'mechanics-punctuation', 'spelling': 'mechanics-spelling',
    'vocabulary': 'vocab-context',
    'writing-organisation': 'writing-organization'
  };
  MAP.normSkill = function (id) { return MAP.SKILL_ALIASES[id] || id; };

  MAP.skill = function (id) {
    for (var i = 0; i < MAP.SKILLS.length; i++) if (MAP.SKILLS[i].id === id) return MAP.SKILLS[i];
    return null;
  };
  MAP.band = function (id) {
    for (var i = 0; i < MAP.BANDS.length; i++) if (MAP.BANDS[i].id === id) return MAP.BANDS[i];
    return null;
  };
  MAP.bandIndex = function (id) {
    for (var i = 0; i < MAP.BANDS.length; i++) if (MAP.BANDS[i].id === id) return i;
    return -1;
  };
  MAP.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /* ---------------- profile store ---------------- */
  var KEY = 'oqab-map-profile-v1';
  MAP.store = {
    KEY: KEY,
    blank: function () {
      return {
        version: 1, createdAt: null, updatedAt: null, name: '', xp: 0,
        skills: {}, history: [], sessions: [], review: [], badges: [],
        diagnostic: null, goals: []
      };
    },
    load: function () {
      try {
        var raw = localStorage.getItem(KEY);
        if (!raw) return MAP.store.blank();
        var p = JSON.parse(raw);
        if (!p || typeof p !== 'object') return MAP.store.blank();
        var b = MAP.store.blank();
        for (var k in b) if (!(k in p)) p[k] = b[k];
        return p;
      } catch (e) { return MAP.store.blank(); }
    },
    save: function (p) {
      p.updatedAt = new Date().toISOString();
      if (!p.createdAt) p.createdAt = p.updatedAt;
      try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {}
      return p;
    },
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) {} return MAP.store.blank(); }
  };

  MAP.skillState = function (profile, skillId) {
    if (!profile.skills[skillId]) {
      profile.skills[skillId] = {
        band: null, state: 'new', attempts: 0, correct: 0, streak: 0, bestStreak: 0,
        consecutiveMisses: 0, last8: [], last10: [], misses: 0,
        secureAt: null, masteredAt: null, lastSeenAt: null, parallelSuccessAfter: null
      };
    }
    return profile.skills[skillId];
  };

  MAP.STATES = {
    new: { en: 'Not started', ar: 'لم يبدأ', cls: 'new' },
    learning: { en: 'Learning', ar: 'يتعلم', cls: 'warn' },
    secure: { en: 'Secure', ar: 'متمكن', cls: 'ok' },
    mastered: { en: 'Mastered', ar: 'متقن', cls: 'ok' }
  };

  /* ---------------- bank loader ----------------
     The bank arrives as batch files (40 items per file in the real bank). The manifest
     lists every batch and the subject/skill/band cells it fills, so a session loads only
     the batches it needs and never the whole bank. */
  MAP.bank = {
    manifest: null,
    index: {},        // subject/skill/band -> batch file
    batches: {},      // file -> items
    passages: {},     // id -> passage
    ready: null,
    init: function () {
      if (MAP.bank.ready) return MAP.bank.ready;
      MAP.bank.ready = fetch(MAP.ROOT + 'data/bank.json', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('bank manifest ' + r.status); return r.json(); })
        .then(function (m) {
          MAP.bank.manifest = m;
          (m.batches || []).forEach(function (b) {
            (b.cells || []).forEach(function (c) {
              MAP.bank.index[c.subject + '/' + MAP.normSkill(c.skill) + '/' + c.band] = b.file;
            });
          });
          return m;
        })
        .catch(function () {
          MAP.bank.manifest = { bank_version: 'missing', placeholder: true, batches: [], passages: [] };
          return MAP.bank.manifest;
        });
      return MAP.bank.ready;
    },
    placeholder: function () { return !!(MAP.bank.manifest && MAP.bank.manifest.placeholder); },
    bandsFor: function (skillId) {
      var out = [], prefix = null;
      Object.keys(MAP.bank.index).forEach(function (k) {
        var p = k.split('/');
        if (p[1] === skillId && out.indexOf(p[2]) < 0) out.push(p[2]);
      });
      return out.sort();
    },
    has: function (subject, skill, band) {
      return !!MAP.bank.index[subject + '/' + skill + '/' + band];
    },
    loadBatch: function (file) {
      if (MAP.bank.batches[file]) return Promise.resolve(MAP.bank.batches[file]);
      return fetch(MAP.ROOT + file, { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error(file + ' ' + r.status); return r.json(); })
        .then(function (data) {
          var list = (data && data.items) ? data.items : (Array.isArray(data) ? data : []);
          list.forEach(function (it) { it.skill = MAP.normSkill(it.skill); });
          MAP.bank.batches[file] = list;
          return list;
        })
        .catch(function () { MAP.bank.batches[file] = []; return []; });
    },
    loadCell: function (subject, skill, band) {
      var file = MAP.bank.index[subject + '/' + skill + '/' + band];
      if (!file) return Promise.resolve([]);
      return MAP.bank.loadBatch(file).then(function (list) {
        return list.filter(function (it) { return it.subject === subject && it.skill === skill && it.band === band; });
      });
    },
    loadPassage: function (id) {
      if (!id) return Promise.resolve(null);
      if (MAP.bank.passages[id]) return Promise.resolve(MAP.bank.passages[id]);
      return fetch(MAP.ROOT + 'data/passages/' + id + '.json', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('passage ' + r.status); return r.json(); })
        .then(function (p) { MAP.bank.passages[id] = p; return p; })
        .catch(function () { return null; });
    },
    allCells: function () {
      return Object.keys(MAP.bank.index).map(function (k) {
        var p = k.split('/');
        return { subject: p[0], skill: p[1], band: p[2], file: MAP.bank.index[k] };
      });
    }
  };
  /* ---------------- exposure ---------------- */
  MAP.exposure = {
    DAY: 86400000,
    seenRecently: function (profile, itemId, days) {
      var cut = Date.now() - (days || 14) * MAP.exposure.DAY;
      return profile.history.some(function (h) { return h.id === itemId && new Date(h.ts).getTime() >= cut; });
    },
    seenEver: function (profile, itemId) {
      return profile.history.some(function (h) { return h.id === itemId; });
    },
    lastSeen: function (profile, itemId) {
      var t = 0;
      profile.history.forEach(function (h) { if (h.id === itemId) t = Math.max(t, new Date(h.ts).getTime()); });
      return t;
    }
  };

  /* ---------------- adaptive rules (spec 8.2) ---------------- */
  MAP.adaptive = {
    currentBand: function (profile, skillId) {
      var s = MAP.skillState(profile, skillId);
      if (s.band) return s.band;
      var avail = MAP.bank.bandsFor(skillId);
      return avail[0] || 'B';
    },
    step: function (band, dir) {
      var i = MAP.bandIndex(band) + dir;
      if (i < 0) i = 0;
      if (i > MAP.BANDS.length - 1) i = MAP.BANDS.length - 1;
      return MAP.BANDS[i].id;
    },
    record: function (profile, item, correct, opts) {
      opts = opts || {};
      var s = MAP.skillState(profile, item.skill);
      var isRetry = !!opts.retry;
      var firstEver = !MAP.exposure.seenEver(profile, item.id);
      if (!s.band) s.band = item.band;
      s.attempts += 1;
      if (correct) { s.correct += 1; s.streak += 1; s.bestStreak = Math.max(s.bestStreak, s.streak); s.consecutiveMisses = 0; }
      else { s.streak = 0; s.consecutiveMisses += 1; s.misses += 1; }
      s.last8.push(correct ? 1 : 0); if (s.last8.length > 8) s.last8.shift();
      s.last10.push({ ok: correct, band: item.band }); if (s.last10.length > 10) s.last10.shift();
      s.lastSeenAt = new Date().toISOString();
      s.state = s.masteredAt ? 'mastered' : (s.state === 'new' ? 'learning' : s.state);

      // band moves
      var moved = null;
      var avail = MAP.bank.bandsFor(item.skill);
      var atMax = item.band === avail[avail.length - 1];
      var atMin = item.band === avail[0];
      var acc8 = s.last8.reduce(function (a, b) { return a + b; }, 0) / (s.last8.length || 1);
      var delayedOk = s.parallelSuccessAfter && s.state !== 'new';
      if (correct && !atMax && s.last10.length >= 10 && acc8 >= 0.8 && delayedOk) {
        s.band = MAP.adaptive.step(s.band, 1); moved = 'up';
      } else if (correct && !atMax && s.streak >= 3 && MAP.bank.placeholder()) {
        // placeholder mode: the real 10-item window cannot fill from 2 items per skill
        s.band = MAP.adaptive.step(s.band, 1); moved = 'up';
      }
      if (!correct && !atMin && (s.consecutiveMisses >= 3 || (s.last8.length >= 8 && acc8 < 0.5))) {
        s.band = MAP.adaptive.step(s.band, -1); moved = 'down';
      }

      // mastery: Learning -> Secure (3 in a row across 2 sessions) -> Mastered (parallel item >= 24h later)
      if (correct && s.streak >= 3) {
        var sessionsWithCorrect = {};
        profile.history.forEach(function (h) { if (h.skill === item.skill && h.correct) sessionsWithCorrect[h.sessionId || 'x'] = 1; });
        sessionsWithCorrect[opts.sessionId || 'current'] = 1;
        if (Object.keys(sessionsWithCorrect).length >= 2 && s.state !== 'secure' && s.state !== 'mastered') {
          s.state = 'secure'; s.secureAt = new Date().toISOString();
        }
      }
      if (s.state === 'secure' && correct && isRetry && s.secureAt &&
          (Date.now() - new Date(s.secureAt).getTime()) >= MAP.exposure.DAY) {
        s.state = 'mastered'; s.masteredAt = new Date().toISOString();
      }
      if (correct && isRetry) s.parallelSuccessAfter = new Date().toISOString();

      // history + xp + review queue
      var rec = {
        id: item.id, skill: item.skill, band: item.band, correct: !!correct,
        ts: new Date().toISOString(), sessionId: opts.sessionId || null, retry: isRetry
      };
      profile.history.push(rec);
      if (profile.history.length > 3000) profile.history = profile.history.slice(-3000);

      if (correct && firstEver && !isRetry) {
        var w = { A: 6, B: 8, C: 10, D: 12 }[item.band] || 8;
        profile.xp += w;
      }
      if (!correct) {
        MAP.review.schedule(profile, item);
      } else if (isRetry) {
        profile.review = profile.review.filter(function (r) { return r.skill !== item.skill || r.done; });
      }
      return { moved: moved, state: s.state, band: s.band };
    }
  };

  /* ---------------- review queue ---------------- */
  MAP.review = {
    intervals: [1, 7, 21],
    schedule: function (profile, item) {
      var s = MAP.skillState(profile, item.skill);
      var n = Math.min(s.misses, 3);
      var days = MAP.review.intervals[Math.max(0, n - 1)];
      var due = Date.now() + days * MAP.exposure.DAY;
      var existing = profile.review.filter(function (r) { return r.skill === item.skill && !r.done; })[0];
      if (existing) { existing.dueAt = new Date(due).toISOString(); existing.itemId = item.id; }
      else profile.review.push({ skill: item.skill, itemId: item.id, dueAt: new Date(due).toISOString(), done: false, misses: n });
    },
    due: function (profile) {
      var now = Date.now();
      return profile.review.filter(function (r) { return !r.done && new Date(r.dueAt).getTime() <= now; });
    },
    dueCount: function (profile) { return MAP.review.due(profile).length; }
  };

  /* ---------------- item picking ---------------- */
  MAP.pick = {
    cellsFor: function (skillId, band) {
      var sk = MAP.skill(skillId);
      return MAP.bank.has(sk.subject, skillId, band) ? MAP.bank.loadCell(sk.subject, skillId, band) : Promise.resolve([]);
    },
    item: function (profile, skillId, band, used) {
      used = used || {};
      return MAP.pick.cellsFor(skillId, band).then(function (list) {
        var fresh = list.filter(function (it) { return !used[it.id] && !MAP.exposure.seenRecently(profile, it.id, 14); });
        var any = list.filter(function (it) { return !used[it.id]; });
        var pool = fresh.length ? fresh : any;
        if (!pool.length) return null;
        if (!fresh.length) pool.sort(function (a, b) { return MAP.exposure.lastSeen(profile, a.id) - MAP.exposure.lastSeen(profile, b.id); });
        return pool[0];
      });
    },
    parallel: function (profile, item, used) {
      used = used || {};
      return MAP.pick.cellsFor(item.skill, item.band).then(function (list) {
        var group = list.filter(function (it) { return it.parallel_group === item.parallel_group && it.id !== item.id && !used[it.id]; });
        if (group.length) return group[0];
        var other = list.filter(function (it) { return it.id !== item.id && !used[it.id]; });
        return other.length ? other[0] : null;
      });
    }
  };

  /* ---------------- skill ranking ---------------- */
  MAP.rank = {
    weakest: function (profile, skills) {
      return skills.slice().sort(function (a, b) {
        var sa = MAP.skillState(profile, a.id), sb = MAP.skillState(profile, b.id);
        var aa = sa.attempts ? sa.correct / sa.attempts : -1;
        var ab = sb.attempts ? sb.correct / sb.attempts : -1;
        if (aa !== ab) return aa - ab;
        return a.n - b.n;
      });
    }
  };

  /* ---------------- diagnostic ---------------- */
  MAP.diagnostic = {
    LENGTH: 24,
    build: function (profile) {
      return MAP.bank.init().then(function () {
        var jobs = [];
        MAP.SKILLS.forEach(function (sk) {
          var bands = MAP.bank.bandsFor(sk.id).filter(function (b) { return b === 'B' || b === 'C'; });
          if (!bands.length) bands = MAP.bank.bandsFor(sk.id).slice(0, 2);
          bands.forEach(function (band) {
            jobs.push(MAP.pick.item(profile, sk.id, band, {}).then(function (it) { return it; }));
          });
        });
        return Promise.all(jobs).then(function (list) {
          var items = list.filter(Boolean);
          // interleave reading / language so the screen alternates subjects
          var r = items.filter(function (i) { return i.subject === 'reading'; });
          var l = items.filter(function (i) { return i.subject === 'language'; });
          var out = [];
          while (r.length || l.length) {
            if (r.length) out.push(r.shift());
            if (l.length) out.push(l.shift());
          }
          return out.slice(0, MAP.diagnostic.LENGTH);
        });
      });
    },
    score: function (answers) {
      // answers: [{item, correct}]
      var perSkill = {};
      answers.forEach(function (a) {
        var s = perSkill[a.item.skill] || (perSkill[a.item.skill] = { correct: 0, total: 0, bands: {} });
        s.total++; if (a.correct) s.correct++;
        s.bands[a.item.band] = a.correct ? 1 : 0;
      });
      var reading = { correct: 0, total: 0 }, language = { correct: 0, total: 0 };
      var skillBand = {};
      MAP.SKILLS.forEach(function (sk) {
        var s = perSkill[sk.id];
        var bucket = sk.subject === 'reading' ? reading : language;
        if (s) { bucket.correct += s.correct; bucket.total += s.total; }
        var band = 'B';
        if (s) {
          var avail = Object.keys(s.bands).sort();
          if (s.bands['C'] === 1) band = 'C';
          else if (s.bands['B'] === 1) band = 'B';
          else band = 'B';
          if (s.correct === s.total && s.total > 0 && s.bands['C'] === 1) band = 'C';
        }
        skillBand[sk.id] = band;
      });
      function bandFor(b) {
        if (!b.total) return 'B';
        var pct = b.correct / b.total;
        if (pct >= 0.75) return 'C';
        return 'B';
      }
      var next5 = MAP.rank.weakest({ skills: {} }, MAP.SKILLS)
        .map(function (sk) { return { sk: sk, s: perSkill[sk.id] || { correct: 0, total: 0 } }; })
        .sort(function (a, b) {
          var ra = a.s.total ? a.s.correct / a.s.total : -1;
          var rb = b.s.total ? b.s.correct / b.s.total : -1;
          if (ra !== rb) return ra - rb;
          return a.sk.n - b.sk.n;
        })
        .slice(0, 5)
        .map(function (x) { return x.sk; });
      return {
        reading: { band: bandFor(reading), correct: reading.correct, total: reading.total },
        language: { band: bandFor(language), correct: language.correct, total: language.total },
        skillBand: skillBand, perSkill: perSkill, next5: next5, at: new Date().toISOString()
      };
    },
    apply: function (profile, result) {
      profile.diagnostic = result;
      MAP.SKILLS.forEach(function (sk) {
        var s = MAP.skillState(profile, sk.id);
        if (!s.attempts) { s.band = result.skillBand[sk.id] || 'B'; }
      });
      return profile;
    }
  };

  /* ---------------- training session ---------------- */
  function groupByPassage(rows) {
    var order = [], byPass = {};
    rows.forEach(function (x) {
      var k = x.item.passage_id || ('id:' + x.item.id);
      if (order.indexOf(k) < 0) order.push(k);
      (byPass[k] = byPass[k] || []).push(x);
    });
    var out = [];
    order.forEach(function (k) { out = out.concat(byPass[k]); });
    return out;
  }

  MAP.session = {
    LENGTH: 10,
    build: function (profile, opts) {
      opts = opts || {};
      var subject = opts.subject || 'mixed';
      var skills = MAP.SKILLS.filter(function (s) { return subject === 'mixed' || s.subject === subject; });
      return MAP.bank.init().then(function () {
        var ranked = MAP.rank.weakest(profile, skills).filter(function (sk) { return MAP.bank.bandsFor(sk.id).length; });
        var focus = ranked.slice(0, 2);
        var used = {};
        var plan = [];
        var jobs = [];

        // 1. warm-up: review due first, then the weakest skill
        var due = MAP.review.due(profile);
        var warm = [];
        due.slice(0, 2).forEach(function (r) { warm.push(r.skill); });
        while (warm.length < 2 && ranked.length) warm.push(ranked[warm.length % ranked.length].id);

        var seq = [];
        warm.slice(0, 2).forEach(function (sid) { seq.push({ skill: sid, role: 'warm-up', band: null }); });
        for (var i = 0; i < 6; i++) seq.push({ skill: focus[i % focus.length].id, role: 'practice', band: null });
        seq.push({ skill: focus[0].id, role: 'stretch', band: 'up' });
        var extra = ranked.filter(function (sk) { return focus.every(function (f) { return f.id !== sk.id; }); })[0] || focus[0];
        seq.push({ skill: extra.id, role: 'mixed', band: null });

        seq.forEach(function (step) {
          var band = MAP.adaptive.currentBand(profile, step.skill);
          if (step.band === 'up') band = MAP.adaptive.step(band, 1);
          var avail = MAP.bank.bandsFor(step.skill);
          if (avail.indexOf(band) < 0) band = avail[0];
          jobs.push(MAP.pick.item(profile, step.skill, band, used).then(function (it) {
            if (!it) return null;
            used[it.id] = 1;
            return { item: it, role: step.role, band: band };
          }));
        });

        return Promise.all(jobs).then(function (list) {
          var items = list.filter(Boolean);
          if (items.length >= MAP.session.LENGTH) return groupByPassage(items).slice(0, MAP.session.LENGTH);
          // the placeholder bank is too small for a full plan: fill from the other skills
          var chain = Promise.resolve();
          ranked.forEach(function (sk) {
            chain = chain.then(function () {
              if (items.length >= MAP.session.LENGTH) return null;
              return MAP.pick.item(profile, sk.id, MAP.adaptive.currentBand(profile, sk.id), used).then(function (it) {
                if (it) { used[it.id] = 1; items.push({ item: it, role: 'practice', band: it.band }); }
              });
            });
          });
          return chain.then(function () { return groupByPassage(items).slice(0, MAP.session.LENGTH); });
        });
      });
    },
    /* the two-session counter used by the "session summary" screen */
    summary: function (answers) {
      var correct = answers.filter(function (a) { return a.correct; }).length;
      var bySkill = {};
      answers.forEach(function (a) {
        var b = bySkill[a.item.skill] || (bySkill[a.item.skill] = { correct: 0, total: 0 });
        b.total++; if (a.correct) b.correct++;
      });
      var rows = Object.keys(bySkill).map(function (id) {
        return { skill: MAP.skill(id), correct: bySkill[id].correct, total: bySkill[id].total };
      }).sort(function (a, b) { return (b.correct / b.total) - (a.correct / a.total); });
      return {
        correct: correct, total: answers.length,
        pct: answers.length ? Math.round((correct / answers.length) * 100) : 0,
        strength: rows[0] || null, target: rows[rows.length - 1] || null, rows: rows
      };
    }
  };

  MAP.fmtDate = function (iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };
})();
