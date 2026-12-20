/* MAP Training UI v2 — one renderer per page, driven by body[data-page]. */
(function () {
  var MAP = window.MAP;
  if (!MAP) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = MAP.esc;

  MAP.scale = {
    KEY: 'oqab-map-scale',
    get: function () { try { return parseFloat(localStorage.getItem(MAP.scale.KEY)) || 1; } catch (e) { return 1; } },
    set: function (v) {
      v = Math.min(1.5, Math.max(0.85, Math.round(v * 100) / 100));
      document.documentElement.style.setProperty('--scale', v);
      try { localStorage.setItem(MAP.scale.KEY, v); } catch (e) {}
      return v;
    },
    init: function () {
      MAP.scale.set(MAP.scale.get());
      var m = document.getElementById('fminus'), p = document.getElementById('fplus');
      if (m) m.addEventListener('click', function () { MAP.scale.set(MAP.scale.get() - 0.1); });
      if (p) p.addEventListener('click', function () { MAP.scale.set(MAP.scale.get() + 0.1); });
    }
  };

  MAP.ui = {
    letters: ['A', 'B', 'C', 'D'],
    /* Compatibility: the Grammar pages load this file and call MAP.ui.init() to
       wire the A-/A+ text-size buttons. It moved to MAP.scale.init() in v2, so the
       name is kept as a thin alias instead of breaking those pages. */
    init: function () {
      if (MAP.scale && MAP.scale.init) return MAP.scale.init();
    },
    disclaimer: function () { return '<p class="disc-short">' + esc(MAP.DISCLAIMER) + '</p>'; },
    bar: function (i, n) {
      var pct = Math.round((i / n) * 100);
      return '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="' + n + '" aria-valuenow="' + i + '"><i style="width:' + pct + '%"></i></div>';
    },
    options: function (item, opts) {
      opts = opts || {};
      var h = '<div class="opts" role="group" aria-label="Answer choices">';
      item.options.forEach(function (text, i) {
        var cls = 'opt';
        if (opts.reveal) cls += i === item.correct_index ? ' correct' : (i === opts.chosen ? ' wrong' : ' dim');
        else if (opts.chosen === i) cls += ' chosen';
        h += '<button type="button" class="' + cls + '" data-i="' + i + '"' + (opts.disabled ? ' disabled' : '') + '>' +
          '<span class="ltr" aria-hidden="true">' + MAP.ui.letters[i] + '</span><span class="otext">' + esc(text) + '</span></button>';
      });
      return h + '</div>';
    },
    /* Answer feedback for the Grammar and Skill Practice players.
       It explains the answer the student actually chose when the item carries a
       note for that option (option_notes or distractor_index). Items that only
       carry one general distractor_note get it under a neutral heading, so the
       page never claims a general line is about the choice the student made. */
    feedback: function (item, chosen, correct) {
      var ex = item.explanation || {};
      var h = '<div class="fb ' + (correct ? 'right' : 'wrong') + '" role="status">';
      if (correct) {
        h += '<h3>Correct: ' + MAP.esc(item.options[item.correct_index]) + '</h3>';
        h += '<p class="en"><b>Why:</b> ' + MAP.esc(ex.evidence_or_rule || '') + '</p>';
        if (ex.strategy) h += '<p class="en"><b>Next time:</b> ' + MAP.esc(ex.strategy) + '</p>';
      } else {
        var pick = item.options[chosen] || '';
        var notes = ex.option_notes || item.option_notes || null;
        var own = notes ? (notes[chosen] || notes[String(chosen)]) : null;
        if (!own && typeof item.distractor_index === 'number' && item.distractor_index === chosen) own = ex.distractor_note;
        h += '<h3>Not this one. You picked: ' + MAP.esc(pick) + '</h3>';
        if (own) h += '<p class="en"><b>Why your choice is wrong:</b> ' + MAP.esc(own) + '</p>';
        h += '<p class="en"><b>Correct answer:</b> ' + MAP.esc(item.options[item.correct_index]) + '</p>';
        h += '<p class="en"><b>Why:</b> ' + MAP.esc(ex.evidence_or_rule || '') + '</p>';
        if (!own && ex.distractor_note) h += '<p class="en"><b>About the other choices:</b> ' + MAP.esc(ex.distractor_note) + '</p>';
        if (ex.strategy) h += '<p class="en"><b>Next time:</b> ' + MAP.esc(ex.strategy) + '</p>';
      }
      return h + '</div>';
    },
    passageBox: function (p) {
      if (!p) return '';
      return '<details class="passage" open><summary>' + esc(p.title) + ' <span class="muted">(' + p.word_count + ' words)</span></summary><p>' + esc(p.text) + '</p></details>';
    },
    skillChip: function (label) {
      var cls = { strong: 'ok', developing: 'warn', needs: 'bad', unknown: 'new' }[label] || 'new';
      return '<span class="chip ' + cls + '">' + esc(MAP.report.skillLabel(label)) + '</span>';
    },
    ring: function (pct, size) {
      size = size || 46;
      var r = (size / 2) - 4, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
      return '<svg class="ring" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="' + pct + ' percent mastery">' +
        '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="#e2d9c8" stroke-width="5"/>' +
        '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="#4a3fa8" stroke-width="5" stroke-dasharray="' + c + '" stroke-dashoffset="' + off + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/></svg>';
    },
    levelCard: function (rep) {
      return '<section class="card levelcard"><div class="lc-top"><span class="tag">Oqab Level</span><b class="lc-num">' + rep.overall + '</b></div>' +
        '<div class="lc-line">' + esc(MAP.level.line(rep.overall)) + '</div>' +
        '<p class="lc-cando">' + esc(rep.canDo) + '</p>' +
        '<p class="muted small">' + esc(rep.nextNeeds) + '</p>' +
        '<div class="split"><div><span>Reading</span><b>' + rep.reading.level + '</b><i>&plusmn;' + rep.reading.W + '</i></div>' +
        '<div><span>Language Usage</span><b>' + rep.language.level + '</b><i>&plusmn;' + rep.language.W + '</i></div></div>' +
        '</section>';
    }
  };

  /* ---------- home ---------- */
  function renderHome() {
    var p = MAP.profile.load();
    var el = $('#app');
    var rep = p.diag;
    var cur = MAP.plan.current(p);
    var h = '<h1>MAP Training</h1><p class="sub">Reading and Language Usage, from elementary to native level. Free, no login.</p>' +
      MAP.ui.disclaimer();
    if (rep) {
      h += MAP.ui.levelCard(rep);
      h += '<section class="card"><h2>Today</h2>';
      if (cur) {
        h += '<a class="step current" href="' + esc(cur.link) + '"><b>' + esc(cur.title) + '</b><span>' + esc(cur.detail || '') + '</span></a>';
      } else if (p.plan && p.plan.mock) {
        h += '<a class="step current" href="' + MAP.ROOT + 'mock/"><b>Mock checkpoint</b><span>40 questions. The plan is rebuilt after this.</span></a>';
      }
      h += '<div class="row"><a class="btn" href="' + MAP.ROOT + 'plan/">My 12 steps</a>' +
        '<a class="btn ghost" href="' + MAP.ROOT + 'report/">My report</a></div></section>';
      var miss = MAP.mission.doneToday(p);
      h += '<section class="card"><h2>10-minute mission</h2><p class="muted">2 review, 6 weakest skill, 2 stretch.</p>' +
        (miss ? '<p class="ok">Done today. Come back tomorrow.</p>' : '<a class="btn" href="' + MAP.ROOT + 'train/?mode=mission">Start the mission</a>') + '</section>';
      h += '<section class="card"><h2>My skills</h2><div class="rings">' + MAP.SKILLS.map(function (sk) {
        var st = p.skills[sk.id] || {};
        return '<a class="ringcell" href="' + MAP.ROOT + 'train/?skill=' + sk.id + '">' + MAP.ui.ring(st.mastery || 0) +
          '<span>' + esc(sk.short) + '</span></a>';
      }).join('') + '</div><p class="muted small">Ring = mastery 0-100 for that skill.</p></section>';
      if (p.plan && p.plan.steps) {
        h += '<section class="card"><h2>This week</h2><div class="week">' + p.plan.steps.slice(0, 5).map(function (s) {
          return '<div class="day' + (s.status === 'current' ? ' now' : '') + '"><b>' + esc(s.date ? new Date(s.date).toLocaleDateString('en-GB', { weekday: 'short' }) : '-') + '</b><span>' + esc(s.title.split(':')[0]) + '</span></div>';
        }).join('') + '</div></section>';
      }
    } else {
      h += '<section class="card"><h2>Find your level</h2><p>48 questions, about 30-40 minutes, and you can split it across sittings. Reading and Language Usage are measured separately.</p>' +
        '<p class="muted small">No wrong answers are shown during the diagnostic. You get the full report at the end.</p>' +
        '<a class="btn big" href="' + MAP.ROOT + 'diagnostic/">Start the diagnostic</a></section>';
    }
    var BLURB = {
      Beginner: 'Foundation level, about A2: short texts and clear questions.',
      Intermediate: 'Developing and grade level: the level most students meet in class.',
      Advanced: 'Native and near-native texts: close reading and precise questions.'
    };
    h += '<section class="card"><h2>Practice by level</h2><div class="levels">' +
      MAP.SECTIONS.map(function (s) {
        return '<a class="level" href="' + MAP.ROOT + 'train/?section=' + s.id + '"><b>' + s.name + '</b>' +
          '<span>' + (BLURB[s.name] || '') + '</span>' +
          '<em>Practice ' + s.name.toLowerCase() + ' &rarr;</em></a>';
      }).join('') + '</div></section>';
    /* the parents entry point lives in the site menu and footer, not twice on this page */
    el.innerHTML = h;
  }

  /* ---------- diagnostic ---------- */
  var DKEY = 'oqab-map-diag-v2';
  function dsave(st) { try { localStorage.setItem(MAP.profile.key() + '::' + DKEY, JSON.stringify(st)); } catch (e) {} }
  function dload() { try { var r = localStorage.getItem(MAP.profile.key() + '::' + DKEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function dclear() { try { localStorage.removeItem(MAP.profile.key() + '::' + DKEY); } catch (e) {} }

  function renderDiagnostic() {
    var el = $('#app'), p = MAP.profile.load();
    var st = dload();
    /* a finished run used to send every visit straight back to the report, so a
       student could never start the next diagnostic; show the start screen instead */
    if (st && st.status === 'complete') { dclear(); st = null; }
    if (!st || st.status !== 'active') { startScreen(el, p); return; }
    question(el, st, p);
  }
  function startScreen(el, p) {
    var last = p.diag;
    el.innerHTML = '<section class="card"><h1>Find your level</h1>' + MAP.ui.disclaimer() +
      '<p>48 questions: 24 Reading and 24 Language Usage, exactly 4 per skill. About 30-40 minutes. You can stop after part 1 or part 2 and come back; your place is saved.</p>' +
      (last ? '<p class="muted small">Last result: ' + esc(MAP.level.line(last.overall)) + ' (' + new Date(last.at).toLocaleDateString('en-GB') + '). A new full diagnostic is best after 14 days.</p>' : '') +
      '<label class="field">Grade <select id="grade"><option value="">Skip</option><option value="2-4">Grades 2-4</option><option value="5-6">Grades 5-6</option><option value="7-8">Grades 7-8</option><option value="9+">Grade 9 and up</option></select></label>' +
      '<label class="field">Or pick a section <select id="section"><option value="">Use the diagnostic</option>' +
      MAP.SECTIONS.map(function (s) { return '<option value="' + s.id + '">' + s.name + ' (' + s.desc + ')</option>'; }).join('') + '</select></label>' +
      '<button class="btn big" id="begin">Begin part 1</button></section>';
    $('#begin').addEventListener('click', function () {
      var grade = $('#grade').value || null, section = $('#section').value || null;
      var s = MAP.diag.create({ profile: p, grade: grade, section: section });
      if (section) p.section = section;
      MAP.profile.save(p); dsave(s); renderDiagnostic();
    });
  }
  function question(el, st, p) {
    if (st.breakPending) { breakScreen(el, st, p); return; }
    var item = MAP.diag.next(st);
    if (!item) { if (MAP.diag.complete(st)) { finish(st, p); return; } el.innerHTML = '<section class="card"><p>No items available.</p></section>'; return; }
    var n = st.answers.length, stage = MAP.diag.stageOf(st);
    var pas = MAP.bank.passage(item.passage_id);
    el.innerHTML = '<section class="card diag"><div class="qbar"><span class="tag">Question ' + (n + 1) + ' of 48</span>' +
      '<span class="tag band">Part ' + stage + ' of 3</span><span class="sp"></span>' +
      '<button class="linkbtn" id="later">Finish later</button></div>' + MAP.ui.bar(n, 48) +
      (pas ? MAP.ui.passageBox(pas) : '') +
      '<p class="stem">' + esc(item.stem) + '</p>' + MAP.ui.options(item, {}) +
      '<div class="row"><button class="btn" id="next" disabled>Next</button></div></section>';
    var chosen = null, t0 = Date.now();
    Array.prototype.forEach.call(el.querySelectorAll('.opt'), function (b) {
      b.addEventListener('click', function () {
        chosen = +b.dataset.i;
        Array.prototype.forEach.call(el.querySelectorAll('.opt'), function (x) { x.classList.toggle('chosen', x === b); });
        $('#next').disabled = false;
      });
    });
    $('#later').addEventListener('click', function () { dsave(st); location.href = MAP.ROOT; });
    $('#next').addEventListener('click', function () {
      if (chosen === null) return;
      MAP.diag.answer(st, item, chosen, Date.now() - t0);
      dsave(st);
      if (MAP.diag.complete(st)) finish(st, p); else renderDiagnostic();
    });
  }
  function breakScreen(el, st, p) {
    var done = st.answers.length;
    el.innerHTML = '<section class="card"><h2>Part ' + (done === 12 ? '1' : '2') + ' of 3 done</h2>' +
      '<p>You have answered ' + done + ' of 48 questions. Take a break, or keep going.</p>' +
      '<p class="muted small">Your place is saved on this device' + (window.OQAccount && OQAccount.state && OQAccount.state.user ? ' and in your account' : '') + '.</p>' +
      '<div class="row"><button class="btn big" id="cont">Continue</button><button class="btn ghost" id="later2">Finish later</button></div></section>';
    $('#cont').addEventListener('click', function () { st.breakPending = false; dsave(st); renderDiagnostic(); });
    $('#later2').addEventListener('click', function () { dsave(st); location.href = MAP.ROOT; });
  }
  function finish(st, p) {
    var rep = MAP.diag.report(st);
    if (!rep) { renderDiagnostic(); return; }
    p.diag = rep;
    p.reports = p.reports || []; p.reports.push({ at: rep.at, overall: rep.overall, reading: rep.reading.level, language: rep.language.level });
    p.section = rep.section;
    p.schedule = p.schedule || '3x';
    p.plan = MAP.plan.build(p, { schedule: p.schedule });
    MAP.profile.save(p);
    st.status = 'complete'; dsave(st);
    showReport(st);
  }
  function showReport(st) {
    var p = MAP.profile.load(), rep = p.diag;
    if (!rep) { location.href = MAP.ROOT + 'diagnostic/'; return; }
    location.href = MAP.ROOT + 'report/?new=1';
  }

  /* ---------- report ---------- */
  function renderReport() {
    var p = MAP.profile.load(), r = MAP.report.build(p);
    var el = $('#app');
    if (!r) { el.innerHTML = '<section class="card"><h2>No report yet</h2><p>Finish the 48-question diagnostic and the report appears here.</p><a class="btn" href="' + MAP.ROOT + 'diagnostic/">Start the diagnostic</a></section>'; return; }
    var h = '<h1>My report</h1>' + MAP.ui.disclaimer() + MAP.ui.levelCard(r);
    h += '<section class="card"><h2>Skill map</h2><div class="skills">' + r.skills.map(function (s) {
      return '<div class="skillrow"><span class="sk">' + esc(s.short) + ' · ' + esc(s.name) + '</span>' + MAP.ui.skillChip(s.label) +
        '<span class="muted small">' + s.items + ' items · mastery ' + s.mastery + '</span></div>';
    }).join('') + '</div></section>';
    if (r.gaps.length) {
      h += '<section class="card"><h2>Gaps to close first</h2><ol class="gaps">' + r.gaps.slice(0, 5).map(function (g) {
        var sk = MAP.skill(g.skill);
        return '<li><b>' + esc(sk.name) + '</b> <span class="muted">' + g.gap + ' points below your ' + esc(sk.subject) + ' level</span></li>';
      }).join('') + '</ol></section>';
    }
    h += '<section class="card"><h2>Growth</h2>' + (r.growth.length ? '<div class="growth">' + r.growth.map(function (g) {
      return '<span class="bar" style="height:' + Math.max(8, Math.round((g.overall - 100) / 2)) + 'px" title="' + g.overall + '"></span>';
    }).join('') + '</div><p class="muted small">Last ' + r.growth.length + ' results.</p>' : '<p class="muted small">This is your first result.</p>') + '</section>';
    var par = MAP.report.parent(p);
    h += '<section class="card parent" id="parent"><div class="qbar"><h2>For parents</h2><span class="sp"></span>' +
      '<button class="btn ghost" id="arlang">عربي</button></div><div id="parbody">' + parentBody(par, 'en') + '</div></section>';
    h += '<div class="row"><a class="btn" href="' + MAP.ROOT + 'plan/">My next 12 steps</a><button class="btn ghost" onclick="window.print()">Print</button></div>';
    el.innerHTML = h;
    $('#arlang').addEventListener('click', function () {
      var arabic = this.getAttribute('data-ar') !== '1';
      this.setAttribute('data-ar', arabic ? '1' : '0');
      this.textContent = arabic ? 'English' : 'عربي';
      $('#parbody').innerHTML = parentBody(par, arabic ? 'ar' : 'en');
      $('#parbody').className = arabic ? 'ar' : '';
      $('#parbody').setAttribute('dir', arabic ? 'rtl' : 'ltr');
      try { localStorage.setItem('oqab-map-parent-lang', arabic ? 'ar' : 'en'); } catch (e) {}
    });
    try {
      if (localStorage.getItem('oqab-map-parent-lang') === 'ar') $('#arlang').click();
    } catch (e) {}
  }
  function parentBody(par, lang) {
    if (!par) return '';
    if (lang === 'ar') {
      return '<p><b>المستوى:</b> ' + par.overall + ' — ' + esc(par.line) + '</p>' +
        '<p><b>قراءة:</b> ' + par.reading.level + ' &nbsp; <b>لغة:</b> ' + par.language.level + '</p>' +
        '<p><b>نقطة قوة:</b> ' + esc(par.win) + '</p>' +
        (par.mistake ? '<p><b>خطأ متكرر:</b> ' + esc(par.mistake) + '</p>' : '') +
        '<p><b>خطوة في البيت:</b> ' + esc(par.action) + '</p>' +
        '<p class="small">' + esc(MAP.DISCLAIMER) + '</p>';
    }
    return '<p><b>Level:</b> ' + par.overall + ' — ' + esc(par.line) + '</p>' +
      '<p><b>Reading:</b> ' + par.reading.level + ' &nbsp; <b>Language:</b> ' + par.language.level + '</p>' +
      '<p><b>One win:</b> ' + esc(par.winLine) + '</p>' +
      (par.mistakeLine ? '<p><b>One repeated mistake:</b> ' + esc(par.mistakeLine) + '</p>' : '') +
      '<p><b>One 10-minute home action:</b> ' + esc(par.actionLine) + '</p>' +
      '<p class="small">' + esc(MAP.DISCLAIMER) + '</p>';
  }

  /* ---------- plan ---------- */
  function renderPlan() {
    var p = MAP.profile.load(), el = $('#app');
    if (!p.diag) { el.innerHTML = '<section class="card"><h2>No plan yet</h2><p>The 12-step plan is built from a finished diagnostic.</p><a class="btn" href="' + MAP.ROOT + 'diagnostic/">Start the diagnostic</a></section>'; return; }
    if (!p.plan) { p.plan = MAP.plan.build(p, { schedule: p.schedule || '3x' }); MAP.profile.save(p); }
    var plan = p.plan;
    var h = '<h1>My next 12 steps</h1><p class="muted">One step at a time. Later steps are open if you want to jump ahead; the order is a recommendation.</p>';
    h += '<section class="card"><div class="sched"><span>Schedule</span>' +
      ['3x', '5x', 'own'].map(function (m) {
        return '<button class="seg' + (plan.schedule === m ? ' on' : '') + '" data-sched="' + m + '">' + (m === '3x' ? '3x a week' : m === '5x' ? '5x a week' : 'Own pace') + '</button>';
      }).join('') + '</div></section>';
    h += '<ol class="steps">' + plan.steps.map(function (s) {
      var cls = s.status === 'done' ? 'done' : (s.status === 'current' ? 'current' : 'later');
      return '<li class="step ' + cls + '"><div class="sn">' + s.n + '</div><div class="sb"><b>' + esc(s.title) + '</b>' +
        '<span>' + esc(s.detail || '') + '</span>' +
        '<span class="meta">' + (s.date ? esc(new Date(s.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })) : 'no date') + ' · ' + esc(s.type) + (s.split ? ' · split' : '') + '</span></div>' +
        '<a class="btn small" href="' + esc(s.link) + '">Open</a>' +
        (s.status === 'done' ? '<span class="btn small ghost done-tag">Done</span>' :
          '<button class="btn small ghost" data-done="' + s.n + '">Mark done</button>' +
          '<button class="btn small ghost" data-hard="' + s.n + '">Too hard</button>') + '</li>';
    }).join('') + '</ol>';
    h += '<section class="card"><h2>After step 12</h2><a class="step" href="' + MAP.ROOT + 'mock/"><b>Mock checkpoint</b><span>40 questions, then the plan is rebuilt.</span></a></section>';
    el.innerHTML = h;
    /* the plan had no way to finish or fail a step, so it never advanced */
    Array.prototype.forEach.call(el.querySelectorAll('[data-done]'), function (b) {
      b.addEventListener('click', function () {
        var q = MAP.profile.load();
        MAP.plan.complete(q, +b.dataset.done);
        MAP.profile.save(q); renderPlan();
      });
    });
    Array.prototype.forEach.call(el.querySelectorAll('[data-hard]'), function (b) {
      b.addEventListener('click', function () {
        var q = MAP.profile.load();
        MAP.plan.fail(q, +b.dataset.hard);
        MAP.profile.save(q); renderPlan();
      });
    });
    Array.prototype.forEach.call(el.querySelectorAll('[data-sched]'), function (b) {
      b.addEventListener('click', function () {
        p.schedule = b.dataset.sched; p.plan = MAP.plan.build(p, { schedule: p.schedule }); MAP.profile.save(p); renderPlan();
      });
    });
  }

  /* ---------- train ---------- */
  var SKEY = 'oqab-map-session-v2';
  function sload(kind) { try { var r = localStorage.getItem(MAP.profile.key() + '::' + SKEY + (kind === 'mock' ? '-mock' : '')); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function ssave(s, kind) { try { localStorage.setItem(MAP.profile.key() + '::' + SKEY + (kind === 'mock' ? '-mock' : ''), JSON.stringify(s)); } catch (e) {} }
  function renderTrain() {
    var el = $('#app'), p = MAP.profile.load();
    var q = new URLSearchParams(location.search);
    var sess = sload();
    /* The session carries the request that built it. Without this a student who
       moved from one skill to another kept the first skill's questions, and the
       same for the sections. */
    var want = [q.get('mode') || 'mixed', q.get('skill') || '', q.get('section') || '', q.get('step') || ''].join('|');
    if (!sess || sess.done || sess.mode === 'mock' || sess.req !== want) {
      var mode = q.get('mode') || 'mixed';
      var skill = q.get('skill') || null;
      var section = q.get('section') || null;
      if (section && MAP.section(section)) {
        var sec = MAP.section(section);
        /* Build at the section's own level. At the default level every item came
           back band A, so the band filter left Intermediate with one question and
           Advanced with none at all. */
        sess = MAP.train.build(p, { mode: 'mixed', subject: null, count: 12, E: sec.start });
        sess.items = sess.items.filter(function (x) { return sec.bands.indexOf(x.item.band) >= 0; });
      } else {
        sess = MAP.train.build(p, { mode: mode, skill: skill });
      }
      sess.req = want;
      sess.i = 0; sess.answers = []; sess.done = false; sess.at = MAP.now();
      /* the plan links carry ?step=N; without it the step count was never credited */
      sess.stepN = +(q.get('step') || 0) || null;
      ssave(sess);
    }
    if (!sess.items.length) { el.innerHTML = '<section class="card"><p>No questions available for that choice yet.</p><a class="btn" href="' + MAP.ROOT + '">Back</a></section>'; return; }
    if (sess.i >= sess.items.length) { trainSummary(el, sess, p); return; }
    var entry = sess.items[sess.i], item = entry.item;
    var pas = MAP.bank.passage(item.passage_id);
    el.innerHTML = '<section class="card train"><div class="qbar"><span class="tag">Question ' + (sess.i + 1) + ' of ' + sess.items.length + '</span>' +
      '<span class="tag band">' + esc(MAP.skill(item.skill).name) + '</span></div>' + MAP.ui.bar(sess.i, sess.items.length) +
      (pas ? MAP.ui.passageBox(pas) : '') + '<p class="stem">' + esc(item.stem) + '</p>' + MAP.ui.options(item, {}) +
      '<div id="fb"></div></section>';
    var chosen = null, t0 = Date.now(), answered = false;
    Array.prototype.forEach.call(el.querySelectorAll('.opt'), function (b) {
      b.addEventListener('click', function () {
        if (answered) return;
        chosen = +b.dataset.i; answered = true;
        var correct = chosen === item.correct_index;
        Array.prototype.forEach.call(el.querySelectorAll('.opt'), function (x) {
          x.disabled = true;
          if (x.dataset.i === String(item.correct_index)) x.classList.add('correct');
          else if (x === b) x.classList.add('wrong');
        });
        $('#fb').innerHTML = '<div class="fb ' + (correct ? 'ok' : 'bad') + '"><b>' + (correct ? 'Correct' : 'Not this one') + '</b>' +
          '<p><b>Why:</b> ' + esc(item.explanation.evidence_or_rule) + '</p>' +
          (correct ? '' : '<p><b>Why that choice fails:</b> ' + esc(item.explanation.distractor_note) + '</p>') +
          '<p><b>Next time:</b> ' + esc(item.explanation.strategy) + '</p>' +
          '<div class="conf"><span>Did you feel sure?</span><button class="btn ghost" data-conf="sure">Sure</button><button class="btn ghost" data-conf="unsure">Not sure</button></div></div>';
        Array.prototype.forEach.call(el.querySelectorAll('[data-conf]'), function (cb) {
          cb.addEventListener('click', function () {
            MAP.train.record(p, item, correct, { confidence: cb.dataset.conf, mode: sess.mode, stepN: sess.stepN });
            sess.answers.push({ itemId: item.id, correct: correct, confidence: cb.dataset.conf });
            sess.i++; ssave(sess); MAP.profile.save(p); renderTrain();
          });
        });
      });
    });
  }
  function trainSummary(el, sess, p) {
    var right = sess.answers.filter(function (a) { return a.correct; }).length;
    var n = sess.items.length;
    el.innerHTML = '<section class="card"><h2>Session done</h2><p class="big-score">' + right + ' / ' + n + '</p>' +
      '<p class="muted">Every miss is saved in your mistake notebook and comes back later as a new question.</p>' +
      '<div class="row"><a class="btn" href="' + MAP.ROOT + 'train/?mode=mixed">Another session</a><a class="btn ghost" href="' + MAP.ROOT + 'plan/">Back to my plan</a></div></section>';
    if (sess.mode === 'mission' && !sess.done) { p.mission = { at: MAP.now(), right: right, n: n }; MAP.profile.save(p); }
    sess.done = true; ssave(sess);
    /* when the session was opened from a plan step and its gate is met, the step is done */
    if (sess.stepN) {
      var step = (p.plan && p.plan.steps || []).filter(function (x) { return x.n === sess.stepN; })[0];
      if (step && step.status !== 'done' && MAP.plan.gateMet(p, step)) {
        MAP.plan.complete(p, sess.stepN);
        MAP.profile.save(p);
      }
    }
  }

  /* ---------- mock ---------- */
  function renderMock() {
    var el = $('#app'), p = MAP.profile.load();
    var sess = sload('mock');
    if (!sess || sess.mode !== 'mock' || sess.done) {
      sess = MAP.mock.build(p); sess.mode = 'mock'; sess.i = 0; sess.answers = []; sess.done = false;
      ssave(sess, 'mock');
      el.innerHTML = '<section class="card"><h1>Mock checkpoint</h1>' + MAP.ui.disclaimer() +
        '<p>40 questions: 20 Reading and 20 Language Usage. No feedback until the end. About 30 minutes.</p>' +
        '<p class="muted small">Recommended every 4 weeks, and not more than once every 14 days.</p>' +
        '<button class="btn big" id="go">Start</button></section>';
      $('#go').addEventListener('click', function () { renderMock(); });
      return;
    }
    if (sess.i >= sess.items.length) {
      var rep = MAP.mock.report(sess.answers, p);
      /* keep the mock result: it belongs in the reports log, and profile.diag stays the diagnostic */
      if (rep && rep.overall) { p.reports = p.reports || []; if (!p.reports.some(function (r) { return r.at === rep.at; })) { p.reports.push({ at: rep.at, overall: rep.overall, reading: rep.reading && rep.reading.level, language: rep.language && rep.language.level, kind: 'mock' }); MAP.profile.save(p); } }
      el.innerHTML = '<section class="card"><h2>Mock result</h2>' + MAP.ui.disclaimer() +
        '<p class="big-score">' + (rep.overall || '—') + '</p>' +
        (rep.overall ? '<p>' + esc(MAP.level.line(rep.overall)) + '</p><p class="muted">Reading ' + rep.reading.level + ' · Language ' + rep.language.level +
          (rep.growth !== null ? ' · growth ' + (rep.growth >= 0 ? '+' : '') + rep.growth : '') + '</p>' : '') +
        '<div class="row"><a class="btn" href="' + MAP.ROOT + 'report/">Full report</a></div></section>';
      sess.done = true; ssave(sess, 'mock'); return;
    }
    var item = sess.items[sess.i].item;
    /* a reading question in the mock test needs its passage, the same way the
       training session shows it */
    var mpas = MAP.bank.passage(item.passage_id);
    el.innerHTML = '<section class="card mock"><div class="qbar"><span class="tag">Question ' + (sess.i + 1) + ' of 40</span></div>' + MAP.ui.bar(sess.i, 40) +
      (mpas ? MAP.ui.passageBox(mpas) : '') + '<p class="stem">' + esc(item.stem) + '</p>' + MAP.ui.options(item, {}) + '<div class="row"><button class="btn" id="next" disabled>Next</button></div></section>';
    var chosen = null, t0 = Date.now();
    Array.prototype.forEach.call(el.querySelectorAll('.opt'), function (b) {
      b.addEventListener('click', function () {
        chosen = +b.dataset.i;
        Array.prototype.forEach.call(el.querySelectorAll('.opt'), function (x) { x.classList.toggle('chosen', x === b); });
        $('#next').disabled = false;
      });
    });
    $('#next').addEventListener('click', function () {
      if (chosen === null) return;
      sess.answers.push({ itemId: item.id, subject: item.subject, skill: item.skill, difficulty: item.difficulty, correct: chosen === item.correct_index, ms: Date.now() - t0 });
      sess.i++; ssave(sess, 'mock'); renderMock();
    });
  }

  /* ---------- progress ---------- */
  function renderProgress() {
    var p = MAP.profile.load(), el = $('#app');
    var rep = p.diag;
    if (!rep) { el.innerHTML = '<section class="card"><p>Finish the diagnostic to see your progress.</p><a class="btn" href="' + MAP.ROOT + 'diagnostic/">Start</a></section>'; return; }
    el.innerHTML = '<h1>My progress</h1>' + MAP.ui.levelCard(rep) +
      '<section class="card"><h2>Mastery</h2><div class="rings">' + MAP.SKILLS.map(function (sk) {
        var st = p.skills[sk.id] || {};
        return '<div class="ringcell">' + MAP.ui.ring(st.mastery || 0) + '<span>' + esc(sk.short) + '</span><i>' + esc(MAP.mastery.label(st).text) + '</i></div>';
      }).join('') + '</div></section>' +
      '<section class="card"><h2>Mistake notebook</h2>' + (MAP.review.notebookDue(p).length ? MAP.review.notebookDue(p).map(function (n) {
        var it = MAP.bank.byId[n.itemId] || {};
        return '<p class="nb">' + esc(MAP.skill(n.skill).name) + ' · ' + esc(n.subskill || '') + '</p>';
      }).join('') : '<p class="muted">Nothing due today.</p>') + '</section>';
  }

  /* ---------- boot ---------- */
  MAP.boot = function () {
    MAP.scale.init();
    /* this file also loads on Grammar and Skill Practice, which use it only for
       the text-size helper; without the MAP mount there is nothing to render */
    if (!document.getElementById('app')) return;
    var page = document.body.getAttribute('data-page') || 'home';
    var run = function () {
      try {
        if (page === 'home') renderHome();
        else if (page === 'diagnostic') renderDiagnostic();
        else if (page === 'report') renderReport();
        else if (page === 'plan') renderPlan();
        else if (page === 'train') renderTrain();
        else if (page === 'mock') renderMock();
        else if (page === 'progress') renderProgress();
      } catch (e) {
        var el = document.getElementById('app');
        if (el) el.innerHTML = '<section class="card"><p>Something went wrong loading this page. Reload to try again.</p></section>';
        if (window.console) console.error(e);
      }
    };
    MAP.bank.init().then(run).catch(run);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', MAP.boot);
  else MAP.boot();
})();
