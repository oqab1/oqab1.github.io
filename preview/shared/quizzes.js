/* Community Quizzes - shared data layer and the seven-line quiz parser.

   Storage is Firestore (project oqab-english---staging):
     quizzes/{id}          approved quizzes, readable by everyone
     quizSubmissions/{id}  student submissions; a student creates one with
                           status 'pending', only a teacher can approve or
                           send it back. Rules live in firestore.rules.

   A quiz pasted by a student is seven lines per question:
     Q: ...
     A) ...
     B) ...
     C) ...
     D) ...
     ANSWER: B
     WHY: ...
   with one empty line between questions, 5 to 30 questions. */
(function (w) {
  'use strict';

  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var SUBJECTS = ['English', 'Math', 'Science', 'Social Studies', 'Arabic', 'Islamic Studies', 'Computer', 'Art', 'Other'];
  var GRADES = ['7', '8', '9', '10', '11', '12'];
  var MIN_Q = 5, MAX_Q = 30;

  var cache = { quizzes: [], subs: [], user: null, error: '' };
  var api = null;

  /* ---------- the seven-line parser ---------- */
  function parse(text) {
    var problems = [];
    var questions = [];
    var src = String(text || '').replace(/\r\n/g, '\n');
    if (!src.trim()) return { questions: [], problems: [{ line: 1, msg: 'Paste your quiz here.' }] };
    var lines = src.split('\n');
    var block = [], blockStart = 1;

    function closeBlock() {
      if (!block.length) return;
      var q = checkBlock(block, blockStart, problems);
      if (q) questions.push(q);
      block = [];
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line.trim()) { closeBlock(); blockStart = i + 2; continue; }
      if (!block.length) blockStart = i + 1;
      block.push({ n: i + 1, t: line.trim() });
    }
    closeBlock();
    return { questions: questions, problems: problems };
  }

  function checkBlock(block, startLine, problems) {
    var want = ['Q:', 'A)', 'B)', 'C)', 'D)', 'ANSWER:', 'WHY:'];
    var before = problems.length; /* only problems found in THIS block reject it, not ones left by an earlier block */
    if (block.length !== 7) {
      problems.push({ line: startLine, msg: 'each question is exactly seven lines: Q:, A), B), C), D), ANSWER:, WHY: (this one has ' + block.length + ')' });
      return null;
    }
    for (var i = 0; i < 7; i++) {
      if (block[i].t.indexOf(want[i]) !== 0) {
        problems.push({ line: block[i].n, msg: 'expected a line starting with ' + want[i] });
        return null;
      }
    }
    var q = block[0].t.slice(2).trim();
    var opts = [1, 2, 3, 4].map(function (k) { return block[k].t.slice(2).trim(); });
    var ans = block[5].t.slice(7).trim().toUpperCase();
    var why = block[6].t.slice(4).trim();
    if (!q) problems.push({ line: block[0].n, msg: 'the question is empty' });
    if (opts.some(function (o) { return !o; })) problems.push({ line: block[1].n, msg: 'one of the four options is empty' });
    if (['A', 'B', 'C', 'D'].indexOf(ans) < 0) problems.push({ line: block[5].n, msg: 'ANSWER: must be A, B, C or D' });
    if (!why) problems.push({ line: block[6].n, msg: 'WHY: needs one short sentence' });
    var seen = {}, dup = false;
    opts.forEach(function (o) { var k = o.toLowerCase(); if (seen[k]) dup = true; seen[k] = 1; });
    if (dup) problems.push({ line: block[1].n, msg: 'two options are the same' });
    if (problems.length > before) return null;
    return { q: q, opts: opts, ans: ['A', 'B', 'C', 'D'].indexOf(ans), why: why, line: block[0].n };
  }

  /* The right answer is never the longest option. Reported as a warning, not a
     block, so a student can still submit and the reviewer sees it. */
  function lengthWarnings(questions) {
    return questions.filter(function (q) {
      var longest = Math.max.apply(null, q.opts.map(function (o) { return o.length; }));
      return q.opts[q.ans].length === longest && q.opts.filter(function (o) { return o.length === longest; }).length === 1;
    }).map(function (q) { return { line: q.line, msg: 'the right answer is the longest option' }; });
  }

  /* ---------- firebase ---------- */
  function load() {
    if (api) return Promise.resolve(api);
    var cfg = w.OQ_FIREBASE_CONFIG;
    if (!cfg) return Promise.reject(new Error('Firebase config is missing.'));
    return Promise.all([
      import(SDK + 'firebase-app.js'),
      import(SDK + 'firebase-auth.js'),
      import(SDK + 'firebase-firestore.js')
    ]).then(function (m) {
      var appMod = m[0], authMod = m[1], dbMod = m[2];
      var app = appMod.getApps && appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(cfg);
      api = { authMod: authMod, dbMod: dbMod, auth: authMod.getAuth(app), db: dbMod.getFirestore(app) };
      return api;
    });
  }

  function currentUser() {
    return load().then(function (a) {
      return new Promise(function (res) {
        var stop = a.authMod.onAuthStateChanged(a.auth, function (u) { stop(); res(u); }, function () { res(null); });
      });
    });
  }

  /* One definition of "teacher" for the whole site. /shared/teacher.js (the
     console) accepts the custom claim, or an active teachers/{uid} document.
     This is the same two checks, so the review page and the console can never
     disagree about who a teacher is. */
  function teacherCheck(a, u) {
    var claimed = (u && u.getIdTokenResult) ? u.getIdTokenResult().then(function (tok) {
      return !!(tok && tok.claims && tok.claims.teacher === true);
    }).catch(function () { return false; }) : Promise.resolve(false);
    return claimed.then(function (isClaimed) {
      if (isClaimed) return true;
      return a.dbMod.getDoc(a.dbMod.doc(a.db, 'teachers', u.uid)).then(function (snap) {
        return !!(snap.exists() && snap.data() && snap.data().active === true);
      }).catch(function () { return false; });
    });
  }

  function readQuizzes() {
    return load().then(function (a) {
      var q = a.dbMod.query(a.dbMod.collection(a.db, 'quizzes'), a.dbMod.orderBy('approvedAt', 'desc'), a.dbMod.limit(200));
      return a.dbMod.getDocs(q).then(function (snap) {
        cache.quizzes = snap.docs.map(function (d) { var o = d.data(); o.id = d.id; return o; });
        return cache.quizzes;
      });
    });
  }

  function readSubs() {
    return load().then(function (a) {
      var q = a.dbMod.query(a.dbMod.collection(a.db, 'quizSubmissions'), a.dbMod.orderBy('submittedAt', 'desc'), a.dbMod.limit(200));
      return a.dbMod.getDocs(q).then(function (snap) {
        cache.subs = snap.docs.map(function (d) { var o = d.data(); o.id = d.id; return o; });
        return cache.subs;
      });
    });
  }

  function quiet(p) { return p.catch(function () { return null; }); }

  function refresh() {
    var jobs = [quiet(readQuizzes())];
    if (cache.user && (cache.user.teacher === true || cache.user.role === 'teacher')) jobs.push(quiet(readSubs()));
    return Promise.all(jobs);
  }

  var loaded = false;
  var chain = load()
    .then(currentUser)
    .then(function (u) {
      if (!u) return null;
      return load().then(function (a) {
        return a.dbMod.getDoc(a.dbMod.doc(a.db, 'users', u.uid)).then(function (snap) {
          var d = snap.exists() ? snap.data() : {};
          cache.user = {
            uid: u.uid,
            role: d.role === 'teacher' ? 'teacher' : 'student',
            displayName: d.displayName || '',
            code: d.code || '',
            classId: d.classId || ''
          };
        }).catch(function () { cache.user = { uid: u.uid, role: 'student', displayName: '', code: '', classId: '' }; })
          .then(function () { return teacherCheck(a, u); })
          .then(function (isT) {
            if (cache.user) { cache.user.teacher = isT; cache.user.role = isT ? 'teacher' : 'student'; }
          });
      });
    })
    .then(function () { return refresh(); })
    .then(function () { loaded = true; })
    .catch(function (e) { cache.error = (e && e.message) || 'Could not load the quizzes.'; });

  /* If the data service never answers, say so instead of showing a page that
     looks empty: eight seconds, then the pages show the error state. */
  var ready = Promise.race([chain, new Promise(function (res) {
    setTimeout(function () {
      if (!loaded) cache.error = cache.error || 'The data service did not answer.';
      res();
    }, 8000);
  })]);

  function fail(code, msg) { var e = new Error(msg); e.code = code; return e; }

  /* ---------- public API ---------- */
  var OQZ = {
    SUBJECTS: SUBJECTS,
    GRADES: GRADES,
    MIN_Q: MIN_Q,
    MAX_Q: MAX_Q,
    parse: parse,
    lengthWarnings: lengthWarnings,
    ready: ready,
    error: function () { return cache.error; },
    user: function () { return cache.user; },
    isTeacher: function () { return !!(cache.user && (cache.user.teacher === true || cache.user.role === 'teacher')); },
    approved: function () { return cache.quizzes.slice(); },
    submissions: function () { return cache.subs.slice(); },
    pending: function () { return cache.subs.filter(function (s) { return s.status === 'pending'; }); },
    get: function (id) { return cache.quizzes.filter(function (q) { return q.id === id; })[0] || null; },
    refresh: refresh,
    /* after a sign-in on another page element, re-read who is signed in */
    refreshUser: function () {
      return load().then(currentUser).then(function (u) {
        if (!u) { cache.user = null; return null; }
        return load().then(function (a) {
          return a.dbMod.getDoc(a.dbMod.doc(a.db, 'users', u.uid)).then(function (snap) {
            var d = snap.exists() ? snap.data() : {};
            cache.user = { uid: u.uid, role: d.role === 'teacher' ? 'teacher' : 'student', displayName: d.displayName || '', code: d.code || '', classId: d.classId || '' };
            return teacherCheck(a, u).then(function (isT) {
              cache.user.teacher = isT; cache.user.role = isT ? 'teacher' : 'student';
              return cache.user;
            });
          });
        });
      });
    },

    submit: function (sub) {
      if (!cache.user) return Promise.reject(fail('auth', 'Sign in with your student code first, then send the quiz.'));
      var rec = {
        uid: cache.user.uid,
        title: sub.title,
        subject: sub.subject,
        grade: String(sub.grade),
        firstName: sub.firstName,
        className: sub.className,
        displayName: sub.firstName + ' \u00b7 ' + sub.className,
        text: sub.text,
        count: sub.questions.length,
        questions: sub.questions,
        status: 'pending',
        submittedAt: new Date().toISOString()
      };
      return load().then(function (a) {
        return a.dbMod.addDoc(a.dbMod.collection(a.db, 'quizSubmissions'), rec);
      }).then(function (ref) { rec.id = ref.id; return rec; });
    },

    approve: function (id) {
      var s = cache.subs.filter(function (x) { return x.id === id; })[0];
      if (!s) return Promise.reject(fail('missing', 'That submission is not loaded any more. Reload the page.'));
      var approvedAt = new Date().toISOString();
      return load().then(function (a) {
        var dbMod = a.dbMod, db = a.db;
        var subRef = dbMod.doc(db, 'quizSubmissions', id);
        var quizRef = dbMod.doc(dbMod.collection(db, 'quizzes'));
        var quiz = {
          sourceId: s.id,
          /* no uid, no name, no class: a quiz may be public, a student may not */
          title: s.title,
          subject: s.subject,
          grade: String(s.grade),
          count: s.count,
          questions: (s.questions && s.questions.length ? s.questions : parse(s.text).questions),
          approvedAt: approvedAt
        };
        /* One transaction: a submission can be approved exactly once, so a second
           click (or two tabs) cannot publish the same quiz twice. */
        return dbMod.runTransaction(db, function (tx) {
          return tx.get(subRef).then(function (snap) {
            if (!snap.exists()) throw fail('missing', 'That submission is gone.');
            if (snap.data().status !== 'pending') throw fail('done', 'That quiz was already decided.');
            tx.set(quizRef, quiz);
            tx.update(subRef, { status: 'approved', decidedAt: approvedAt, quizId: quizRef.id });
            return quizRef.id;
          });
        });
      }).then(refresh);
    },

    reject: function (id, note) {
      return load().then(function (a) {
        return a.dbMod.updateDoc(a.dbMod.doc(a.db, 'quizSubmissions', id), {
          status: 'rejected', decidedAt: new Date().toISOString(), note: note || ''
        });
      }).then(refresh);
    }
  };
  w.OQZ = OQZ;
})(window);
