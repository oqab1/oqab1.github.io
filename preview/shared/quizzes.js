/* Student Quizzes - shared data layer and the seven-line quiz parser.

   Storage is Firestore, in whichever project firebase-config.js names:
     quizzes/{id}          public quiz bodies, readable by everyone. A body
                           carries content only: no uid, no name, no class, no
                           email, no ownerUid - the rules refuse those fields.
     quizOwners/{id}       {ownerUid, visibility, createdAt}: who owns a quiz
                           and whether it is public, private or a draft. A body
                           with no owner record is refused.
     quizPrivate/{id}      the body of a private quiz or a draft; its owner
                           reads it, nobody else.
     quizSubmissions/{id}  the older submission flow; kept for anything still
                           using it, never used to create ownership.

   Publishing is the account's own client: one batched write of the owner
   record and the body, with no teacher in the path.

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

  var cache = { quizzes: [], mine: [], subs: [], user: null, error: '' };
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
      /* Pick the DEFAULT app explicitly. getApp() throws (or hands back the
         wrong app) when another module on the same page has already registered
         a NAMED app, which is exactly what the teacher console does - that
         mismatch is the intermittent "reading 'INTERNAL'" crash. */
      var def = (appMod.getApps ? appMod.getApps() : []).filter(function (a) { return a.name === '[DEFAULT]'; })[0];
      var app = def || appMod.initializeApp(cfg);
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
        /* Two field names in use for the same thing: the deployed records say
           isTeacher, the older ones say active. Either one, and nothing else,
           makes a teacher. */
        if (!snap.exists() || !snap.data()) return false;
        var d = snap.data();
        return d.active === true || d.isTeacher === true;
      }).catch(function () { return false; });
    });
  }

  /* A quiz body may carry content and nothing about a person. */
  var PRIVATE_FIELDS = ['uid', 'ownerUid', 'displayName', 'firstName', 'className', 'email', 'name', 'teacherUid'];
  function contentOnly(src, extra) {
    var out = {};
    var put = function (k, v) {
      if (PRIVATE_FIELDS.indexOf(k) >= 0) return;
      /* Firestore refuses a whole batch over one undefined field, so a field the
         source does not have is simply not written. This is why a duplicate of a
         quiz with no level failed: the copy carried level: undefined. */
      if (v === undefined || v === null) return;
      if (typeof v === 'function') return;
      out[k] = v;
    };
    Object.keys(src || {}).forEach(function (k) { put(k, src[k]); });
    if (extra) Object.keys(extra).forEach(function (k) { put(k, extra[k]); });
    return out;
  }

  /* Review state of a public quiz. A body written before review existed carries
     no status and was already in the library, so it counts as approved; only a
     body that says pending or rejected is held back. The library shows approved
     bodies only, which is what makes an approval mean something. */
  function reviewState(o) {
    var s = o && o.status;
    if (s === 'approved' || s === 'pending' || s === 'rejected') return s;
    if (s === 'private' || s === 'draft') return s;
    return 'approved';
  }

  function readQuizzes() {
    return load().then(function (a) {
      /* No orderBy: a body without approvedAt was invisible to an ordered
         query, so seven public quizzes existed and could never appear. Read them
         all and sort here, newest first, using whatever date the body carries. */
      var q = a.dbMod.query(a.dbMod.collection(a.db, 'quizzes'), a.dbMod.limit(500));
      return a.dbMod.getDocs(q).then(function (snap) {
        cache.quizzes = snap.docs.map(function (d) { var o = d.data(); o.id = d.id; return o; });
        var when = function (o) {
          var v = o.approvedAt || o.publishedAt || o.createdAt || 0;
          var t = (typeof v === 'string') ? Date.parse(v) : Number(v);
          return isFinite(t) ? t : 0;
        };
        cache.quizzes.sort(function (x, y) { return when(y) - when(x); });
        return cache.quizzes;
      });
    });
  }

  /* The quizzes this account owns. A public body is already in the public read;
     a private body or a draft comes from quizPrivate, which only its owner may
     read. Nothing here is ever shown to another account. */
  function readMine() {
    /* A page that asks for the list before the account layer has restored the
       session used to get an empty list and keep it - My Quizzes then said "No
       quizzes in your account yet" for a student who has three. Ask who is
       signed in first, and only give up when there really is nobody. */
    if (!cache.user) {
      /* The account layer may not have restored the session yet, so ask again a
         few times before deciding this account owns nothing: giving up on the
         first look is how My Quizzes came up empty right after a page load. */
      var tries = 0;
      var waitUser = function () {
        return whoami().then(function (u) {
          if (u) return u;
          if (++tries >= 6) return null;
          return new Promise(function (r) { setTimeout(r, 400); }).then(waitUser);
        });
      };
      return waitUser().then(function (u) {
        if (!u) { cache.mine = []; return []; }
        return readMine();
      });
    }
    return load().then(function (a) {
      var dbMod = a.dbMod, db = a.db;
      var q = dbMod.query(dbMod.collection(db, 'quizOwners'), dbMod.where('ownerUid', '==', cache.user.uid), dbMod.limit(200));
      return dbMod.getDocs(q).then(function (snap) {
        var own = snap.docs.map(function (d) { var o = d.data() || {}; o.id = d.id; return o; });
        var jobs = own.map(function (o) {
          var vis = o.visibility === 'public' ? 'public' : (o.visibility === 'draft' ? 'draft' : 'private');
          if (vis === 'public') {
            var pub = cache.quizzes.filter(function (x) { return x.id === o.id; })[0];
            /* The review state lives on the BODY's status, and a public quiz
               waiting for review keeps its body in quizPrivate. So a public quiz
               that is not in the library yet is read from there; without this it
               came back with no status and showed as approved. */
            if (pub) return Promise.resolve(Object.assign({}, pub, { id: o.id, visibility: 'public' }));
            return dbMod.getDoc(dbMod.doc(db, 'quizPrivate', o.id)).then(function (s2) {
              var body = s2.exists() ? s2.data() : {};
              return Object.assign({}, body, { id: o.id, visibility: 'public' });
            }).catch(function () { return { id: o.id, visibility: 'public' }; });
          }
          return dbMod.getDoc(dbMod.doc(db, 'quizPrivate', o.id)).then(function (s) {
            var body = s.exists() ? s.data() : {};
            return Object.assign({}, body, { id: o.id, visibility: vis });
          }).catch(function () { return { id: o.id, visibility: vis, unavailable: true }; });
        });
        return Promise.all(jobs).then(function (list) { cache.mine = list; return cache.mine; });
      }).catch(function () { cache.mine = []; return cache.mine; });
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

  /* Who is signed in, right now.
     The cached user is filled when this module first loads, which can be before
     the account layer finishes signing in - that is exactly how a signed-in
     student got "Sign in first" from the publish button. So every write asks the
     live auth state when the cache is empty, instead of trusting it. */
  function whoami() {
    if (cache.user) return Promise.resolve(cache.user);
    return load().then(currentUser).then(function (u) {
      if (!u) return null;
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
    }).catch(function () { return null; });
  }

  /* A long random id for a new quiz: not derived from the title, not guessable,
     so nobody can squat the id of a quiz that does not exist yet. */
  function newId() {
    var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    var out = '';
    try {
      var buf = new Uint8Array(32);
      (window.crypto || window.msCrypto).getRandomValues(buf);
      for (var i = 0; i < 32; i++) out += chars[buf[i] % chars.length];
    } catch (e) {
      for (var j = 0; j < 32; j++) out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  function quiet(p) { return p.catch(function () { return null; }); }

  function refresh() {
    var jobs = [quiet(readQuizzes()), quiet(readMine())];
    if (cache.user && (cache.user.teacher === true || cache.user.role === 'teacher')) jobs.push(quiet(readSubs()));
    /* A late answer clears the "did not answer" message: the data is here now,
       and a page that keeps the old error on screen is lying about the state. */
    return Promise.all(jobs).then(function (r) { loaded = true; cache.error = ''; return r; },
      function (e) { return r; });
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
    .then(function () { loaded = true; cache.error = ''; })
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


  /* ---------- quizzes made on this device, moved into the account ----------
     A student can make a quiz without signing in; it lives in this browser's
     library. The moment they sign in it should be in their account, openable
     from another device - without ever landing in somebody else's account.

     The rules this follows, because each one fails differently:
       * one quiz at a time, and a quiz is either adopted whole or not at all:
         the stamp on the draft is written only after the account has taken it;
       * a draft is adopted once. The draft carries adoptedBy (the uid that took
         it) and adoptedId (the account quiz), so a second sign-in is a no-op;
       * a draft that already carries a different uid is never adopted by anyone
         else - these are shared school laptops;
       * a quiz the account already has - same id, or same content - is not
         copied again, it is just stamped;
       * the whole library is copied to oqg.games.backup.v1 once, before the
         first adoption on this browser. */
  var DEVICE_KEY = 'oqg.games.v1', DEVICE_BACKUP = 'oqg.games.backup.v1';

  function deviceLibrary() {
    try { var a = JSON.parse(localStorage.getItem(DEVICE_KEY) || '[]'); return Array.isArray(a) ? a : []; }
    catch (e) { return []; }
  }
  function saveDeviceLibrary(a) { try { localStorage.setItem(DEVICE_KEY, JSON.stringify(a)); } catch (e) {} }
  function contentKey(g) {
    var s = String((g && g.title) || '') + '\u0001' + (g && g.qs ? g.qs.map(function (q) {
      return String(q.q || q.prompt || '') + '|' + (q.c || q.opts || []).join('|') + '|' + (q.a != null ? q.a : q.ans);
    }).join('\u0002') : '');
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return 'c' + h.toString(36);
  }

  function adoptDevice() {
    return whoami().then(function (me) {
      if (!me) return { adopted: 0, skipped: 0, reason: 'signed out' };
      var lib = deviceLibrary();
      if (!lib.length) return { adopted: 0, skipped: 0, reason: 'no quizzes on this device' };
      /* Adoption is the sign-in promise - the quizzes you made before signing in
         are in your account now - so it runs ONCE per account on this browser.
         After that, a draft goes to the account only when its own Save to my
         account is pressed. Without this, opening My Quizzes swept every draft
         into the account and one Save looked like it saved everything. */
      var MARK = 'oqab.adopted.' + me.uid;
      try { if (localStorage.getItem(MARK) === '1') return { adopted: 0, skipped: 0, reason: 'already adopted once on this browser' }; } catch (e) {}
      try { localStorage.setItem(MARK, '1'); } catch (e) {}
      try { if (!localStorage.getItem(DEVICE_BACKUP)) localStorage.setItem(DEVICE_BACKUP, JSON.stringify(lib)); } catch (e) {}
      return load().then(function () { return refresh(); }).then(function () {
        /* The owned list is what says whether this draft is already in the
           account. If it has not arrived yet, an empty list reads as "nothing is
           known" and the same draft is published a second time - so wait for it. */
        return (cache.mine && cache.mine.length) ? null : readMine();
      }).then(function () {
        var known = {};
        (cache.mine || []).forEach(function (q) {
          if (!q) return;
          if (q.id) known['id:' + q.id] = 1;
          known[contentKey(q)] = 1;
        });
        var out = { adopted: 0, skipped: 0, failed: 0, stopped: '' };
        function step(i) {
          if (i >= lib.length) return out;
          var g = lib[i];
          if (!g || !Array.isArray(g.qs) || !g.qs.length) return step(i + 1);
          /* Only quizzes a person made here. The engine's own built-in sets are
             in the same library and are not the student's work. */
          if (g.madeHere !== true) { out.skipped++; return step(i + 1); }
          if (g.adoptedBy && g.adoptedBy !== me.uid) { out.skipped++; return step(i + 1); }
          if (g.adoptedBy === me.uid) { out.skipped++; return step(i + 1); }
          /* A second tab, or a reload while the first adoption is still in the
             air, must not publish the same draft twice. The claim is written
             before the publish and released if the publish fails. */
          if (g.adopting === me.uid && (Date.now() - (g.adoptingAt || 0)) < 300000) { out.skipped++; return step(i + 1); }
          g.adopting = me.uid; g.adoptingAt = Date.now(); saveDeviceLibrary(lib);
          if ((g.id && known['id:' + g.id]) || known[contentKey(g)]) {
            g.adoptedBy = me.uid; saveDeviceLibrary(lib); out.skipped++; return step(i + 1);
          }
          return OQZ.publish({
            title: g.title || 'My quiz', subject: g.subject || '', grade: g.grade || '', level: g.level || '',
            count: g.qs.length,
            questions: g.qs.map(function (q) {
              return { q: q.q || q.prompt || '', opts: q.c || q.opts || [],
                       ans: (q.a != null ? q.a : (q.ans != null ? q.ans : 0)), why: q.w || q.why || '' };
            })
          }, 'private').then(function (acctId) {
            g.adoptedBy = me.uid; g.adoptedId = acctId; delete g.adopting; delete g.adoptingAt; saveDeviceLibrary(lib);
            if (acctId) known['id:' + acctId] = 1;
            known[contentKey(g)] = 1;
            out.adopted++; return step(i + 1);
          }, function (e) {
            /* all or nothing per quiz: nothing was stamped, and the rest are left
               alone so the next attempt starts from the same place */
            delete g.adopting; delete g.adoptingAt; saveDeviceLibrary(lib);
            out.failed++; out.stopped = (e && (e.code || e.message)) || 'the account refused it';
            return out;
          });
        }
        return step(0);
      });
    });
  }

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
    /* The live session, not the value cached at load: a page opened from a link
       can load before the account layer has signed in. */
    whoami: whoami,
    isTeacher: function () { return !!(cache.user && (cache.user.teacher === true || cache.user.role === 'teacher')); },
    /* The Community Quizzes list: approved bodies only. A body written before
       review existed carries no status and stays, so the library keeps what it
       already had and only new submissions wait. */
    approved: function () {
      return cache.quizzes.filter(function (q) { return reviewState(q) === 'approved'; });
    },
    submissions: function () { return cache.subs.slice(); },
    pending: function () { return cache.subs.filter(function (s) { return s.status === 'pending'; }); },
    /* A private quiz is reachable by id for its owner only, because cache.mine
       only ever holds what this account owns. */
    get: function (id) {
      return cache.quizzes.filter(function (q) { return q.id === id; })[0] ||
        cache.mine.filter(function (q) { return q.id === id; })[0] || null;
    },
    mine: function () { return cache.mine.slice(); },
    adoptDevice: adoptDevice,
    refresh: refresh,
    /* the loaded modular handle, for a page that needs the same session */
    api: function () { return load(); },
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

    /* A quiz a signed-in user saves is published at once - no review queue.
       The owner keeps the right to delete it, and a report path still records
       what was published and by whom so offending content can be found. */
    submit: function (sub) {
      if (!cache.user) return Promise.reject(fail('auth', 'Sign in with your student code first, then send the quiz.'));
      var self = this;
      var body = {
        title: sub.title, subject: sub.subject, grade: String(sub.grade),
        count: sub.questions.length, questions: sub.questions
      };
      return self.publish(body, 'public').then(function (id) {
        var rec = {
          uid: cache.user.uid, title: sub.title, subject: sub.subject, grade: String(sub.grade),
          firstName: sub.firstName, className: sub.className, displayName: sub.firstName + ' \u00b7 ' + sub.className,
          text: sub.text, count: sub.questions.length, questions: sub.questions,
          status: 'published', quizId: id, submittedAt: new Date().toISOString()
        };
        return load().then(function (a) {
          return a.dbMod.addDoc(a.dbMod.collection(a.db, 'quizSubmissions'), rec);
        }).then(function (ref) { rec.id = ref.id; return rec; });
      });
    },

    submitPending: function (sub) {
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
        /* The legacy submission flow may still publish a body, but it never
           creates ownership: an owner record is written only by the account
           that owns the quiz. */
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

    /* The queue the admin panel reads: bodies waiting for review live in
       quizPrivate, so this is a list of the owner's private documents with
       status 'pending'. The rules let an admin list them and let an author read
       only their own by id. */
    pendingReview: function () {
      return load().then(function (a) {
        var dbMod = a.dbMod, db = a.db;
        var q = dbMod.query(dbMod.collection(db, 'quizPrivate'), dbMod.limit(200));
        return dbMod.getDocs(q).then(function (snap) {
          return snap.docs.map(function (d) { var o = d.data() || {}; o.id = d.id; return o; })
            .filter(function (o) { return o.status === 'pending'; });
        });
      });
    },

    reviewState: function (o) { return reviewState(o); },

    /* The public library: approved bodies only. A body written before review
       existed has no status and counts as approved, so the library keeps what it
       already had and only new submissions wait. */
    community: function () {
      return (cache.quizzes || []).filter(function (q) { return reviewState(q) === 'approved'; });
    },

    /* ---------- review ----------
       Approve or reject a public quiz. The rules, not this function, decide who
       may call it: a normal account writing status 'approved' is refused there.
       A rejection carries the reason the author will read. */
    review: function (id, decision, reason) {
      var d = decision === 'approve' ? 'approved' : (decision === 'reject' ? 'rejected' : '');
      if (!d) return Promise.reject(fail('bad', 'Say approve or reject.'));
      return whoami().then(function (me) {
        if (!me) throw fail('auth', 'Sign in first.');
        return load().then(function (a) {
          var dbMod = a.dbMod, db = a.db;
          var pubRef = dbMod.doc(db, 'quizzes', id);
          var privRef = dbMod.doc(db, 'quizPrivate', id);
          var now = new Date().toISOString();
          var batch = dbMod.writeBatch(db);
          if (d === 'approved') {
            /* One batch: the body appears in the library and leaves the private
               copy together, so it is never in neither place. */
            return dbMod.getDoc(privRef).then(function (snap) {
              if (!snap.exists()) throw fail('missing', 'That quiz body is not waiting for review any more.');
              var body = snap.data() || {};
              body.status = 'approved'; body.approvedAt = now; body.decidedAt = now; body.decidedBy = me.uid;
              batch.set(pubRef, body);
              batch.delete(privRef);
              return batch.commit();
            });
          }
          batch.set(privRef, { status: 'rejected', reason: String(reason || '').slice(0, 500), decidedAt: now, decidedBy: me.uid }, { merge: true });
          return batch.commit();
        });
      }).then(function () { return refresh(); });
    },

    /* ---------- the account's own quizzes ----------
       Every write here is one batch, so there is never an owner record without a
       body or a body without an owner. The owner record carries ownerUid from
       the signed-in account, never from a field a page supplied. */
    publish: function (quiz, visibility) {
      return whoami().then(function (me) {
        if (!me) throw fail('auth', 'Sign in first, then save the quiz to your account.');
        var vis = visibility === 'private' ? 'private' : (visibility === 'draft' ? 'draft' : 'public');
        var wanted = String((quiz && quiz.id) || '').replace(/[^A-Za-z0-9_-]/g, '');
        /* A public quiz goes up as PENDING and the app never writes approvedAt:
           approval is the admin's, so a body the app wrote cannot claim it. A
           private or draft body says so in its own status and is never listed. */
        var body = contentOnly(quiz, { contentVersion: 1, visibility: vis, status: (vis === 'public' ? 'pending' : vis) });
        return load().then(function (a) {
          var dbMod = a.dbMod, db = a.db;
          var quizRef = dbMod.doc(db, 'quizzes', wanted || newId());
          var ownerRef = dbMod.doc(db, 'quizOwners', quizRef.id);
          var privRef = dbMod.doc(db, 'quizPrivate', quizRef.id);
          var owner = { ownerUid: me.uid, visibility: vis, createdAt: new Date().toISOString() };
          /* ONE batch for every visibility. The rules now accept a public body
             whose owner record is written in the same commit (getAfter), and
             refuse an owner record whose body does not exist after that commit,
             so an ordered two-commit path would fail at its first write. */
          /* A public quiz waits in the owner's own private document until an
             admin approves it: nothing the app writes reaches the public
             collection, so nothing can publish itself. Approval moves the body
             across (see review()). */
          var batch = dbMod.writeBatch(db);
          batch.set(ownerRef, owner);
          batch.set(privRef, body);
          return batch.commit().then(function () { return quizRef.id; });
        });
      }).then(function (id) { return refresh().then(function () { return id; }); });
    },

    /* SWITCHED OFF deliberately.
       It was written to clear an owner record with no body, but it decided a
       body was missing by looking only in the public collection, so a PRIVATE
       quiz - whose body lives in quizPrivate - looked empty and had its owner
       record deleted. That is a quiz disappearing from the account, which is
       far worse than the phantom row it was cleaning up. It stays off until it
       is proven with a private quiz, a public quiz and a draft, each surviving
       two reloads, and until it checks both homes and never deletes on a failed
       read. */
    sweepOrphans: function () { return Promise.resolve(0); },

    /* Editing keeps the id, so every link already shared keeps working. */
    update: function (id, quiz, visibility) {
      return whoami().then(function (me) {
        if (!me) throw fail('auth', 'Sign in first.');
        var find = function () { return cache.mine.filter(function (q) { return q.id === id; })[0]; };
        /* The list of owned quizzes arrives after the module loads, so a save
           that came in early must wait for it rather than refuse. */
        return (find() ? Promise.resolve() : readMine()).then(function () {
        var cur = find();
        if (!cur) throw fail('missing', 'That quiz is not in your account.');
        var vis = visibility || cur.visibility || 'private';
        /* Any edit to a public quiz goes back to review: the approved text is
           not what would then be published. The body is written whole, so the
           old approvedAt does not survive an edit either. */
        var body = contentOnly(quiz || cur, { contentVersion: 1, visibility: vis, status: (vis === 'public' ? 'pending' : vis) });
        return load().then(function (a) {
          var dbMod = a.dbMod, db = a.db;
          var quizRef = dbMod.doc(db, 'quizzes', id);
          var privRef = dbMod.doc(db, 'quizPrivate', id);
          var ownerRef = dbMod.doc(db, 'quizOwners', id);
          var owner = { ownerUid: me.uid, visibility: vis, createdAt: cur.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
          /* One batch: the owner record and the body's new home move together,
             which is what the rules require of both, in either direction. */
          /* An edit to a public quiz goes back for review: the body leaves the
             public collection and waits in the owner's private copy again. */
          var batch = dbMod.writeBatch(db);
          batch.set(ownerRef, owner, { merge: true });
          batch.set(privRef, body);
          if (cur.visibility === 'public' || vis === 'public') batch.delete(quizRef);
          return batch.commit();
        });
        });
      }).then(refresh);
    },

    /* A copy is a NEW private draft owned by the same account: new random id,
       original untouched, title says it is a copy. Same private save as the main
       path, so the owner record and the body land together. */
    duplicate: function (id) {
      return whoami().then(function (me) {
        if (!me) throw fail('auth', 'Sign in first.');
        var src = cache.mine.filter(function (q) { return q.id === id; })[0];
        if (!src) throw fail('missing', 'That quiz is not in your account.');
        var qs = (src.questions || src.qs || []).map(function (q) {
          var out = { q: q.q || q.text || '', opts: q.opts || q.options || [], ans: (typeof q.ans === 'number' ? q.ans : (q.answer || 0)), why: q.why || q.explain || '' };
          Object.keys(out).forEach(function (k) { if (out[k] === undefined || out[k] === null) delete out[k]; });
          return out;
        });
        if (!qs.length) throw fail('empty', 'That quiz has no questions to copy.');
        return OQZ.publish({
          title: String((src.title || 'Quiz') + ' (copy)').slice(0, 70),
          subject: src.subject, grade: src.grade, level: src.level,
          count: qs.length, questions: qs
        }, 'draft');
      });
    },

    /* Public <-> private <-> draft: the body moves and the owner record says
       where it now lives, in one batch. */
    setVisibility: function (id, visibility) {
      var vis = visibility === 'public' ? 'public' : (visibility === 'draft' ? 'draft' : 'private');
      var cur = cache.mine.filter(function (q) { return q.id === id; })[0];
      if (!cur) return Promise.reject(fail('missing', 'That quiz is not in your account.'));
      return OQZ.update(id, cur, vis);
    },

    /* A teacher's delete works on somebody else's quiz, so it cannot go through
       the owner check remove() makes. The rules decide whether this is allowed;
       the page only offers it to a teacher. */
    adminRemove: function (id) {
      return whoami().then(function (me) {
        if (!me || !me.teacher) throw fail('auth', 'Only the teacher can remove a published quiz.');
        return load().then(function (a) {
          var dbMod = a.dbMod, db = a.db;
          var batch = dbMod.writeBatch(db);
          batch.delete(dbMod.doc(db, 'quizzes', id));
          batch.delete(dbMod.doc(db, 'quizPrivate', id));
          batch.delete(dbMod.doc(db, 'quizOwners', id));
          return batch.commit();
        });
      }).then(refresh);
    },

    remove: function (id) {
      return whoami().then(function (me) {
      if (!me) throw fail('auth', 'Sign in first.');
      var cur = cache.mine.filter(function (q) { return q.id === id; })[0];
      if (!cur) return Promise.reject(fail('missing', 'That quiz is not in your account.'));
      return load().then(function (a) {
        var dbMod = a.dbMod, db = a.db;
        var batch = dbMod.writeBatch(db);
        batch.delete(dbMod.doc(db, 'quizzes', id));
        batch.delete(dbMod.doc(db, 'quizPrivate', id));
        batch.delete(dbMod.doc(db, 'quizOwners', id));
        return batch.commit();
      });
      }).then(refresh);
    },

    /* Why a quiz cannot be edited here: no owner record at all (setup), or one
       that names somebody else (permission). The rules cannot tell those apart,
       so the page has to. */
    ownershipOf: function (id) {
      return whoami().then(function () { return load(); }).then(function (a) {
        return a.dbMod.getDoc(a.dbMod.doc(a.db, 'quizOwners', id)).then(function (snap) {
          if (!snap.exists()) return { state: 'none' };
          var d = snap.data() || {};
          if (!cache.user || d.ownerUid !== cache.user.uid) return { state: 'other' };
          return { state: 'mine', visibility: d.visibility || 'private' };
        }).catch(function () { return { state: 'unknown' }; });
      });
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
