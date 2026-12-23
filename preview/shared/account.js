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
  var WRITE_SESSION_CAP = 30;     /* and at most thirty timer saves per section per session; a forced save ignores this */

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
  /* Practice app (the games repo, same origin): every key it owns starts oqg.
     Its payload is the saved game sets, the team settings and the session in
     progress, so a signed-in student carries all three between devices. */
  ADAPTERS.practice = {
    key: 'oqg.*', doc: 'practice', label: { ar: '\u0627\u0644\u062a\u062f\u0631\u064a\u0628', en: 'Practice' },
    gap: 45000, cap: 60,
    read: function () {
      var out = {}, i, k;
      try {
        for (i = 0; i < localStorage.length; i++) {
          k = localStorage.key(i);
          if (k && k.indexOf('oqg.') === 0) out[k] = readJSON(k, null);
        }
      } catch (e) {}
      return Object.keys(out).length ? out : null;
    },
    write: function (data) {
      if (!data || typeof data !== 'object') return;
      Object.keys(data).forEach(function (k) {
        if (k.indexOf('oqg.') !== 0 || data[k] == null) return;
        set(k, JSON.stringify(data[k]));
      });
    },
    /* A live session is one game on one device: two sessions are never blended.
       The further-along one wins, and a tie keeps the local copy. */
    merge: function (local, cloud) {
      local = local || null; cloud = cloud || null;
      if (!local && !cloud) return null;
      if (!local) return cloud;
      if (!cloud) return local;
      var out = {}, keys = {}, k;
      Object.keys(local).forEach(function (x) { keys[x] = 1; });
      Object.keys(cloud).forEach(function (x) { keys[x] = 1; });
      Object.keys(keys).forEach(function (name) {
        var a = local[name], b = cloud[name];
        if (name === 'oqg.session.v1') { out[name] = pickSession(a, b); return; }
        if (name === 'oqg.games.v1') { out[name] = pickGames(a, b); return; }
        out[name] = mergeValue(a, b);
      });
      return out;
    },
    summary: function (d) {
      var g = d && d['oqg.games.v1'], s = d && d['oqg.session.v1'];
      var n = Array.isArray(g) ? g.length : 0;
      return { masteryPct: 0, itemsDone: n, lastActivityAt: (s && (s.updatedAt || s.startedAt)) || null };
    }
  };
  function sessionDone(x) { try { return x && x.used ? Object.keys(x.used).length : 0; } catch (e) { return 0; } }
  function pickSession(a, b) {
    if (!a) return b; if (!b) return a;
    var da = sessionDone(a), db = sessionDone(b);
    if (da !== db) return da > db ? a : b;
    var ta = a.updatedAt || a.startedAt || '', tb = b.updatedAt || b.startedAt || '';
    if (ta === tb) return a;
    return ta > tb ? a : b;
  }
  /* Game sets merge by id: a set on both sides keeps the local copy (that is
     the one being edited here), and a set only one side has is added. */
  function pickGames(a, b) {
    if (!Array.isArray(a)) return Array.isArray(b) ? b : a;
    if (!Array.isArray(b)) return a;
    var byId = {}, order = [];
    a.forEach(function (g) { var id = g && g.id; if (id == null) return; byId[id] = g; order.push(id); });
    b.forEach(function (g) {
      var id = g && g.id; if (id == null) return;
      if (!(id in byId)) { byId[id] = g; order.push(id); }
    });
    return order.map(function (id) { return byId[id]; });
  }
  function mergeSection(name, local, cloud) {
    var a = M.adapter(name);
    if (a && a.merge) { try { return a.merge(local, cloud); } catch (e) {} }
    return mergeValue(local, cloud);
  }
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
  M.sections = ['map', 'skillPractice', 'vocabulary', 'grammar', 'diagnostic', 'practice'];
  M.adapter = function (name) {
    var a = ADAPTERS[name];
    return a && a.alias ? ADAPTERS[a.alias] : a;
  };
  /* The documents that sync. One list, so no path can drift from another. */
  var SECTION_DOCS = ['map', 'vocabulary', 'grammar', 'diagnostic', 'practice'];
  M.SECTION_DOCS = SECTION_DOCS;
  M.mergeSection = mergeSection;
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
      privacy: 'إشعار الخصوصية', save: 'حفظ', cancel: 'إلغاء', changePin: 'تغيير كلمة السر',
      signedInAs: 'مسجّل', notSignedIn: 'غير مسجّل', clearDevice: 'تسجيل الخروج ومسح هذا الجهاز',
      signoutKeep: 'تسجيل الخروج', mergeLine: 'تم حفظ تقدمك في حسابك.', mergeNew: 'تم حفظ تقدمك في حسابك.',
      firstTime: 'أول مرة؟ أنشئ حسابك', haveAccount: 'عندك حساب؟ سجّل الدخول',
      needFields: 'اكتب اسم المستخدم وكلمة السر.', badJoin: 'كود الصف غير صحيح.',
      forgot: 'نسيت كلمة السر؟', resetNeedEmail: 'اكتب إيميلك فوق الأول.',
      resetNoEmail: 'الحساب ده مالوش إيميل، فمش ممكن نبعت رابط تغييره.',
      resetSent: 'بص على إيميلك، بعتنالك رابط تغيير كلمة السر.',
      resetUnknown: 'مفيش حساب بالإيميل ده.', resetSending: 'بنبعت…',
      googleBtn: 'الدخول بحساب جوجل',
      yourName: 'اسمك', nameAsk: 'نسميك إيه؟', settings: 'إعدادات الحساب',
      changePhoto: 'غيّر الصورة', removePhoto: 'امسح الصورة', photoSaved: 'الصورة اتحفظت.', photoFailed: 'مش قادر أحفظ الصورة دلوقتي.', photo: 'الصورة الشخصية',
      saveName: 'احفظ الاسم', nameSaved: 'الاسم اتحفظ.', nameNeeded: 'اكتب اسمك الأول.',
      className: 'الصف أو الفصل', saveClass: 'احفظ الصف', classSaved: 'الصف اتحفظ.', classFailed: 'مش قادر أحفظ الصف دلوقتي.',
      signedInName: 'أهلاً، ',
      usePassword: 'الإيميل ده عليه حساب بكلمة سر. سجّل الدخول بكلمة السر مرة واحدة، وبعدها جوجل هيتربط بالحساب.',
      googleCancel: 'تسجيل الدخول بجوجل اتقفل قبل ما يخلص.', googleFail: 'تسجيل الدخول بجوجل ماحصلش. جرّب تاني.',
      badPin: 'الرقم السري لازم يكون 6 أرقام.', pinMismatch: 'الرقمين مش متطابقين.', needConsent: 'لازم توافق على إشعار الخصوصية.',
      wrong: 'الإيميل أو كلمة السر غير صحيح.', exists: 'الحساب موجود بالفعل، سجّل الدخول.', taken: 'الكود مستخدم بالفعل.',
      noConfig: 'الحسابات غير مفعّلة على هذا الموقع بعد.', netErr: 'تعذّر الاتصال. جرّب تاني.',
      saved: 'محفوظ في حسابك', pending: 'هيتزامن لما يرجع الاتصال', notSaved: 'لم يُحفظ بعد', syncing: 'جاري الحفظ…',
      pinChanged: 'تم تغيير الرقم السري.', pinWrong: 'كلمة السر الحالية غير صحيحة.',
      changePinHint: 'اختر كلمة سر من 6 حروف على الأقل.', signOutDone: 'تم تسجيل الخروج.', cleared: 'تم مسح هذا الجهاز.',
      note: 'التسجيل اختياري. التقدم بيتحفظ على جهازك، والحساب بيخليه يتزامن على أجهزة تانية.',
      userName: 'اسمك', userUser: 'اسم المستخدم أو الإيميل', userPass: 'كلمة السر',
      userPass2: 'تأكيده', userTaken: 'اسم المستخدم ده محجوز. جرّب اسم تاني.',
      userFree: 'اسم المستخدم ده متاح.', userChecking: 'بنتأكد...', badUser: 'اكتب اسم مستخدم من 3 إلى 20 حرف أو رقم، أو إيميل كامل.',
      badPass: 'كلمة السر لازم 6 حروف على الأقل.', passMismatch: 'الكلمتين مش متطابقتين.', needName: 'اكتب اسمك.'
    },
    en: {
      signin: 'Sign in', signout: 'Sign out', account: 'My account', create: 'Create account',
      code: 'Student code', pin: 'Password', confirmPin: 'Confirm PIN', joinCode: 'Class join code',
      displayName: 'First name (optional)', consent: 'I agree to my data being stored as described in the',
      privacy: 'privacy notice', save: 'Save', cancel: 'Cancel', changePin: 'Change password',
      signedInAs: 'Signed in', notSignedIn: 'Not signed in', clearDevice: 'Sign out and clear this device',
      signoutKeep: 'Sign out', mergeLine: 'Your progress is saved to your account.', mergeNew: 'Your progress is saved to your account.',
      firstTime: 'First time? Create your account', haveAccount: 'Already have an account? Sign in',
      needFields: 'Enter your username and your password.', badJoin: 'That class join code is not right.',
      forgot: 'Forgot password?', resetNeedEmail: 'Type your email above first.',
      resetNoEmail: 'That account has no email address, so a reset link cannot be sent.',
      resetSent: 'Check your email for the reset link.',
      resetUnknown: 'We do not have an account with that email.', resetSending: 'Sending...',
      googleBtn: 'Continue with Google',
      yourName: 'Your name', nameAsk: 'What should we call you?', settings: 'Account settings',
      changePhoto: 'Change photo', removePhoto: 'Remove photo', photoSaved: 'Photo saved.', photoFailed: 'The photo could not be saved just now.', photo: 'Profile picture',
      saveName: 'Save name', nameSaved: 'Name saved.', nameNeeded: 'Type your name first.',
      className: 'Class or section', saveClass: 'Save class', classSaved: 'Class saved.', classFailed: 'The class could not be saved just now.',
      signedInName: 'Signed in as ',
      usePassword: 'That email already has a password account. Sign in with your password once and Google will be connected to it.',
      googleCancel: 'Google sign-in was closed before it finished.', googleFail: 'Google sign-in did not go through. Try again.',
      badPin: 'The PIN must be 6 digits.', pinMismatch: 'The two PINs do not match.', needConsent: 'Please agree to the privacy notice.',
      wrong: 'That email or password is not right.', exists: 'That account already exists. Sign in instead.', taken: 'That code is already taken.',
      noConfig: 'Accounts are not switched on for this site yet.', netErr: 'Could not connect. Try again.',
      saved: 'Saved to your account', pending: 'Will sync when you are back online', notSaved: 'Not saved yet', syncing: 'Saving...',
      pinChanged: 'PIN changed.', pinWrong: 'The current password is not right.',
      changePinHint: 'Choose a password of at least 6 characters.', signOutDone: 'Signed out.', cleared: 'This device was cleared.',
      note: 'Signing in is optional. Progress stays on this device, and an account syncs it to other devices.',
      userName: 'Your name', userUser: 'Username or email', userPass: 'Password',
      userPass2: 'Confirm it', userTaken: 'This username is already taken. Try another one.',
      userFree: 'That username is free.', userChecking: 'Checking...', badUser: 'Use 3-20 letters or numbers for the username, or a full email address.',
      badPass: 'The password needs at least 6 characters.', passMismatch: 'The two passwords do not match.', needName: 'Type your name.'
    }
  };
  var lang = get(LANG_KEY, 'en') === 'ar' ? 'ar' : 'en';
  M.lang = function (l) { if (l === 'ar' || l === 'en') { lang = l; set(LANG_KEY, l); } return lang; };
  /* A missing key must never reach the page as raw text ("resetSending"): the
     last resort is the key split into words, not the key itself. */
  function humanKey(k) {
    var s = String(k == null ? '' : k).replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  }
  M.t = function (k) { return (T[lang] && T[lang][k]) || T.en[k] || humanKey(k); };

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
  /* Which student the copies on this device belong to. Without this, the next
     student to sign in on a shared device would inherit the last one's work. */
  var OWNER_KEY = 'oqab-acct-owner';
  function ownerOf() { return get(OWNER_KEY, ''); }
  function setOwner(v) { set(OWNER_KEY, v || ''); }
  M.ownerOf = ownerOf;
  M.setOwner = setOwner;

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
  M.stashGuest = stashGuest;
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

  /* Guest work belongs to nobody until a student says it is theirs. On the first
     sign-in the device copy is put aside, the account is loaded on its own, and
     the page asks before anything of the guest's is added to the account. */
  var GUEST_KEY = 'oqab-acct-guest';
  function guestSnapshot() {
    var out = {}, any = false;
    M.sections.forEach(function (n) {
      var a = M.adapter(n); if (!a || !a.read) return;
      var d = null;
      try { d = a.read(); } catch (e) {}
      if (!d) return;
      /* the Practice app always holds the built-in game sets; only a session in
         progress counts as work a student would want to keep */
      if (n === 'practice' && !d['oqg.session.v1']) return;
      out[n] = d; any = true;
    });
    return any ? out : null;
  }
  function stashGuest(uid) {
    var snap = guestSnapshot();
    if (!snap) return false;
    try { localStorage.setItem(GUEST_KEY, JSON.stringify({ forUid: uid, at: new Date().toISOString(), data: snap })); } catch (e) {}
    M.clearDeviceCopies();
    return true;
  }
  M.guestStash = function () {
    var s = readJSON(GUEST_KEY, null);
    if (!s || !s.data) return null;
    if (state.user && s.forUid && s.forUid !== state.user.uid) return null;
    return s;
  };
  M.acceptGuest = function () {
    var s = M.guestStash();
    if (!s || !state.user) return Promise.resolve(false);
    M.sections.forEach(function (n) {
      var a = M.adapter(n); if (!a || !a.write || !s.data[n]) return;
      var cur = null;
      try { cur = a.read(); } catch (e) {}
      var m = mergeSection(n, cur, s.data[n]);
      if (m) { try { a.write(m); } catch (e) {} }
    });
    try { localStorage.removeItem(GUEST_KEY); } catch (e) {}
    return M.mergeAndSync();
  };
  M.declineGuest = function () {
    try { localStorage.removeItem(GUEST_KEY); } catch (e) {}
    return Promise.resolve(false);
  };

  /* Signing in as a student ends a teacher session: one identity per browser. */
  M.replaceTeacherIdentity = replaceTeacherIdentity;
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
  function sectionNames() { return SECTION_DOCS.slice(); }
  function flush(force) {
    if (!state.user || !state.backend || state.flushing) return Promise.resolve();
    var now = Date.now();
    var names = sectionNames().filter(function (n) {
      var a = M.adapter(n); if (!a) return false;
      var data = a.read();
      if (!data) return false;
      if (signature(data) === state.pushed[n]) return false;
      /* the per-session cap limits only the timer saves; leaving the page, signing out and coming back online always push */
      if (!force && (state.writesThisSession[n] || 0) >= (a.cap || WRITE_SESSION_CAP)) return false;
      return force || (now - (state.lastWrite[n] || 0)) >= (a.gap || WRITE_MIN_GAP);
    });
    if (!names.length) return Promise.resolve();
    state.flushing = true;
    var chain = Promise.resolve();
    names.forEach(function (n) { chain = chain.then(function () { return pushSection(n); }); });
    return chain.then(function () { state.flushing = false; }, function () { state.flushing = false; });
  }
  M.flush = flush;
  /* Sections whose device copy has not reached the account yet. */
  M.unsyncedSections = function () {
    return sectionNames().filter(function (n) {
      var a = M.adapter(n); if (!a) return false;
      var data = null;
      try { data = a.read(); } catch (e) {}
      if (!data) return false;
      return signature(data) !== state.pushed[n];
    });
  };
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
    /* a hash of the whole text: the old length + first and last 160 characters
       missed any change in the middle that kept the length, so that edit was
       never seen as unsaved and never pushed */
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return s.length + '|' + (h >>> 0).toString(36);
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
      var merged = {}, changed = false, names = SECTION_DOCS.slice();
      names.forEach(function (name) {
        var a = M.adapter(name); if (!a) return;
        var local = a.read();
        var cloud = docs && docs[a.doc] ? docs[a.doc].data : null;
        if (!local && !cloud) return;
        var m = mergeSection(name, local || null, cloud || null);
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
      return chain.then(function () { state.queued = false; state.lastResult = 'saved'; renderStrip(); return changed; })
        .catch(function () { state.queued = true; state.lastResult = 'pending'; renderStrip(); return changed; });
    }).catch(function () { state.lastResult = 'pending'; return false; });
  }

  /* Is the connection actually down? The page's own stream answers this when it
     publishes __oqStreamDown (the live room pages do), otherwise the browser's
     own link state does. A failed write is NOT evidence: a write can be refused
     by the rules while the connection is perfectly healthy, and saying "will
     sync when you are back online" then tells a teacher something false. */
  function streamDown() {
    try { if (typeof window.__oqStreamDown === 'boolean') return window.__oqStreamDown; } catch (e) {}
    try { if (navigator.onLine === false) return true; } catch (e) {}
    return false;
  }
  window.addEventListener('online', function () { renderStrip(); });
  window.addEventListener('offline', function () { renderStrip(); });

  /* ---------------- strip UI ---------------- */
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function renderStrip() {
    /* Pages without the shared strip (the account page builds its own UI) still
       need to know when a save has not gone through, so the status is published
       first and the strip, when there is one, is drawn after. */
    try {
      document.dispatchEvent(new CustomEvent('oq-sync-status', { detail: M.syncStatus() }));
    } catch (e) {}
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
      if (state.lastResult === 'pending') left.appendChild(el('span', 'oq-as-state', M.t(streamDown() ? 'pending' : 'notSaved')));
      else if (state.lastResult === 'saved') left.appendChild(el('span', 'oq-as-state', M.t('saved')));
    } else {
      left.appendChild(el('span', 'oq-as-tag', M.t('notSignedIn')));
    }
    strip.appendChild(left);
    strip.hidden = !needsStrip;
    var right = el('div', 'oq-as-right');
    var link = el('a', 'oq-as-link', state.user ? M.t('account') : M.t('signin'));
    link.href = '/preview/account/';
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

  /* One source of truth for the sync state: the strip, the account page's
     progress list and the pending notice all read it, so they cannot disagree. */
  M.syncStatus = function () {
    var pending = state.lastResult === 'pending';
    return {
      lastResult: state.lastResult || '',
      queued: !!state.queued,
      pending: pending,
      label: function (n, l) {
        var ar = l === 'ar';
        if (!state.user) return { text: ar ? '\u0639\u0644\u0649 \u0627\u0644\u062c\u0647\u0627\u0632' : 'on this device', ok: true };
        if (pending) return { text: ar ? '\u0644\u0645 \u062a\u064f\u0632\u0627\u0645\u0646 \u0628\u0639\u062f' : 'not saved yet', ok: false };
        return { text: ar ? '\u0645\u062a\u0632\u0627\u0645\u0646' : 'synced', ok: true };
      }
    };
  };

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
        if (u) { M.setOwner(u.uid); mergeAndSync().then(function () { renderStrip(); identityEvent('merged'); }); }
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

  /* An account is a username or an email address plus a password.
     A username is turned into a non-deliverable address; a real email is used as it is. */
  function emailFor(id) {
    var v = String(id || '').trim().toLowerCase();
    if (v.indexOf('@') > 0) return v;
    return v + '@students.oqab.invalid';
  }
  function isEmail(id) { return String(id || '').indexOf('@') > 0; }
  function usernameKey(id) { return String(id || '').trim().toLowerCase(); }
  function validUsername(id) { return /^[a-z0-9][a-z0-9._-]{2,19}$/.test(usernameKey(id)); }
  function normCode(c) { return String(c || '').trim().toLowerCase(); }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function sha256(s) {
    if (window.crypto && crypto.subtle && crypto.subtle.digest) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(hex);
    }
    return Promise.reject(new Error('no-crypto'));
  }
  M.emailFor = emailFor;
  M.isEmail = isEmail;
  M.validUsername = validUsername;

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
      usernameFree: function (key) {
        return call('/__mock/username/' + encodeURIComponent(key)).then(function (j) { return !!j.free; }).catch(function () { return null; });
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
      getSections: function (uid) { return call('/__mock/sections/' + uid); },
      setSection: function (uid, section, doc) { return call('/__mock/sections/' + uid + '/' + section, doc); },
      isTeacher: function (uid) { return call('/__mock/teacher/' + uid).then(function (j) { return !!j.teacher; }).catch(function () { return false; }); },
      listStudents: function () { return call('/__mock/students').then(function (j) { return j.students || []; }).catch(function () { return []; }); },
      sendReset: function (email) { return call('/__mock/reset', { email: email }); },
      emailVerified: function (uid) { return call('/__mock/verify/' + uid).then(function (j) { return !!j.verified; }).catch(function () { return false; }); },
      sendVerification: function (uid) { return call('/__mock/sendverify', { uid: uid }).then(function () { return true; }); }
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
        /* Default app only: a named compat app from the teacher console must
           never be mistaken for this page's app. */
        var def = (appMod.getApps ? appMod.getApps() : []).filter(function (a) { return a.name === '[DEFAULT]'; })[0];
        var app = def || appMod.initializeApp(cfg);
        api = { appMod: appMod, authMod: authMod, dbMod: dbMod, app: app,
                auth: authMod.getAuth(app), db: dbMod.getFirestore(app) };
        /* Local testing only: ?emu=1 on localhost points this account layer at the
           Firebase emulators, in the same shape the teacher console uses. On any
           other host, or without the parameter, none of this runs. */
        if (/[?&]emu=1/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
          try {
            authMod.connectAuthEmulator(api.auth, 'http://127.0.0.1:9095', { disableWarnings: true });
            dbMod.connectFirestoreEmulator(api.db, '127.0.0.1', 8085);
          } catch (e) {}
        }
        return api;
      });
    }
    function loadUser(uid) {
      return load().then(function (a) {
        return a.dbMod.getDoc(a.dbMod.doc(a.db, 'users', uid)).then(function (snap) {
          var d = snap.exists() ? snap.data() : {};
          return { uid: uid, code: d.code || '', classId: d.classId || '', role: d.role || 'student',
                   displayName: d.displayName || (a.auth.currentUser && a.auth.currentUser.displayName) || '',
                   photo: d.photo || (a.auth.currentUser && a.auth.currentUser.photoURL) || '',
                   email: d.email || (a.auth.currentUser && a.auth.currentUser.email) || '',
                   hasDoc: snap.exists() };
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
      /* Writes the profile fields the page owns. A missing document is created
         with the same shape sign-up writes, so the rules stay as they are. */
      saveProfile: function (uid, patch, u) {
        return load().then(function (a) {
          var ref = a.dbMod.doc(a.db, 'users', uid);
          return a.dbMod.getDoc(ref).then(function (snap) {
            if (snap.exists()) return a.dbMod.setDoc(ref, patch, { merge: true }).then(function () { return patch; });
            var doc = {
              username: String((u && u.email) || '').toLowerCase().slice(0, 60),
              email: String((u && u.email) || '').slice(0, 120),
              displayName: String(patch.displayName || '').slice(0, 40),
              role: 'student',
              createdAt: new Date().toISOString(),
              lastSeenAt: new Date().toISOString(),
              consent: { version: '2026-12-13', at: new Date().toISOString(), by: 'student' },
              emailVerified: false
            };
            return a.dbMod.setDoc(ref, doc).then(function () { return doc; });
          });
        });
      },
      /* Google. The project links accounts that share an email, so a Google
         sign-in on an address that already has a password account lands on
         that same uid - no second account, no lost role. */
      signInWithGoogle: function () {
        return load().then(function (a) {
          var provider = new a.authMod.GoogleAuthProvider();
          return a.authMod.signInWithPopup(a.auth, provider);
        }).then(function (cred) { return loadUser(cred.user.uid); });
      },
      /* Is this username free? A read of the reservation document: the answer is
         only a hint for the form, the create rule below is what actually decides. */
      usernameFree: function (key) {
        return load().then(function (a) {
          return a.dbMod.getDoc(a.dbMod.doc(a.db, 'usernames', key));
        }).then(function (snap) { return !snap.exists(); })
          .catch(function () { return null; });
      },
      createAccount: function (o) {
        var id = String(o.identifier || '').trim().toLowerCase();
        var key = usernameKey(id), viaEmail = isEmail(id);
        var auth = null, uid = null;
        return load().then(function (a) {
          auth = a;
          /* the reservation first: if the name is gone, no auth user is created */
          if (viaEmail) return null;
          return a.dbMod.setDoc(a.dbMod.doc(a.db, 'usernames', key), { uid: '', createdAt: new Date().toISOString() })
            .catch(function (e) {
              var c = (e && (e.code || e.message)) || '';
              /* the reservation document is a second lock. If its rules are not
                 deployed yet the name is still unique, because the account's
                 address is built from it and Firebase Auth refuses a repeat. */
              if (/permission-denied|insufficient/i.test(c)) return null;
              var x = new Error('username-taken'); x.code = 'username-taken'; throw x;
            });
        }).then(function () {
          return auth.authMod.createUserWithEmailAndPassword(auth.auth, emailFor(id), o.password);
        }).then(function (cred) {
          uid = cred.user.uid;
          var userDoc = {
            username: viaEmail ? '' : key, email: viaEmail ? id : '',
            displayName: (o.name || '').slice(0, 40), role: 'student',
            createdAt: new Date().toISOString(), lastSeenAt: new Date().toISOString(),
            consent: { version: '2026-12-13', at: new Date().toISOString(), by: 'student' },
            emailVerified: false
          };
          var chain = Promise.resolve();
          if (!viaEmail) {
            chain = chain.then(function () {
              return auth.dbMod.setDoc(auth.dbMod.doc(auth.db, 'usernames', key), { uid: uid, createdAt: userDoc.createdAt })
                .catch(function () {});
            });
          }
          return chain.then(function () {
            return auth.dbMod.setDoc(auth.dbMod.doc(auth.db, 'users', uid), userDoc);
          }).then(function () {
            return { uid: uid, username: userDoc.username, email: userDoc.email, code: userDoc.username, classId: '', role: 'student', displayName: userDoc.displayName };
          });
        }).catch(function (e) {
          /* a name taken at the last moment must not leave a half account behind */
          if (uid && auth && auth.authMod) { try { auth.authMod.deleteUser(auth.auth.currentUser).catch(function () {}); } catch (e2) {} }
          throw e;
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
            /* A null first callback is not an answer: when the page loads while
               the network is down, the SDK reports no user and restores the saved
               session later, once it can. Stopping at the first null is how a
               teacher's page reloaded during an outage never got its session
               back. So keep listening, answer null only after a grace period, and
               announce a user that arrives after that. */
            var done = false, stop = null;
            var finish = function (u) { if (done) return; done = true; resolve(u); };
            stop = a.authMod.onAuthStateChanged(a.auth, function (u) {
              if (!u) return;
              if (stop) stop();
              loadUser(u.uid).then(function (full) {
                try { document.dispatchEvent(new CustomEvent('oq-account-restored', { detail: full })); } catch (e) {}
                finish(full);
              }, function () { finish(null); });
            }, function () {});
            setTimeout(function () { if (!done) finish(null); }, 8000);
          });
        });
      },
      getSections: function (uid) {
        return load().then(function (a) {
          var names = M.SECTION_DOCS.slice();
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
      },
      /* The teacher is whoever the project says is a teacher: the custom claim,
         or an active document under /teachers. Never a button in the page. */
      isTeacher: function (uid) {
        return load().then(function (a) {
          var byClaim = a.auth.currentUser ? a.auth.currentUser.getIdTokenResult()
            .then(function (r) { return !!(r && r.claims && r.claims.teacher); }).catch(function () { return false; }) : Promise.resolve(false);
          var byDoc = a.dbMod.getDoc(a.dbMod.doc(a.db, 'teachers', uid))
            .then(function (snap) { return snap.exists() && snap.data().active === true; }).catch(function () { return false; });
          return Promise.all([byClaim, byDoc]).then(function (r) { return r[0] || r[1]; });
        }).catch(function () { return false; });
      },
      /* Every registered account, with its own section summaries. */
      listStudents: function () {
        return load().then(function (a) {
          return a.dbMod.getDocs(a.dbMod.query(a.dbMod.collection(a.db, 'users'), a.dbMod.limit(500))).then(function (snap) {
            var rows = [];
            snap.forEach(function (d) {
              var u = d.data() || {};
              rows.push({ uid: d.id, username: u.username || u.code || '', email: u.email || '',
                emailVerified: u.emailVerified === true, displayName: u.displayName || '',
                createdAt: u.createdAt || '', lastSeenAt: u.lastSeenAt || '', classId: u.classId || '' });
            });
            return Promise.all(rows.map(function (r) {
              return a.dbMod.getDocs(a.dbMod.collection(a.db, 'progress', r.uid, 'sections')).then(function (ps) {
                var out = {}; ps.forEach(function (pd) { out[pd.id] = (pd.data() || {}).summary || {}; });
                r.sections = out; return r;
              }).catch(function () { r.sections = {}; return r; });
            }));
          });
        }).catch(function () { return []; });
      },
      sendReset: function (email) {
        return load().then(function (a) {
          if (!email) throw new Error('no-email');
          return a.authMod.sendPasswordResetEmail(a.auth, email);
        });
      },
      /* Firebase's own verification mail. No code, no outside mail service. */
      emailVerified: function () {
        return load().then(function (a) {
          var u = a.auth.currentUser;
          if (!u) return false;
          return u.reload().catch(function () {}).then(function () { return !!u.emailVerified; });
        }).catch(function () { return false; });
      },
      sendVerification: function () {
        return load().then(function (a) {
          var u = a.auth.currentUser;
          if (!u) throw new Error('no-user');
          if (u.emailVerified) return true;
          return a.authMod.sendEmailVerification(u).then(function () { return true; });
        });
      },
      /* The confirmation lives in Auth and ONLY in Auth. A client cannot be
         trusted to mark its own address, and the rules now refuse any client
         write that sets the stored copy true, so this reads Auth's flag and
         writes nothing. A caller that still expects a promise keeps working. */
      markVerified: function (uid) {
        return load().then(function (a) {
          var u = a.auth.currentUser;
          return !!(u && u.uid === uid && u.emailVerified);
        });
      }
    };
  }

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
    if (c === 'username-taken') return M.t('userTaken');
    if (/email-already-in-use/.test(c)) return M.t('userTaken');
    if (/network|offline|unavailable/.test(c)) return M.t('netErr');
    if (c === 'bad-join') return M.t('badJoin');
    if (/account-exists-with-different-credential/.test(c)) return M.t('usePassword');
    if (/popup-closed-by-user|cancelled-popup-request/.test(c)) return M.t('googleCancel');
    if (/popup-blocked|operation-not-supported|unauthorized-domain/.test(c)) return M.t('googleFail');
    return M.t('netErr');
  }
  M.friendly = friendly;

  M.usernameFree = function (id) {
    var v = String(id || '').trim().toLowerCase();
    if (!v || isEmail(v) || !validUsername(v)) return Promise.resolve(null);
    return M.ready().then(function () {
      if (!state.backend || !state.backend.usernameFree) return null;
      return state.backend.usernameFree(v);
    });
  };

  M.isTeacher = function () {
    return M.ready().then(function () {
      if (!state.backend || !state.user || !state.backend.isTeacher) return false;
      return state.backend.isTeacher(state.user.uid).then(function (t) { state.isTeacher = !!t; return state.isTeacher; });
    }).catch(function () { return false; });
  };
  M.listStudents = function () {
    return M.ready().then(function () {
      if (!state.backend || !state.backend.listStudents || !state.isTeacher) return [];
      return state.backend.listStudents();
    }).catch(function () { return []; });
  };
  M.emailVerified = function () {
    return M.ready().then(function () {
      if (!state.backend || !state.user) return false;
      if (!state.backend.emailVerified) return false;
      return state.backend.emailVerified(state.user.uid).then(function (v) { state.emailVerified = !!v; return v; });
    }).catch(function () { return false; });
  };
  M.markVerified = function () {
    return M.ready().then(function () {
      if (!state.backend || !state.user) return false;
      if (!state.backend.markVerified) return false;
      return state.backend.markVerified(state.user.uid).then(function () { return true; }).catch(function () { return false; });
    });
  };
  M.sendVerification = function () {
    return M.ready().then(function () {
      if (!state.backend || !state.backend.sendVerification) throw new Error('no-verify');
      return state.backend.sendVerification(state.user && state.user.uid);
    });
  };
  M.sendReset = function (email) {
    return M.ready().then(function () {
      if (!state.backend || !state.backend.sendReset) throw new Error('no-reset');
      return state.backend.sendReset(email);
    });
  };

  /* "Forgot password?" from the sign-in form. It takes whatever is typed in the
     identifier field so the student does not have to type it twice, and it
     refuses an empty or non-email identifier before touching Firebase. */
  M.resetPassword = function (identifier) {
    var id = String(identifier == null ? '' : identifier).trim();
    if (!id) return Promise.reject(new Error('need-email'));
    if (!isEmail(id)) return Promise.reject(new Error('no-email'));
    return M.sendReset(id).catch(function (err) {
      var c = (err && (err.code || err.message)) || '';
      if (/user-not-found/.test(c)) throw new Error('unknown-email');
      throw err;
    });
  };
  M.resetMessage = function (err) {
    var c = (err && (err.code || err.message)) || '';
    if (c === 'need-email') return M.t('resetNeedEmail');
    if (c === 'no-email') return M.t('resetNoEmail');
    if (c === 'unknown-email') return M.t('resetUnknown');
    return M.friendly(err);
  };

  /* One path for both sign-in methods: everything after the credential is
     verified lives here, so Google and password cannot drift apart. */
  function finishSignIn(u, previous) {
        window.__OQ_MOCK_USER = state.mode === 'mock' ? u : window.__OQ_MOCK_USER;
        var owner = M.ownerOf();
        var stranger = (previous && previous !== u.uid) || (owner && owner !== u.uid);
        if (stranger) M.clearDeviceCopies();
        else if (!owner) M.stashGuest(u.uid);
        M.setOwner(u.uid);
        state.user = u; state.writesThisSession = {}; state.queued = false;
        M.notice = '';
        return M.replaceTeacherIdentity().then(function (wasTeacher) {
          if (wasTeacher) M.notice = 'You are signed in as a student now, so the teacher session on this device was signed out.';
          return M.mergeAndSync().then(function (changed) {
            M.renderStrip();
            M.identityEvent(wasTeacher ? 'teacher' : (stranger ? 'student' : ''));
            return { user: u, merged: changed, replaced: wasTeacher ? 'teacher' : '' };
          });
        });
  }
  M.signIn = function (code, pin) {
    return M.ready().then(function () {
      if (!state.backend) throw new Error('no-config');
      var previous = state.user && state.user.uid;
      return state.backend.signIn(code, pin).then(function (u) { return finishSignIn(u, previous); });
    });
  };
  /* Name and class are the two profile fields a student owns. */
  M.saveProfile = function (patch) {
    return M.ready().then(function () {
      var u = state.user;
      if (!u || !u.uid) throw new Error('no-user');
      if (!state.backend || !state.backend.saveProfile) throw new Error('no-backend');
      return state.backend.saveProfile(u.uid, patch, u).then(function () {
        Object.keys(patch).forEach(function (k) { u[k] = patch[k]; });
        return u;
      });
    });
  };
  M.signInWithGoogle = function () {
    return M.ready().then(function () {
      if (!state.backend) throw new Error('no-config');
      if (!state.backend.signInWithGoogle) throw new Error('no-google');
      var previous = state.user && state.user.uid;
      return state.backend.signInWithGoogle().then(function (u) { return finishSignIn(u, previous); });
    });
  };

  M.createAccount = function (o) {
    return M.ready().then(function () {
      if (!state.backend) throw new Error('no-config');
      return state.backend.createAccount({
        identifier: String(o.identifier || '').trim().toLowerCase(), password: o.password,
        name: o.name || '', consent: true
      }).then(function (u) {
        window.__OQ_MOCK_USER = state.mode === 'mock' ? u : window.__OQ_MOCK_USER;
        var previous = state.user && state.user.uid;
        var owner2 = M.ownerOf();
        var stranger2 = (previous && previous !== u.uid) || (owner2 && owner2 !== u.uid);
        if (stranger2) M.clearDeviceCopies();
        else if (!owner2) M.stashGuest(u.uid);
        M.setOwner(u.uid);
        state.user = u; state.writesThisSession = {}; state.queued = false;
        M.notice = '';
        return M.replaceTeacherIdentity().then(function (wasTeacher) {
          if (wasTeacher) M.notice = 'You are signed in as a student now, so the teacher session on this device was signed out.';
          try { if (state.backend && state.backend.sendVerification) state.backend.sendVerification(u.uid).catch(function () {}); } catch (e) {}
          return M.mergeAndSync().then(function (changed) {
            M.renderStrip();
            M.identityEvent(wasTeacher ? 'teacher' : (stranger2 ? 'student' : ''));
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
      /* Try to save first, while still signed in, so a plain sign-out can leave
         the device empty without losing work. Never wait more than 8 seconds. */
      var settle = Promise.resolve();
      if (state.user && state.backend) {
        settle = Promise.race([
          M.flush(true).catch(function () {}),
          new Promise(function (r) { setTimeout(r, 8000); })
        ]);
      }
      return settle.then(function () {
        var unsynced = (!clearDevice && state.user) ? M.unsyncedSections().length > 0 : false;
        return (state.backend ? state.backend.signOut() : Promise.resolve()).then(function () {
          /* Nothing of the previous student stays on the device after a sign-out.
             The one exception is work that never reached the account: a plain
             sign-out keeps it and says so, and the clear button always removes it. */
          if (clearDevice || !unsynced) {
            M.clearDeviceCopies(); M.setOwner('');
            M.declineGuest();
          }
          window.__OQ_MOCK_USER = null;
          state.user = null; state.lastResult = null; state.dirty = {}; state.pushed = {}; state.writesThisSession = {};
          M.renderStrip();
          M.identityEvent('signed-out');
          return { cleared: !!(clearDevice || !unsynced), unsynced: !!unsynced };
        });
      });
    });
  };

  M.mergeAndSync = function () {
    if (!state.user || !state.backend) return Promise.resolve(false);
    var names = M.SECTION_DOCS.slice(), changed = false;
    return state.backend.getSections(state.user.uid).then(function (docs) {
      names.forEach(function (n) {
        var a = M.adapter(n); if (!a) return;
        var local = a.read(), cloud = docs && docs[a.doc] ? docs[a.doc].data : null;
        if (!local && !cloud) return;
        var m = M.mergeSection(n, local || null, cloud || null);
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
      return chain.then(function () { state.queued = false; state.lastResult = 'saved'; M.renderStrip(); return changed; })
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
