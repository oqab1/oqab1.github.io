/* Oqab student accounts and progress sync - shared module.
   Loaded by the section pages and by /account/.
   Guest mode is untouched: nothing here runs a network call until a student
   signs in or creates an account. */
(function () {
  'use strict';

  var M = {};
  window.OQAccount = M;

  /* ---------------- config ---------------- */
  var CFG = window.OQ_FIREBASE_CONFIG || null;
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var STUDENT_DOMAIN = 'students.oqab.invalid';   /* non-deliverable, documented */
  var LANG_KEY = 'oqab-acct-lang';
  var DEVICE_KEY = 'oqab-acct-device';
  var WRITE_MIN_GAP = 60000;      /* at most one cloud write per section per minute */
  var WRITE_SESSION_CAP = 3;      /* and at most three per section per session */

  /* ---------------- small utils ---------------- */
  function get(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function readJSON(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function deviceId() {
    var d = get(DEVICE_KEY, null);
    if (!d) { d = 'dev-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); set(DEVICE_KEY, d); }
    return d;
  }
  function isISO(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z?$/.test(s); }
  function laterISO(a, b) { if (!a) return b; if (!b) return a; return a > b ? a : b; }

  /* ---------------- merge: never downgrade, idempotent ---------------- */
  function mergeValue(a, b) {
    if (a === undefined) return b;
    if (b === undefined) return a;
    if (a === null) return b;
    if (b === null) return a;
    var ta = typeof a, tb = typeof b;
    if (ta === 'number' && tb === 'number') return Math.max(a, b);
    if (ta === 'boolean' && tb === 'boolean') return a || b;
    if (ta === 'string' && tb === 'string') {
      if (!a) return b;
      if (!b) return a;
      if (isISO(a) && isISO(b)) return laterISO(a, b);
      return a;
    }
    if (ta !== tb) return a;
    if (Array.isArray(a) && Array.isArray(b)) return mergeArray(a, b);
    if (ta === 'object') return mergeObject(a, b);
    return a;
  }
  function idOf(o) {
    if (!o || typeof o !== 'object') return null;
    return o.id || o.key || o.skillId || o.profileId || o.word || o.unit || null;
  }
  function mergeArray(a, b) {
    var allObjects = a.concat(b).every(function (x) { return x && typeof x === 'object' && !Array.isArray(x); });
    if (!allObjects) {
      /* sliding windows and plain lists: keep the fuller one, local wins ties */
      return a.length >= b.length ? a.slice() : b.slice();
    }
    var byId = {}, order = [];
    function add(list) {
      list.forEach(function (o) {
        var id = idOf(o);
        if (id === null) { order.push(o); return; }
        if (!(id in byId)) { byId[id] = o; order.push(id); }
        else byId[id] = mergeObject(byId[id], o);
      });
    }
    add(a); add(b);
    return order.map(function (x) { return typeof x === 'string' && byId[x] ? byId[x] : x; });
  }
  function mergeObject(a, b) {
    var out = {}, k;
    for (k in a) if (Object.prototype.hasOwnProperty.call(a, k)) out[k] = a[k];
    for (k in b) if (Object.prototype.hasOwnProperty.call(b, k)) out[k] = mergeValue(out[k], b[k]);
    return out;
  }
  M.merge = function (local, cloud) { return mergeValue(local, cloud); };
  M.summaryOf = function (name, data) { return summaryOf(name, data); };
  M.notePushed = function (name, data) { state.pushed[name] = signature(data); };

  /* ---------------- section adapters ----------------
     Each adapter reads and writes that section's own localStorage payload, so
     the section code keeps working exactly as it does today. */
  var ADAPTERS = {
    map: {
      key: 'oqab-map-profile-v1', doc: 'map', label: { ar: 'تدريب MAP', en: 'MAP Training' },
      read: function () { return readJSON('oqab-map-profile-v1', null); },
      write: function (data) { if (data && typeof data === 'object') set('oqab-map-profile-v1', JSON.stringify(data)); },
      summary: function (d) {
        var skills = (d && d.skills) || {}, total = 0, mastered = 0, attempts = 0;
        Object.keys(skills).forEach(function (k) {
          total++; attempts += skills[k].attempts || 0;
          if (skills[k].state === 'mastered' || skills[k].masteredAt) mastered++;
        });
        return { masteryPct: total ? Math.round(mastered * 100 / total) : 0, itemsDone: attempts,
                 lastActivityAt: (d && d.updatedAt) || null };
      }
    },
    vocabulary: {
      key: 'ov5_*', doc: 'vocabulary', label: { ar: 'تطبيق المفردات', en: 'Vocabulary app' },
      read: function () {
        var out = {}, i, k;
        try {
          for (i = 0; i < localStorage.length; i++) {
            k = localStorage.key(i);
            if (k && k.indexOf('ov5_') === 0) out[k] = readJSON(k, null);
          }
        } catch (e) {}
        return Object.keys(out).length ? out : null;
      },
      write: function (data) {
        if (!data || typeof data !== 'object') return;
        Object.keys(data).forEach(function (k) {
          if (k.indexOf('ov5_') !== 0 || data[k] == null) return;
          set(k, JSON.stringify(data[k]));
        });
      },
      summary: function (d) {
        var xp = 0, words = 0, last = null;
        Object.keys(d || {}).forEach(function (k) {
          if (k.indexOf('ov5_user_') !== 0) return;
          var p = d[k] || {};
          xp = Math.max(xp, p.xp || 0);
          Object.keys(p.progress || {}).forEach(function (w) {
            var rec = p.progress[w] || {};
            if (rec.masteredAt || (rec.correct || 0) >= 3) words++;
          });
          last = laterISO(last, p.updatedAt || p.lastSeenAt || null);
        });
        return { masteryPct: words ? Math.min(100, Math.round(words * 100 / 300)) : 0, itemsDone: xp, lastActivityAt: last };
      }
    },
    grammar: {
      key: 'oqab-g7-*', doc: 'grammar', label: { ar: 'قواعد الصف السابع', en: 'Grade 7 grammar' },
      read: function () {
        var out = {}, i, k;
        try {
          for (i = 0; i < localStorage.length; i++) {
            k = localStorage.key(i);
            if (k && k.indexOf('oqab-g7-') === 0) out[k] = readJSON(k, null);
          }
        } catch (e) {}
        return Object.keys(out).length ? out : null;
      },
      write: function (data) {
        if (!data || typeof data !== 'object') return;
        Object.keys(data).forEach(function (k) {
          if (k.indexOf('oqab-g7-') !== 0 || data[k] == null) return;
          set(k, JSON.stringify(data[k]));
        });
      },
      summary: function (d) { return { masteryPct: 0, itemsDone: Object.keys(d || {}).length, lastActivityAt: null }; }
    }
  };
  /* Skill Practice reuses the MAP Training profile store, so it syncs through
     the same document instead of writing a duplicate copy on every save. */
  ADAPTERS.skillPractice = { alias: 'map' };
  ADAPTERS.diagnostic = {
    key: 'oqab-diag-*', doc: 'diagnostic', label: { ar: 'اختبار تحديد المستوى', en: 'Placement diagnostic' },
    read: function () {
      var out = {}, i, k;
      try {
        for (i = 0; i < localStorage.length; i++) {
          k = localStorage.key(i);
          if (k && k.indexOf('oqab-diag') === 0) out[k] = readJSON(k, null);
        }
      } catch (e) {}
      return Object.keys(out).length ? out : null;
    },
    write: function (data) {
      if (!data || typeof data !== 'object') return;
      Object.keys(data).forEach(function (k) {
        if (k.indexOf('oqab-diag') !== 0 || data[k] == null) return;
        set(k, JSON.stringify(data[k]));
      });
    },
    summary: function (d) {
      var last = null, items = 0;
      Object.keys(d || {}).forEach(function (k) {
        var v = d[k] || {};
        last = laterISO(last, v.when || v.at || null);
        if (typeof v.items === 'number') items = Math.max(items, v.items);
        if (typeof v.answered === 'number') items = Math.max(items, v.answered);
      });
      return { masteryPct: 0, itemsDone: items, lastActivityAt: last };
    }
  };
  M.sections = ['map', 'skillPractice', 'vocabulary', 'grammar', 'diagnostic'];
  M.adapter = function (name) {
    var a = ADAPTERS[name];
    return a && a.alias ? ADAPTERS[a.alias] : a;
  };
  var ALIAS_LABEL = { skillPractice: { ar: 'سكيل براكتس', en: 'Skill Practice' } };
  M.sectionLabel = function (name, lang) {
    if (ALIAS_LABEL[name]) return ALIAS_LABEL[name][lang] || ALIAS_LABEL[name].en;
    var a = M.adapter(name) || {};
    return (a.label && (a.label[lang] || a.label.en)) || name;
  };

  /* ---------------- strings ---------------- */
  var T = {
    ar: {
      signin: 'دخول', signout: 'خروج', account: 'حسابي', create: 'إنشاء حساب',
      code: 'كود الطالب', pin: 'الرقم السري', confirmPin: 'تأكيد الرقم السري', joinCode: 'كود الصف',
      displayName: 'اسمك الأول (اختياري)', consent: 'أوافق على حفظ بياناتي كما هو موضح في',
      privacy: 'إشعار الخصوصية', save: 'حفظ', cancel: 'إلغاء', changePin: 'تغيير الرقم السري',
      signedInAs: 'مسجّل', notSignedIn: 'غير مسجّل', clearDevice: 'تسجيل الخروج ومسح هذا الجهاز',
      signoutKeep: 'تسجيل الخروج', mergeLine: 'تم حفظ تقدمك في حسابك.', mergeNew: 'تم حفظ تقدمك في حسابك.',
      firstTime: 'أول مرة؟ أنشئ حسابك', haveAccount: 'عندك حساب؟ سجّل الدخول',
      needFields: 'اكتب كود الطالب والرقم السري (6 أرقام).', badJoin: 'كود الصف غير صحيح.',
      badPin: 'الرقم السري لازم يكون 6 أرقام.', pinMismatch: 'الرقمين مش متطابقين.', needConsent: 'لازم توافق على إشعار الخصوصية.',
      wrong: 'الكود أو الرقم السري غير صحيح.', exists: 'الحساب موجود بالفعل، سجّل الدخول.', taken: 'الكود مستخدم بالفعل.',
      noConfig: 'الحسابات غير مفعّلة على هذا الموقع بعد.', netErr: 'تعذّر الاتصال. جرّب تاني.',
      saved: 'محفوظ في حسابك', pending: 'هيتزامن لما يرجع الاتصال', syncing: 'جاري الحفظ…',
      pinChanged: 'تم تغيير الرقم السري.', pinWrong: 'الرقم السري الحالي غير صحيح.',
      changePinHint: 'اختر رقماً سرياً من 6 أرقام.', signOutDone: 'تم تسجيل الخروج.', cleared: 'تم مسح هذا الجهاز.',
      note: 'التسجيل اختياري. التقدم بيتحفظ على جهازك، والحساب بيخليه يتزامن على أجهزة تانية.'
    },
    en: {
      signin: 'Sign in', signout: 'Sign out', account: 'My account', create: 'Create account',
      code: 'Student code', pin: 'PIN', confirmPin: 'Confirm PIN', joinCode: 'Class join code',
      displayName: 'First name (optional)', consent: 'I agree to my data being stored as described in the',
      privacy: 'privacy notice', save: 'Save', cancel: 'Cancel', changePin: 'Change PIN',
      signedInAs: 'Signed in', notSignedIn: 'Not signed in', clearDevice: 'Sign out and clear this device',
      signoutKeep: 'Sign out', mergeLine: 'Your progress is saved to your account.', mergeNew: 'Your progress is saved to your account.',
      firstTime: 'First time? Create your account', haveAccount: 'Already have an account? Sign in',
      needFields: 'Enter the student code and the 6-digit PIN.', badJoin: 'That class join code is not right.',
      badPin: 'The PIN must be 6 digits.', pinMismatch: 'The two PINs do not match.', needConsent: 'Please agree to the privacy notice.',
      wrong: 'That code or PIN is not right.', exists: 'That account already exists. Sign in instead.', taken: 'That code is already taken.',
      noConfig: 'Accounts are not switched on for this site yet.', netErr: 'Could not connect. Try again.',
      saved: 'Saved to your account', pending: 'Will sync when you are back online', syncing: 'Saving...',
      pinChanged: 'PIN changed.', pinWrong: 'The current PIN is not right.',
      changePinHint: 'Choose a 6-digit PIN.', signOutDone: 'Signed out.', cleared: 'This device was cleared.',
      note: 'Signing in is optional. Progress stays on this device, and an account syncs it to other devices.'
    }
  };
  var lang = get(LANG_KEY, 'en') === 'ar' ? 'ar' : 'en';
  M.lang = function (l) { if (l === 'ar' || l === 'en') { lang = l; set(LANG_KEY, l); } return lang; };
  M.t = function (k) { return (T[lang] && T[lang][k]) || (T.en[k] || k); };

  /* ---------------- sync engine ---------------- */
  var state = {
    user: null, backend: null, ready: false,
    dirty: {}, pushed: {}, lastWrite: {}, writesThisSession: {}, timer: null, flushing: false,
    lastResult: null, queued: false
  };
  M.state = state;

  /* ---------------- identity scope ----------------
     One browser, one identity: device copies of section data and any in-flight
     session belong to whoever is signed in, so they are namespaced by that
     identity and never inherited by the next person on a shared device. */
  M.scope = function () {
    try { if (state.user && state.user.uid) return 'u-' + state.user.uid; } catch (e) {}
    try { return 'd-' + deviceId(); } catch (e) { return 'd-anon'; }
  };
  M.scopeKey = function (base) { return base + '::' + M.scope(); };
  M.notice = '';
  function identityEvent(replaced) {
    try {
      document.dispatchEvent(new CustomEvent('oq:identity', {
        detail: { scope: M.scope(), user: state.user || null, replaced: replaced || '', notice: M.notice || '' }
      }));
    } catch (e) {}
  }
  M.identityEvent = identityEvent;

  /* Drop the device copy of every section, so the next identity starts clean. */
  M.clearDeviceCopies = function () {
    M.sections.forEach(function (n) {
      var a = M.adapter(n); if (!a || !a.key) return;
      try {
        if (a.key.indexOf('*') >= 0) {
          var prefix = a.key.replace('*', ''), kill = [];
          for (var i = 0; i < localStorage.length; i++) {
            var k = localStorage.key(i);
            if (k && k.indexOf(prefix) === 0) kill.push(k);
          }
          kill.forEach(function (k) { localStorage.removeItem(k); });
        } else {
          localStorage.removeItem(a.key);
        }
      } catch (e) {}
    });
    // the MAP session resume key and the MAP profile are per identity too
    try {
      for (var j = localStorage.length - 1; j >= 0; j--) {
        var key = localStorage.key(j);
        if (key && (key.indexOf('map.train.session') === 0 || key.indexOf('oqab-map-profile') === 0)) localStorage.removeItem(key);
      }
    } catch (e) {}
  };

  /* Signing in as a student ends a teacher session: one identity per browser. */
  function replaceTeacherIdentity() {
    try {
      if (window.OQTeacher && OQTeacher.state && OQTeacher.state.isTeacher && OQTeacher.signOut) {
        return OQTeacher.signOut().then(function () { return true; }).catch(function () { return false; });
      }
    } catch (e) {}
    return Promise.resolve(false);
  }

  function summaryOf(name, data) {
    var a = M.adapter(name); if (!a || !a.summary) return { masteryPct: 0, itemsDone: 0, lastActivityAt: null };
    try { return a.summary(data) || {}; } catch (e) { return {}; }
  }
  function docFor(name, data) {
    return { schemaVersion: 1, updatedAt: new Date().toISOString(), deviceId: deviceId(), data: data, summary: summaryOf(name, data) };
  }
  function pushSection(name) {
    var a = M.adapter(name); if (!a) return Promise.resolve();
    var data = a.read();
    if (!data) return Promise.resolve();
    var sig = signature(data);
    return state.backend.setSection(state.user.uid, a.doc, docFor(name, data)).then(function () {
      state.dirty[name] = false; state.pushed[name] = sig; state.lastWrite[name] = Date.now();
      state.writesThisSession[name] = (state.writesThisSession[name] || 0) + 1;
      state.queued = false; state.lastResult = 'saved'; renderStrip();
    }).catch(function () {
      state.queued = true; state.lastResult = 'pending'; renderStrip();
    });
  }
  function sectionNames() { return ['map', 'vocabulary', 'grammar', 'diagnostic']; }
  function flush(force) {
    if (!state.user || !state.backend || state.flushing) return Promise.resolve();
    var now = Date.now();
    var names = sectionNames().filter(function (n) {
      var a = M.adapter(n); if (!a) return false;
      var data = a.read();
      if (!data) return false;
      if (signature(data) === state.pushed[n]) return false;
      if ((state.writesThisSession[n] || 0) >= WRITE_SESSION_CAP) return false;
      return force || (now - (state.lastWrite[n] || 0)) >= WRITE_MIN_GAP;
    });
    if (!names.length) return Promise.resolve();
    state.flushing = true;
    var chain = Promise.resolve();
    names.forEach(function (n) { chain = chain.then(function () { return pushSection(n); }); });
    return chain.then(function () { state.flushing = false; }, function () { state.flushing = false; });
  }
  M.flush = flush;
  function markDirty(name) {
    if (!state.user) return;
    state.dirty[name] = true;
    renderStrip();
    if (!state.timer) {
      state.timer = setTimeout(function () { state.timer = null; flush(false); }, WRITE_MIN_GAP);
    }
  }
  function signature(data) {
    if (!data) return '';
    var s = JSON.stringify(data);
    return s.length + '|' + s.slice(0, 160) + '|' + s.slice(-160);
  }
  var sigs = {};
  function pollSections() {
    /* App-agnostic: every section keeps writing localStorage exactly as before,
       so we watch the payloads instead of patching storage APIs. */
    if (!state.user) { sigs = {}; return; }
    M.sections.forEach(function (n) {
      var a = M.adapter(n); if (!a) return;
      var sig = signature(a.read());
      if (sig !== state.pushed[n]) markDirty(n); else state.dirty[n] = false;
      sigs[n] = sig;
    });
  }
  function watchStorage() {
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(true); });
    window.addEventListener('pagehide', function () { flush(true); });
    window.addEventListener('online', function () { if (state.user) flush(true); });
    setInterval(pollSections, 3000);
    setInterval(function () { if (state.user) flush(false); }, WRITE_MIN_GAP);
    setInterval(function () { if (state.user && state.queued) flush(true); }, WRITE_MIN_GAP);
  }

  /* ---------------- sign-in merge ---------------- */
  function readAllSections(uid) {
    return state.backend.getSections(uid).then(function (docs) {
      var merged = {}, changed = false, names = ['map', 'vocabulary', 'grammar', 'diagnostic'];
      names.forEach(function (name) {
        var a = M.adapter(name); if (!a) return;
        var local = a.read();
        var cloud = docs && docs[a.doc] ? docs[a.doc].data : null;
        if (!local && !cloud) return;
        var m = mergeValue(local || null, cloud || null);
        if (m) {
          a.write(m);
          merged[name] = m;
          if (!cloud || JSON.stringify(cloud) !== JSON.stringify(m)) changed = true;
        }
      });
      return changed;
    });
  }
  function mergeAndSync() {
    if (!state.user) return Promise.resolve(false);
    return readAllSections(state.user.uid).then(function (changed) {
      var chain = Promise.resolve();
      ['map', 'vocabulary', 'grammar'].forEach(function (n) {
        var a = M.adapter(n); if (!a) return;
        var data = a.read();
        if (!data) return;
        var doc = docFor(n, data);
        chain = chain.then(function () {
          return state.backend.setSection(state.user.uid, a.doc, doc);
        });
      });
      return chain.then(function () { state.lastResult = 'saved'; return changed; })
        .catch(function () { state.queued = true; state.lastResult = 'pending'; return changed; });
    }).catch(function () { state.lastResult = 'pending'; return false; });
  }

  /* ---------------- strip UI ---------------- */
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function renderStrip() {
    var strip = document.getElementById('oq-account-strip');
    if (!strip) return;
    /* The shared header carries the sign-in state now, so the strip only
       appears when there is something the header cannot show: a pending sync. */
    var needsStrip = !!state.user && state.lastResult === 'pending';
    strip.innerHTML = '';
    strip.dir = lang === 'ar' ? 'rtl' : 'ltr';
    strip.lang = lang;
    var left = el('div', 'oq-as-left');
    if (state.user) {
      var code = el('span', 'oq-as-code', state.user.code || '');
      left.appendChild(code);
      var tag = el('span', 'oq-as-tag', M.t('signedInAs'));
      left.appendChild(tag);
      if (state.lastResult === 'pending') left.appendChild(el('span', 'oq-as-state', M.t('pending')));
      else if (state.lastResult === 'saved') left.appendChild(el('span', 'oq-as-state', M.t('saved')));
    } else {
      left.appendChild(el('span', 'oq-as-tag', M.t('notSignedIn')));
    }
    strip.appendChild(left);
    strip.hidden = !needsStrip;
    var right = el('div', 'oq-as-right');
    var link = el('a', 'oq-as-link', state.user ? M.t('account') : M.t('signin'));
    link.href = '/account/';
    right.appendChild(link);
    if (state.user) {
      var out = el('button', 'oq-as-btn', M.t('signout'));
      out.type = 'button';
      out.addEventListener('click', function () { M.signOut(false); });
      right.appendChild(out);
    }
    strip.appendChild(right);
  }
  function mountStrip() {
    if (document.getElementById('oq-account-strip')) return;
    var strip = el('div', 'oq-account-strip');
    strip.id = 'oq-account-strip';
    strip.hidden = true;
    document.body.insertBefore(strip, document.body.firstChild);
    injectCSS();
    renderStrip();
  }
  function injectCSS() {
    if (document.getElementById('oq-account-css')) return;
    var css = document.createElement('style');
    css.id = 'oq-account-css';
    css.textContent = [
      '.oq-account-strip{display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap;',
      'background:#0b2545;color:#fff;font-family:"Bree Serif",Georgia,serif;font-size:.9rem;padding:.4rem .8rem;',
      'border-bottom:1px solid rgba(255,255,255,.14)}',
      '.oq-as-left{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap}',
      '.oq-as-code{background:#1f6b4f;color:#fff;border-radius:2rem;padding:.1rem .6rem;font-weight:700;letter-spacing:.03em}',
      '.oq-as-tag{color:#cfe0f7}',
      '.oq-as-state{color:#ffd84d;font-size:.82rem}',
      '.oq-as-right{display:flex;align-items:center;gap:.5rem}',
      '.oq-as-link{color:#fff;text-decoration:none;border:1px solid rgba(255,255,255,.35);border-radius:2rem;padding:.2rem .7rem}',
      '.oq-as-link:hover,.oq-as-link:focus-visible{background:rgba(255,255,255,.16)}',
      '.oq-as-btn{font:inherit;font-size:.85rem;background:transparent;color:#cfe0f7;border:1px solid rgba(255,255,255,.3);',
      'border-radius:2rem;padding:.2rem .7rem;cursor:pointer}',
      '.oq-as-btn:hover,.oq-as-btn:focus-visible{background:rgba(255,255,255,.16);color:#fff}'
    ].join('');
    document.head.appendChild(css);
  }
  M.renderStrip = renderStrip;

  /* ---------------- boot ---------------- */
  M.boot = function (opts) {
    opts = opts || {};
    return M.ready().then(function () {
      watchStorage();
      if (opts.strip !== false && location.pathname.indexOf('/account') !== 0 && state.mode !== 'off') mountStrip();
      return state;
    });
  };
  M.ready = function () {
    if (state.ready) return Promise.resolve(state);
    return Promise.resolve().then(function () {
      var b = M.createBackend();
      state.backend = b;
      if (!b) { state.ready = true; state.mode = 'off'; renderStrip(); return state; }
      state.mode = b.name;
      return b.currentUser().then(function (u) {
        state.user = u || null;
        state.ready = true;
        identityEvent('');
        if (u) mergeAndSync().then(renderStrip);
        renderStrip();
        return state;
      });
    });
  };
})();
/* Part 2: backends (Firestore mock for tests, Firebase for production) and the auth API. */
(function () {
  'use strict';
  var M = window.OQAccount;
  var state = M.state;

  function emailFor(code) { return String(code || '').trim().toLowerCase() + '@students.oqab.invalid'; }
  function normCode(c) { return String(c || '').trim().toLowerCase(); }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function sha256(s) {
    if (window.crypto && crypto.subtle && crypto.subtle.digest) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(hex);
    }
    return Promise.reject(new Error('no-crypto'));
  }
  M.emailFor = emailFor;

  /* ---------------- mock backend (local test server, never used in production) ---------------- */
  function mockBackend(base) {
    function call(path, body) {
      return fetch(base + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'content-type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) { var e = new Error(j.error || ('http-' + r.status)); e.code = j.error; throw e; }
          return j;
        });
      });
    }
    return {
      name: 'mock',
      signIn: function (code, pin) {
        return call('/__mock/signin', { code: normCode(code), pin: pin }).then(function (u) {
          try { localStorage.setItem('oqm-session', JSON.stringify(u)); } catch (e) {}
          window.__OQ_MOCK_USER = u; return u;
        });
      },
      createAccount: function (o) {
        return call('/__mock/create', o).then(function (u) {
          try { localStorage.setItem('oqm-session', JSON.stringify(u)); } catch (e) {}
          window.__OQ_MOCK_USER = u; return u;
        });
      },
      joinClass: function (joinCode) { return call('/__mock/join', { joinCode: String(joinCode || '').trim() }); },
      changePin: function (uid, cur, next) { return call('/__mock/pin', { uid: uid, current: cur, next: next }); },
      signOut: function () { try { localStorage.removeItem('oqm-session'); } catch (e) {} window.__OQ_MOCK_USER = null; return Promise.resolve(); },
      currentUser: function () {
        if (window.__OQ_MOCK_USER) return Promise.resolve(window.__OQ_MOCK_USER);
        try { var s = localStorage.getItem('oqm-session'); if (s) return Promise.resolve(JSON.parse(s)); } catch (e) {}
        return Promise.resolve(null);
      },
      getSections: function (uid) { return call('/__mock/sections/' + uid); },
      setSection: function (uid, section, doc) { return call('/__mock/sections/' + uid + '/' + section, doc); }
    };
  }

  /* ---------------- Firebase backend ---------------- */
  function firebaseBackend(cfg) {
    var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
    var api = null;
    function load() {
      if (api) return Promise.resolve(api);
      return Promise.all([
        import(SDK + 'firebase-app.js'),
        import(SDK + 'firebase-auth.js'),
        import(SDK + 'firebase-firestore.js')
      ]).then(function (mods) {
        var appMod = mods[0], authMod = mods[1], dbMod = mods[2];
        var app = appMod.getApps && appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(cfg);
        api = { appMod: appMod, authMod: authMod, dbMod: dbMod, app: app,
                auth: authMod.getAuth(app), db: dbMod.getFirestore(app) };
        /* test only: the emulator suite, switched on by a flag a test sets and
           nothing in production ever sets */
        if (M.emulator && M.emulator()) {
          try { authMod.connectAuthEmulator(api.auth, 'http://127.0.0.1:9099', { disableWarnings: true }); } catch (e) {}
          try { dbMod.connectFirestoreEmulator(api.db, '127.0.0.1', 8181); } catch (e) {}
        }
        return api;
      });
    }
    function loadUser(uid) {
      return load().then(function (a) {
        return a.dbMod.getDoc(a.dbMod.doc(a.db, 'users', uid)).then(function (snap) {
          var d = snap.exists() ? snap.data() : {};
          return { uid: uid, code: d.code || '', classId: d.classId || '', role: d.role || 'student', displayName: d.displayName || '' };
        }).catch(function () { return { uid: uid, code: '', classId: '' }; });
      });
    }
    return {
      name: 'firebase',
      signIn: function (code, pin) {
        return load().then(function (a) {
          return a.authMod.signInWithEmailAndPassword(a.auth, emailFor(code), pin);
        }).then(function (cred) { return loadUser(cred.user.uid); });
      },
      createAccount: function (o) {
        return this.joinClass(o.joinCode).then(function (cls) {
          return load().then(function (a) {
            return a.authMod.createUserWithEmailAndPassword(a.auth, emailFor(o.code), o.pin);
          }).then(function (cred) {
            var uid = cred.user.uid;
            var userDoc = {
              code: normCode(o.code), classId: cls.classId, role: 'student',
              displayName: (o.displayName || '').slice(0, 40), createdAt: new Date().toISOString(),
              lastSeenAt: new Date().toISOString(),
              consent: { version: '2026-12-12', at: new Date().toISOString(), by: 'student' }
            };
            return load().then(function (a) {
              return a.dbMod.setDoc(a.dbMod.doc(a.db, 'users', uid), userDoc);
            }).then(function () {
              return { uid: uid, code: userDoc.code, classId: userDoc.classId, role: 'student', displayName: userDoc.displayName };
            });
          });
        });
      },
      joinClass: function (joinCode) {
        return sha256('oqab-join:' + String(joinCode || '').trim()).then(function (h) {
          return load().then(function (a) {
            return a.dbMod.getDoc(a.dbMod.doc(a.db, 'classCodes', h));
          }).then(function (snap) {
            if (!snap.exists() || snap.data().active === false) { var e = new Error('bad-join'); e.code = 'bad-join'; throw e; }
            return { classId: snap.data().classId };
          });
        });
      },
      changePin: function (uid, cur, next) {
        return load().then(function (a) {
          var user = a.auth.currentUser;
          if (!user) { var e = new Error('no-user'); e.code = 'no-user'; throw e; }
          var cred = a.authMod.EmailAuthProvider.credential(emailFor((state.user && state.user.code) || ''), cur);
          return a.authMod.reauthenticateWithCredential(user, cred).then(function () {
            return a.authMod.updatePassword(user, next);
          });
        });
      },
      signOut: function () { return load().then(function (a) { return a.authMod.signOut(a.auth); }); },
      currentUser: function () {
        return load().then(function (a) {
          return new Promise(function (resolve) {
            var stop = a.authMod.onAuthStateChanged(a.auth, function (u) {
              stop();
              if (!u) return resolve(null);
              loadUser(u.uid).then(resolve);
            }, function () { resolve(null); });
          });
        });
      },
      getSections: function (uid) {
        return load().then(function (a) {
          var names = ['map', 'vocabulary', 'grammar'];
          return Promise.all(names.map(function (n) {
            return a.dbMod.getDoc(a.dbMod.doc(a.db, 'progress', uid, 'sections', n))
              .then(function (s) { return [n, s.exists() ? s.data() : null]; })
              .catch(function () { return [n, null]; });
          })).then(function (pairs) {
            var out = {}; pairs.forEach(function (p) { if (p[1]) out[p[0]] = p[1]; }); return out;
          });
        });
      },
      setSection: function (uid, section, doc) {
        return load().then(function (a) {
          return a.dbMod.setDoc(a.dbMod.doc(a.db, 'progress', uid, 'sections', section), doc);
        });
      }
    };
  }

  M.emulator = function () {
    try { return localStorage.getItem('oqab-emu') === '1'; } catch (e) { return false; }
  };

  M.createBackend = function () {
    var q = (location.search || '');
    if (q.indexOf('mock=1') >= 0) return mockBackend(location.origin);
    var cfg = window.OQ_FIREBASE_CONFIG;
    if (cfg && cfg.projectId && cfg.apiKey) return firebaseBackend(cfg);
    return null;
  };

  /* ---------------- auth API ---------------- */
  function friendly(err) {
    var c = (err && (err.code || err.message)) || '';
    if (/wrong-password|invalid-credential|user-not-found|invalid-login/.test(c)) return M.t('wrong');
    if (/email-already-in-use/.test(c)) return M.t('exists');
    if (/network|offline|unavailable/.test(c)) return M.t('netErr');
    if (c === 'bad-join') return M.t('badJoin');
    return M.t('netErr');
  }
  M.friendly = friendly;

  M.signIn = function (code, pin) {
    return M.ready().then(function () {
      if (!state.backend) throw new Error('no-config');
      var previous = state.user && state.user.uid;
      return state.backend.signIn(code, pin).then(function (u) {
        window.__OQ_MOCK_USER = state.mode === 'mock' ? u : window.__OQ_MOCK_USER;
        if (previous && previous !== u.uid) M.clearDeviceCopies();
        state.user = u; state.writesThisSession = {}; state.queued = false;
        M.notice = '';
        return replaceTeacherIdentity().then(function (wasTeacher) {
          if (wasTeacher) M.notice = 'You are signed in as a student now, so the teacher session on this device was signed out.';
          return M.mergeAndSync().then(function (changed) {
            M.renderStrip();
            identityEvent(wasTeacher ? 'teacher' : (previous && previous !== u.uid ? 'student' : ''));
            return { user: u, merged: changed, replaced: wasTeacher ? 'teacher' : '' };
          });
        });
      });
    });
  };

  M.createAccount = function (o) {
    return M.ready().then(function () {
      if (!state.backend) throw new Error('no-config');
      return state.backend.createAccount({
        code: normCode(o.code), pin: o.pin, joinCode: o.joinCode,
        displayName: o.displayName || '', consent: true
      }).then(function (u) {
        window.__OQ_MOCK_USER = state.mode === 'mock' ? u : window.__OQ_MOCK_USER;
        var previous = state.user && state.user.uid;
        if (previous && previous !== u.uid) M.clearDeviceCopies();
        state.user = u; state.writesThisSession = {}; state.queued = false;
        M.notice = '';
        return replaceTeacherIdentity().then(function (wasTeacher) {
          if (wasTeacher) M.notice = 'You are signed in as a student now, so the teacher session on this device was signed out.';
          return M.mergeAndSync().then(function (changed) {
            M.renderStrip();
            identityEvent(wasTeacher ? 'teacher' : '');
            return { user: u, merged: changed, replaced: wasTeacher ? 'teacher' : '' };
          });
        });
      });
    });
  };

  M.changePin = function (cur, next) {
    return M.ready().then(function () {
      if (!state.backend || !state.user) throw new Error('no-user');
      return state.backend.changePin(state.user.uid, cur, next);
    });
  };

  M.signOut = function (clearDevice) {
    return M.ready().then(function () {
      return (state.backend ? state.backend.signOut() : Promise.resolve()).then(function () {
        if (clearDevice) M.clearDeviceCopies();
        window.__OQ_MOCK_USER = null;
        state.user = null; state.lastResult = null; state.dirty = {}; state.pushed = {}; state.writesThisSession = {};
        M.renderStrip();
        identityEvent('signed-out');
        return { cleared: !!clearDevice };
      });
    });
  };

  M.mergeAndSync = function () {
    if (!state.user || !state.backend) return Promise.resolve(false);
    var names = ['map', 'vocabulary', 'grammar'], changed = false;
    return state.backend.getSections(state.user.uid).then(function (docs) {
      names.forEach(function (n) {
        var a = M.adapter(n); if (!a) return;
        var local = a.read(), cloud = docs && docs[a.doc] ? docs[a.doc].data : null;
        if (!local && !cloud) return;
        var m = M.merge(local || null, cloud || null);
        if (!m) return;
        a.write(m);
        if (!cloud || JSON.stringify(cloud) !== JSON.stringify(m)) changed = true;
      });
      var chain = Promise.resolve();
      names.forEach(function (n) {
        var a = M.adapter(n); if (!a) return;
        var data = a.read(); if (!data) return;
        var doc = { schemaVersion: 1, updatedAt: new Date().toISOString(), deviceId: 'merge', data: data, summary: M.summaryOf(n, data) };
        chain = chain.then(function () {
          return state.backend.setSection(state.user.uid, a.doc, doc).then(function () { M.notePushed(n, data); });
        });
      });
      return chain.then(function () { state.lastResult = 'saved'; M.renderStrip(); return changed; })
        .catch(function () { state.queued = true; state.lastResult = 'pending'; M.renderStrip(); return changed; });
    });
  };
})();
/* Part 3: boot on load. Section pages get the strip; the account page drives its own UI. */
(function () {
  'use strict';
  var M = window.OQAccount;
  function go() { M.boot({ strip: true }).then(function () { document.dispatchEvent(new CustomEvent('oq-account-ready')); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
  else go();
})();

/* Part 3: one account for the whole site.
   Class students sign in with code + class code + PIN, verified by the classSignIn
   function which returns a custom token. Public accounts sign up with a username and
   password, an optional recovery email and parent consent. Either way there is one
   Firebase user and one session, so every section that loads this file is already
   signed in. Guest mode is untouched: nothing here runs until someone chooses to
   sign in. */
(function () {
  'use strict';
  var M = window.OQAccount, state = M.state;
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var PUBLIC_DOMAIN = 'public.oqab.invalid';
  var FN_REGION = 'europe-west1';
  var api = null;

  function fb() {
    if (api) return Promise.resolve(api);
    var cfg = window.OQ_FIREBASE_CONFIG;
    return Promise.all([
      import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'),
      import(SDK + 'firebase-firestore.js'), import(SDK + 'firebase-functions.js')
    ]).then(function (mods) {
      var app = mods[0].getApps && mods[0].getApps().length ? mods[0].getApp() : mods[0].initializeApp(cfg);
      api = {
        authMod: mods[1], dbMod: mods[2], fnMod: mods[3], app: app,
        auth: mods[1].getAuth(app), db: mods[2].getFirestore(app),
        fns: mods[3].getFunctions(app, FN_REGION)
      };
      if (M.emulator && M.emulator()) {
        try { mods[1].connectAuthEmulator(api.auth, 'http://127.0.0.1:9099', { disableWarnings: true }); } catch (e) {}
        try { mods[2].connectFirestoreEmulator(api.db, '127.0.0.1', 8181); } catch (e) {}
      }
      return api;
    });
  }

  function normUser(u) { return String(u || '').trim().toLowerCase(); }
  function validUser(u) { return /^[a-z0-9][a-z0-9._-]{2,19}$/.test(u); }
  function looksEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '').trim()); }
  function authEmailFor(u) { return normUser(u) + '@' + PUBLIC_DOMAIN; }

  function loadUserDoc(a, uid) {
    return a.dbMod.getDoc(a.dbMod.doc(a.db, 'users', uid)).then(function (snap) {
      var d = snap.exists() ? snap.data() : {};
      return {
        uid: uid, code: d.code || '', username: d.username || '', classId: d.classId || '',
        classLabel: d.classLabel || '', role: d.role || 'student', public: !!d.public,
        displayName: d.displayName || '', recoveryEmail: d.recoveryEmail || ''
      };
    }).catch(function () { return { uid: uid, code: '', username: '', classId: '', role: 'student', displayName: '' }; });
  }

  /* one place that finishes a sign-in, so every path behaves the same */
  function afterSignIn(u) {
    var previous = state.user && state.user.uid;
    if (previous && previous !== u.uid) M.clearDeviceCopies();
    state.user = u; state.writesThisSession = {}; state.queued = false;
    M.notice = '';
    return M.mergeAndSync().then(function (changed) {
      M.renderStrip();
      M.identityEvent(previous && previous !== u.uid ? 'student' : '');
      return { user: u, merged: changed };
    });
  }
  M.afterSignIn = afterSignIn;

  /* the name a student is shown by: first name + class for class students, first name only in public */
  M.displayNameFor = function (u) {
    if (!u) return '';
    var first = String(u.displayName || u.username || '').trim().split(/\s+/)[0] || '';
    if (!first) return '';
    if (u.public) return first;
    var cls = String(u.classLabel || u.classId || '').trim();
    return cls ? first + ' · ' + cls : first;
  };

  /* ---------- class students: code + class code + PIN ---------- */
  /* Which path verifies the class PIN: 'function' (custom token) or 'browser'
     (Firebase Auth password check plus a class-code check in the browser).
     One config value decides, so switching later touches nothing else. */
  M.pinMode = function () {
    var c = window.OQ_ACCOUNT_CONFIG || {};
    return c.pinMode === 'browser' ? 'browser' : 'function';
  };

  M.signInClass = function (code, classCode, pin) {
    if (M.pinMode() === 'browser') {
      return M.ready().then(function () {
        var b = state.backend;
        if (!b) { var e0 = new Error('no-config'); e0.code = 'no-config'; throw e0; }
        return b.joinClass(classCode).then(function (cls) {
          return b.signIn(String(code || '').trim(), String(pin || '').trim()).then(function (u) {
            if (u.classId && cls && u.classId !== cls.classId) { var e1 = new Error('wrong-class'); e1.code = 'wrong-class'; throw e1; }
            return afterSignIn(u);
          });
        });
      });
    }
    return M.ready().then(function () {
      var payload = { code: String(code || '').trim(), classCode: String(classCode || '').trim(), pin: String(pin || '').trim() };
      if (!payload.code || !payload.classCode || !/^\d{6}$/.test(payload.pin)) {
        var bad = new Error('need-fields'); bad.code = 'need-fields'; throw bad;
      }
      if (state.mode === 'mock') {
        return fetch(location.origin + '/__mock/class-signin', {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload)
        }).then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || 'wrong'); e.code = j.error || 'wrong'; throw e; } return j; }); })
          .then(function (j) {
            try { localStorage.setItem('oqm-session', JSON.stringify(j.user)); } catch (e) {}
            return afterSignIn(j.user);
          });
      }
      return fb().then(function (a) {
        var call = a.fnMod.httpsCallable(a.fns, 'classSignIn');
        return call(payload).then(function (res) {
          var d = res.data || {};
          return a.authMod.signInWithCustomToken(a.auth, d.token).then(function () { return loadUserDoc(a, d.uid); })
            .then(function (u) {
              u.classLabel = d.classLabel || ''; u.code = d.code || u.code;
              return u;
            });
        });
      }).then(function (u) { return afterSignIn(u); });
    });
  };

  /* ---------- public accounts: username + password ---------- */
  M.signUpPublic = function (o) {
    o = o || {};
    var username = normUser(o.username), password = String(o.password || ''), recovery = String(o.recoveryEmail || '').trim();
    return M.ready().then(function () {
      if (!validUser(username)) { var e1 = new Error('bad-username'); e1.code = 'bad-username'; throw e1; }
      if (password.length < 8) { var e2 = new Error('short-password'); e2.code = 'short-password'; throw e2; }
      if (recovery && !looksEmail(recovery)) { var e3 = new Error('bad-email'); e3.code = 'bad-email'; throw e3; }
      if (!o.consent) { var e4 = new Error('need-consent'); e4.code = 'need-consent'; throw e4; }
      if (state.mode === 'mock') {
        return fetch(location.origin + '/__mock/public-create', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ username: username, password: password, recoveryEmail: recovery, displayName: o.displayName || '' })
        }).then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || 'netErr'); e.code = j.error || 'netErr'; throw e; } return j; }); })
          .then(function (j) { try { localStorage.setItem('oqm-session', JSON.stringify(j.user)); } catch (e) {} return afterSignIn(j.user); });
      }
      return fb().then(function (a) {
        var email = recovery || authEmailFor(username);
        return a.authMod.createUserWithEmailAndPassword(a.auth, email, password).then(function (cred) {
          var uid = cred.user.uid, now = new Date().toISOString();
          var doc = {
            username: username, public: true, role: 'student', displayName: (o.displayName || '').slice(0, 40),
            recoveryEmail: recovery || '', createdAt: now, lastSeenAt: now,
            consent: { version: '2026-12-12', at: now, by: 'parent-or-student' }
          };
          /* the handle is claimed by creating the document: Firestore refuses the
             create when the name is taken, and the half-made account is removed */
          return a.dbMod.setDoc(a.dbMod.doc(a.db, 'users', uid), doc)
            .then(function () { return a.dbMod.setDoc(a.dbMod.doc(a.db, 'usernames', username), { uid: uid, createdAt: now }); })
            .catch(function (err) {
              return a.authMod.deleteUser(cred.user).catch(function () {}).then(function () {
                var e = new Error('taken'); e.code = 'taken'; throw e;
              });
            })
            .then(function () { return loadUserDoc(a, uid); });
        });
      }).then(function (u) { return afterSignIn(u); });
    });
  };

  M.signInPublic = function (username, password) {
    return M.ready().then(function () {
      var id = String(username || '').trim();
      if (state.mode === 'mock') {
        return fetch(location.origin + '/__mock/public-signin', {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: normUser(id), password: String(password || '') })
        }).then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || 'wrong'); e.code = j.error || 'wrong'; throw e; } return j; }); })
          .then(function (j) { try { localStorage.setItem('oqm-session', JSON.stringify(j.user)); } catch (e) {} return afterSignIn(j.user); });
      }
      return fb().then(function (a) {
        if (looksEmail(id)) {
          return a.authMod.signInWithEmailAndPassword(a.auth, id, String(password || ''))
            .then(function (cred) { return loadUserDoc(a, cred.user.uid); });
        }
        var call = a.fnMod.httpsCallable(a.fns, 'publicSignIn');
        return call({ username: normUser(id), password: String(password || '') }).then(function (res) {
          var d = res.data || {};
          return a.authMod.signInWithCustomToken(a.auth, d.token).then(function () { return loadUserDoc(a, d.uid); });
        });
      }).then(function (u) { return afterSignIn(u); });
    });
  };

  /* ---------- forgot password ---------- */
  M.resetPassword = function (identifier) {
    var id = String(identifier || '').trim();
    return M.ready().then(function () {
      if (state.mode === 'mock') {
        return fetch(location.origin + '/__mock/reset', {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: id })
        }).then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || 'netErr'); e.code = j.error || 'netErr'; throw e; } return j; }); });
      }
      return fb().then(function (a) {
        if (looksEmail(id)) {
          return a.authMod.sendPasswordResetEmail(a.auth, id).then(function () { return { sent: true, by: 'email' }; });
        }
        if (M.pinMode() === 'browser') {
          /* no function is deployed in this mode, so a username reset is not
             available: the student resets with the email on the account */
          var e3 = new Error('need-email'); e3.code = 'need-email'; throw e3;
        }
        var call = a.fnMod.httpsCallable(a.fns, 'requestPasswordReset');
        return call({ username: normUser(id) }).then(function () { return { sent: true, by: 'function' }; });
      });
    });
  };
})();
