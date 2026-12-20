/* One teacher sign-in for the whole site.
   The page only ever shows or hides things; the real gate is firestore.rules,
   which re-checks the teacher role on every read and write.

   Public surface:
     OQTeacher.ready()        -> Promise<state>
     OQTeacher.state          -> {signedIn, isTeacher, email, uid, name}
     OQTeacher.onChange(fn)   -> unsubscribe
     OQTeacher.signIn(email, password)
     OQTeacher.signOut()
     OQTeacher.audit(action, target, detail)
     OQTeacher.db()           -> Firestore instance
*/
(function () {
  var VERSION = 'v1.0 - 12 Dec 2026';
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var IDLE_MS = 60 * 60 * 1000;         // one hour of no activity ends teacher mode
  var IDLE_KEY = 'oq_teacher_last_seen';

  var state = { signedIn: false, isTeacher: false, email: '', uid: '', name: '', ready: false, error: '' };
  var listeners = [];
  var auth = null, db = null, mods = null;

  function emit() {
    listeners.forEach(function (fn) { try { fn(state); } catch (e) {} });
    try { document.dispatchEvent(new CustomEvent('oq-teacher-state', { detail: state })); } catch (e) {}
  }
  function onChange(fn) {
    listeners.push(fn);
    if (state.ready) fn(state);
    return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
  }

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = function () { rej(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
  }

  var loading = null;
  function ensureFirebase() {
    if (mods) return Promise.resolve(mods);
    /* Two callers on one page share ONE load: loading app-compat twice
       re-registers the compat internals while the other scripts are already
       running, which is the intermittent "reading 'INTERNAL'" crash. */
    if (loading) return loading;
    var cfg = window.OQ_FIREBASE_CONFIG;
    if (!cfg) return Promise.reject(new Error('Firebase config is missing on this page.'));
    /* app-compat MUST run before the other two: auth-compat and firestore-compat
       read firebase.INTERNAL as they register, and loading all three at once
       let them execute first, which is the intermittent "reading 'INTERNAL'"
       crash. One after another, then the rest together. */
    loading = loadScript(SDK + 'firebase-app-compat.js').then(function () {
      return Promise.all([
        loadScript(SDK + 'firebase-auth-compat.js'),
        loadScript(SDK + 'firebase-firestore-compat.js')
      ]);
    }).then(function () {
      // A named app, so a page that runs its own Firebase project (the vocabulary
      // app does) never lends its default app to the teacher sign-in.
      var APP_NAME = 'oqab-site-teacher';
      var app = (firebase.apps || []).filter(function (a) { return a.name === APP_NAME; })[0]
        || firebase.initializeApp(cfg, APP_NAME);
      auth = app.auth();
      db = app.firestore();
      // local testing only: ?emu=1 points the page at the Firebase emulators
      if (/[?&]emu=1/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
        auth.useEmulator('http://127.0.0.1:9095', { disableWarnings: true });
        db.useEmulator('127.0.0.1', 8085);
      }
      mods = { app: app, auth: auth, db: db };
      return mods;
    }).catch(function (e) { loading = null; throw e; });
    return loading;
  }

  /* ---- the ordinary account session ----
     The console must accept the sign-in the rest of the site uses, not a second
     one of its own. Given the modular handle (OQZ.api()), this builds the same
     small surface the console's code already calls - collection/doc/get/set/
     update/delete/where/orderBy/limit - on top of the modular SDK, so the page
     does not need rewriting and no compat app is involved. */
  function modularShim(mod) {
    var db = mod.db, D = mod.dbMod;
    function snap(d) { return { id: d.id, exists: true, data: function () { return d.data() || {}; } }; }
    function docAt(path) {
      var ref = D.doc(db, path);
      return {
        get: function () { return D.getDoc(ref).then(function (s) { return s.exists() ? snap(s) : { id: s.id, exists: false, data: function () { return {}; } }; }); },
        set: function (v, o) { return D.setDoc(ref, v, o || {}); },
        update: function (v) { return D.updateDoc(ref, v); },
        delete: function () { return D.deleteDoc(ref); }
      };
    }
    function colAt(path, q) {
      var base = q || D.collection(db, path);
      return {
        get: function () {
          return D.getDocs(base).then(function (s) {
            var docs = s.docs.map(snap);
            /* The console calls forEach on a query result, the way the compat
               SDK answers, so the shim has to answer the same way or the page
               dies on "forEach is not a function". */
            return { docs: docs, size: s.size, empty: docs.length === 0,
              forEach: function (fn) { docs.forEach(fn); } };
          });
        },
        where: function (f, op, v) { return colAt(path, D.query(base, D.where(f, op, v))); },
        orderBy: function (f, dir) { return colAt(path, D.query(base, D.orderBy(f, dir || 'asc'))); },
        limit: function (n) { return colAt(path, D.query(base, D.limit(n))); },
        doc: function (id) { return docAt(path + '/' + id); }
      };
    }
    return { collection: function (n) { return colAt(n); } };
  }

  /* Called by a page that has already proved, with the site's own two checks,
     that this account is a teacher. It sets the same state the compat sign-in
     used to set, so every listener and every console function keeps working. */
  function attachAccount(mod, info) {
    db = modularShim(mod);
    auth = null;
    state.uid = info.uid;
    state.email = info.email || '';
    state.isTeacher = true;
    state.account = true;
    mods = { app: null, auth: null, db: db, account: true };
    listeners.slice().forEach(function (f) { try { f(state); } catch (e) {} });
    return state;
  }

  function idleExpired() {
    try {
      var last = parseInt(localStorage.getItem(IDLE_KEY) || '0', 10);
      return last > 0 && (Date.now() - last) > IDLE_MS;
    } catch (e) { return false; }
  }
  function touch() { try { localStorage.setItem(IDLE_KEY, String(Date.now())); } catch (e) {} }

  // Read the teacher document, retrying a failed read. A read that never gets an
  // answer is a network problem, not a refusal, so it reports ok:false and the
  // caller keeps the session instead of signing the account out.
  function readTeacherDoc(uid, attempt) {
    var tries = attempt || 0;
    return db.collection('teachers').doc(uid).get().then(function (d) {
      var v = d.exists ? d.data() : null;
      return { ok: true, active: !!(v && v.active), name: (v && v.name) || '' };
    }).catch(function (err) {
      if (tries < 2) {
        return new Promise(function (res) { setTimeout(res, 400 * (tries + 1)); })
          .then(function () { return readTeacherDoc(uid, tries + 1); });
      }
      return { ok: false, error: err };
    });
  }

  /* Pages that exist only for teachers: there a non-teacher account is a
     mistake and is signed out, as before. */
  function teacherOnlyPage() {
    try {
      if (window.OQ_TEACHER_ONLY === true) return true;
      return /(^|\/)teacher(\/|\.html|$)/.test(location.pathname);
    } catch (e) { return false; }
  }

  function refresh(user) {
    if (!user) {
      state = { signedIn: false, isTeacher: false, email: '', uid: '', name: '', ready: true, error: '' };
      emit();
      return Promise.resolve(state);
    }
    state.signedIn = true; state.email = user.email || ''; state.uid = user.uid;
    var claim = user.getIdTokenResult().then(function (tok) {
      return !!(tok && tok.claims && tok.claims.teacher === true);
    }).catch(function () { return false; });
    return claim.then(function (isClaimed) {
      if (isClaimed) return { ok: true, active: true, name: 'Teacher' };
      return readTeacherDoc(user.uid, 0);
    }).then(function (res) {
      if (!res.ok) {
        state.isTeacher = false;
        state.name = '';
        state.ready = true;
        state.error = 'Could not check your teacher access just now. Check your connection and try again.';
        emit();
        return state;
      }
      state.isTeacher = !!res.active;
      state.name = res.name || '';
      state.ready = true;
      if (!res.active) {
        /* Only the teacher console may throw an ordinary account out. Every
           other page that loads this file still needs that account signed in
           (he wants any registered account to host a room), so here it is
           simply "not a teacher", and the account stays. */
        if (!teacherOnlyPage()) {
          state.error = '';
          emit();
          return state;
        }
        state.error = 'This account is not a teacher on this site.';
        return auth.signOut().then(function () {
          state.signedIn = false; state.isTeacher = false;
          emit();
          return state;
        });
      }
      touch();
      emit();
      return state;
    });
  }

  function ready() {
    if (state.ready) return Promise.resolve(state);
    return ensureFirebase().then(function () {
      return auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    }).then(function () {
      return new Promise(function (res) {
        var done = false;
        auth.onAuthStateChanged(function (user) {
          if (idleExpired() && user) {
            auth.signOut();
            return;
          }
          refresh(user).then(function (s) { if (!done) { done = true; res(s); } });
        });
      });
    }).catch(function (e) {
      state.ready = true; state.error = e.message || String(e); emit(); return state;
    });
  }

  // One browser, one identity: signing in as the teacher signs a student out.
  function replaceStudentIdentity() {
    try {
      if (window.OQAccount && OQAccount.state && OQAccount.state.user && OQAccount.signOut) {
        return OQAccount.signOut(true).then(function () { return true; }).catch(function () { return false; });
      }
    } catch (e) {}
    return Promise.resolve(false);
  }

  function signIn(email, password) {
    state.error = '';
    return ensureFirebase().then(function () {
      return auth.signInWithEmailAndPassword(email, password);
    }).then(function (cred) {
      return refresh(cred.user);
    }).then(function (s) {
      if (!s.isTeacher) throw new Error(s.error || 'This account is not a teacher on this site.');
      touch();
      // one identity per browser: a teacher sign-in ends any student session here
      return replaceStudentIdentity().then(function (wasStudent) {
        s.replaced = wasStudent ? 'student' : '';
        s.notice = wasStudent ? 'You are signed in as the teacher now, so the student session on this device was signed out.' : '';
        return s;
      });
    });
  }

  function signOut() {
    return ensureFirebase().then(function () {
      try { localStorage.removeItem(IDLE_KEY); } catch (e) {}
      return auth.signOut();
    }).then(function () {
      state = { signedIn: false, isTeacher: false, email: '', uid: '', name: '', ready: true, error: '' };
      emit();
    });
  }

  function audit(action, target, detail) {
    if (!state.isTeacher || !db) return Promise.resolve(false);
    return db.collection('audit').add({
      at: new Date().toISOString(), uid: state.uid, email: state.email,
      action: String(action).slice(0, 40), target: String(target).slice(0, 200), detail: String(detail || '').slice(0, 500)
    }).then(function () { return true; }).catch(function () { return false; });
  }

  // activity keeps teacher mode alive; an idle tab signs itself out
  ['click', 'keydown', 'touchstart'].forEach(function (ev) {
    document.addEventListener(ev, function () { if (state.isTeacher) touch(); }, { passive: true });
  });
  setInterval(function () {
    if (state.isTeacher && idleExpired()) signOut();
  }, 60 * 1000);

  window.OQTeacher = {
    ready: ready, onChange: onChange, signIn: signIn, signOut: signOut, audit: audit,
    attachAccount: attachAccount,
    get state() { return state; },
    db: function () { return db; },
    VERSION: VERSION
  };
})();
