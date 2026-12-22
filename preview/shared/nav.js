/* Site navigation drawer. Injects a menu button and a side drawer on any page.
   Items marked soon:true render as plain text, never as a dead link. */
(function () {
  /* One header per page. A page that has been converted carries the header component
     (header.site-header); this runtime bar would be a second header above it, so it
     stands down and leaves the page alone. Every unconverted page has no .site-header
     and is unaffected. */
  try { if (document.querySelector('header.site-header')) return; } catch (e) {}
  var NAV_ITEMS = [
    { label: 'Home', href: '/' },
    { label: 'Quiz Sets', href: '/oqab-games/' },
    { label: 'Vocabulary', href: '/english-vocabulary/' },
    { label: 'MAP', href: '/map-training/' },
    { label: 'Skill Lessons', href: '/skill-practice/' },
    { label: 'Grammar', href: '/grammar-grade-7/' },
    { label: 'Community Quizzes', href: '/quizzes/' },
    { label: 'Diagnostic', href: '/diagnostic/' }
  ];
  var DRAWER_EXTRA = [
    { label: 'For parents', href: '/#parents' },
    { label: 'About Mr. Ahmed Oqab', href: '/about/' },
    { label: 'Suggestions', href: '/suggestions/' },
    { label: 'Privacy notice', href: '/privacy/' }
  ];
  var WA = 'https://wa.me/966599840950';
  var path = location.pathname.replace(/\/index\.html$/, '/');
  function current(href) {
    if (href === '/') return path === '/';
    if (href.indexOf('#') > -1) return false;
    return path.indexOf(href) === 0;
  }
  var btn = document.createElement('button');
  btn.className = 'oqnav-btn';
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Open menu');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'oqnav');
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';

  var ov = document.createElement('div');
  ov.className = 'oqnav-overlay';

  var nav = document.createElement('nav');
  nav.className = 'oqnav';
  nav.id = 'oqnav';
  nav.setAttribute('aria-label', 'Site menu');
  nav.setAttribute('aria-hidden', 'true');
  nav.innerHTML =
    '<div class="oqnav-head"><img class="oqnav-mark" src="/assets/logo/header-56-3x.png" width="44" height="44" alt="" decoding="async"><div class="t">Oqab English<span class="s">Mr. Ahmed Oqab</span></div>' +
    '<button type="button" class="oqnav-close" aria-label="Close menu">&times;</button></div><ul></ul>' +
    '<a class="oqnav-wa wa" href="' + WA + '" target="_blank" rel="noopener">WhatsApp +966 59 984 0950</a>';

  var ul = nav.querySelector('ul');
  var drawerAccountRow = null;
  function accountState() {
    try {
      var A = window.OQAccount;
      if (A && A.state) {
        var u = A.state.user;
        return { signedIn: !!u, code: (u && u.code) || '', name: (u && u.displayName) || '', photo: (u && u.photo) || '' };
      }
    } catch (e) {}
    try {
      var raw = localStorage.getItem('oqm-session');
      if (raw) { var m = JSON.parse(raw); if (m && (m.code || m.uid)) return { signedIn: true, code: m.code || '', name: m.displayName || '', photo: '' }; }
    } catch (e) {}
    return { signedIn: false, code: '' };
  }
  /* The account mark: the student's own picture when they have one, otherwise
     a person glyph. Never a single letter, never an initial taken from an
     email or a uid. */
  function accountAvatar(st, cls) {
    var span = document.createElement('span');
    span.className = cls;
    if (st && st.photo) {
      var img = document.createElement('img');
      img.src = st.photo; img.alt = '';
      img.style.cssText = 'width:100%;height:100%;border-radius:50%;object-fit:cover;object-position:center;display:block';
      span.appendChild(img);
    } else {
      span.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="width:60%;height:60%;fill:currentColor"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-4 0-7 2-7 4.5V21h14v-2.5C19 16 16 14 12 14z"/></svg>';
      /* size and shape come from the stylesheet, so the header and the drawer
         cannot drift apart */
      span.style.display = 'inline-flex'; span.style.alignItems = 'center'; span.style.justifyContent = 'center';
    }
    return span;
  }
  var ST = accountState();
  var signinRow = null;
  function paintSignin(st) {
    if (!signinRow) return;
    signinRow.innerHTML = '';
    var a = document.createElement('a');
    a.className = 'oqnav-acct';
    a.href = '/account/';
    if (st.signedIn) {
      a.style.display = 'flex'; a.style.alignItems = 'center'; a.style.gap = '.45rem'; a.style.flexWrap = 'wrap';
      a.appendChild(accountAvatar(st, 'oqnav-acct-av'));
      var t = document.createElement('span');
      t.textContent = st.name || 'My account';
      /* the name gets the room: it shortens with an ellipsis, the sign-out
         label keeps its width */
      t.style.cssText = 'flex:1 1 auto;min-width:0;white-space:normal;overflow-wrap:anywhere;line-height:1.2';
      a.appendChild(t);
      var out = document.createElement('span');
      out.className = 'oqnav-acct-out';
      out.style.cssText = 'flex:0 0 auto;margin-left:.3rem;white-space:nowrap;font-size:.85em';
      out.textContent = 'Sign out';
      a.appendChild(out);
      a.setAttribute('aria-label', 'Signed in as ' + (st.name || 'your account') + '. Open the account page.');
    } else {
      a.textContent = 'Sign in';
      a.setAttribute('aria-label', 'Sign in to a student account');
    }
    signinRow.appendChild(a);
  }
  function addRow(it, extraClass) {
    var li = document.createElement('li');
    var a = document.createElement('a');
    a.href = it.href;
    a.textContent = it.label;
    if (extraClass) a.className = extraClass;
    if (current(it.href)) a.setAttribute('aria-current', 'page');
    li.appendChild(a);
    ul.appendChild(li);
    return li;
  }
  NAV_ITEMS.forEach(function (it) { addRow(it); });
  DRAWER_EXTRA.forEach(function (it) { addRow(it); });
  drawerAccountRow = document.createElement('li');
  drawerAccountRow.className = 'oqnav-account';
  ul.appendChild(drawerAccountRow);
  signinRow = drawerAccountRow;
  paintSignin(ST);
  /* ---- one header for the whole site ----
     Every page gets the same two rows: a 64px bar with the menu button, the
     emblem and wordmark centred and the account slot on the right, then one row
     of section links with the current page marked. No page title, no second icon. */
  document.documentElement.classList.add('oq-unified');

  var head = document.createElement('header');
  head.className = 'oqhead';
  head.setAttribute('role', 'banner');

  var barEl = document.createElement('div');
  barEl.className = 'oqhead-bar';

  btn.className = 'oqhead-menu';
  barEl.appendChild(btn);

  /* Variant B: a visible desktop row of the main sections inside the same bar.
     Secondary sections stay in the menu under More. Hidden below 900px, so the
     phone header is unchanged. */
  var inline = document.createElement('nav');
  inline.className = 'oqhead-inline';
  inline.setAttribute('aria-label', 'Main sections');
  ['Home|/', 'Quiz Sets|/oqab-games/', 'Vocabulary|/oqab-games/#vocab-teams', 'MAP|/map-training/', 'Grammar|/grammar-grade-7/'].forEach(function (pair) {
    var bits = pair.split('|');
    var a = document.createElement('a');
    a.href = bits[1];
    a.textContent = bits[0];
    if (current(bits[1])) a.setAttribute('aria-current', 'page');
    inline.appendChild(a);
  });
  barEl.appendChild(inline);


  var brand = document.createElement('a');
  brand.className = 'oqbrand';
  brand.href = '/';
  brand.setAttribute('aria-label', 'Oqab English - home');
  brand.innerHTML = '<img class="oqbrand-mark" src="/assets/logo/header-56-3x.png" srcset="/assets/logo/header-56-3x.png 3x" width="56" height="56" alt="Oqab English logo" decoding="async">' +
    '<span class="oqbrand-word"><span class="oqbrand-o">Oqab</span> <span class="oqbrand-e">English</span></span>';
  barEl.appendChild(brand);

  var right = document.createElement('div');
  right.className = 'oqhead-right';
  barEl.appendChild(right);

  /* One 64px bar and nothing under it: the eight sections live in the menu.
     On desktop a More control in the bar opens that same menu, so no link is
     reachable only by guessing. */
  var more = document.createElement('button');
  more.type = 'button';
  more.className = 'oqhead-more';
  more.textContent = 'More';
  more.setAttribute('aria-haspopup', 'true');
  more.setAttribute('aria-controls', 'oqnav');
  more.addEventListener('click', function () { open(); });
  right.appendChild(more);

  head.appendChild(barEl);
  document.body.insertBefore(head, document.body.firstChild);

  var noChip = false;   /* the account slot is part of the one header, on every page */
  var chip = document.createElement('a');
  chip.href = '/account/';
  if (!noChip) right.appendChild(chip);
  function paintChip(st) {
    if (noChip) return;
    chip.className = st.signedIn ? 'oqhead-acct on' : 'oqhead-acct';
    chip.innerHTML = '';
    if (st.signedIn) {
      chip.appendChild(accountAvatar(st, 'oqhead-av'));
      chip.setAttribute('aria-label', 'Signed in as ' + (st.name || 'your account') + '. Open the account page.');
      chip.title = st.name || '';
    } else {
      chip.textContent = 'Sign in';
      chip.setAttribute('aria-label', 'Sign in to a student account');
    }
  }
  paintChip(ST);

  document.body.appendChild(ov);
  document.body.appendChild(nav);
  var chipHost = right;

  var closeBtn = nav.querySelector('.oqnav-close');
  var lastFocus = null;

  function focusables() {
    return Array.prototype.slice.call(nav.querySelectorAll('a[href], button:not([disabled])'));
  }
  function open() {
    lastFocus = document.activeElement;
    ov.classList.add('open');
    nav.classList.add('open');
    nav.setAttribute('aria-hidden', 'false');
    btn.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
    // the header band travels with the drawer by exactly the drawer's width
    var w = Math.round(nav.getBoundingClientRect().width) || 0;
    document.documentElement.style.setProperty('--oqnav-shift', w + 'px');
    document.documentElement.classList.add('oq-drawer-open');
    closeBtn.focus();
  }
  function close() {
    ov.classList.remove('open');
    nav.classList.remove('open');
    nav.setAttribute('aria-hidden', 'true');
    btn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
    document.documentElement.classList.remove('oq-drawer-open');
    var back = (lastFocus && lastFocus.focus && lastFocus !== document.body) ? lastFocus : btn;
    back.focus();
  }

  btn.addEventListener('click', open);
  ov.addEventListener('click', close);
  closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', function (e) {
    if (!nav.classList.contains('open')) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') {
      var f = focusables();
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  var lastSig = ST.signedIn + ':' + ST.code;
  function checkState() {
    var st = accountState();
    var sig = st.signedIn + ':' + st.code;
    if (sig === lastSig) return;
    lastSig = sig; paintSignin(st); if (!noChip) paintChip(st);
  }
  setInterval(checkState, 1500);
  document.addEventListener('oq-account-ready', checkState);
  document.addEventListener('oq:identity', checkState);
  document.addEventListener('oq-account-state', checkState);


  // a sign-in that replaces the other identity says so in one line
  function oqIdentityNotice(text) {
    var el = document.getElementById('oq-identity-notice');
    if (!el) {
      el = document.createElement('div');
      el.id = 'oq-identity-notice';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.style.cssText = 'position:fixed;z-index:120;inset-inline:0;top:0;margin:.4rem auto;max-width:min(92vw,34rem);' +
        'background:#0b2545;color:#f6f2ea;border:1px solid #d39e3e;border-radius:.6rem;padding:.55rem .8rem;' +
        'font:600 .92rem/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,.25)';
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.hidden = false;
    clearTimeout(oqIdentityNotice._t);
    oqIdentityNotice._t = setTimeout(function () { el.hidden = true; }, 8000);
  }

  window.OQIdentityNotice = oqIdentityNotice;

  // ---- one teacher sign-in for the whole site ----
  // The chip only shows or hides things. firestore.rules decides what a teacher
  // may actually read or write, so hiding it is not the security boundary.
  if (!document.querySelector('#tbtn, [data-oqteacher]')) {
    var tchip = document.createElement('button');
    tchip.type = 'button';
    tchip.className = 'oqnav-chip oqteacher-chip';
    tchip.id = 'oqteacher-chip';
    tchip.setAttribute('data-oqteacher', '');
    tchip.textContent = 'Teacher';
    var tout = document.createElement('button');
    tout.type = 'button';
    tout.className = 'oqnav-chip oqteacher-out';
    tout.id = 'oqteacher-out';
    tout.textContent = 'Sign out';
    tout.hidden = true;

    var tmodal = document.createElement('div');
    tmodal.className = 'oqteacher-modal';
    tmodal.id = 'oqteacher-modal';
    tmodal.setAttribute('role', 'dialog');
    tmodal.setAttribute('aria-modal', 'true');
    tmodal.setAttribute('aria-label', 'Teacher sign-in');
    tmodal.hidden = true;
    tmodal.innerHTML =
      '<div class="oqteacher-box">' +
      '<h2>Teacher sign-in</h2>' +
      '<p class="oqteacher-lead">Sign in once. Teacher tools then appear in every section on this device.</p>' +
      '<label>Teacher email<input id="oqteacher-email" type="email" autocomplete="username" inputmode="email"></label>' +
      '<label>Password<input id="oqteacher-pass" type="password" autocomplete="current-password"></label>' +
      '<p class="oqteacher-err" id="oqteacher-err" role="alert"></p>' +
      '<div class="oqteacher-row"><button type="button" class="oqteacher-go" id="oqteacher-go">Sign in</button>' +
      '<button type="button" class="oqteacher-cancel" id="oqteacher-cancel">Cancel</button></div>' +
      '</div>';

    function place(el) {
      if (chipHost) chipHost.appendChild(el); else document.body.appendChild(el);
    }
    place(tchip); place(tout);
    document.body.appendChild(tmodal);

    function showTeacher(st) {
      tchip.hidden = !st.isTeacher;
      tchip.textContent = 'Teacher';
      tchip.classList.toggle('on', !!st.isTeacher);
      tout.hidden = !st.isTeacher;
      document.documentElement.classList.toggle('oq-teacher-mode', !!st.isTeacher);
      // a teacher is not a student: hide the student sign-in chip while teacher mode is on
      try { chip.hidden = !!st.isTeacher; } catch (e) {}
    }
    function openTeacher() {
      if (window.OQTeacher && OQTeacher.state.isTeacher) {
        // a page that owns its own teacher tools (Vocabulary) can take over here
        if (typeof window.OQTeacherPanel === 'function') { window.OQTeacherPanel(); return; }
        location.href = '/teacher/'; return;
      }
      var e = document.getElementById('oqteacher-err');
      if (e) e.textContent = '';
      tmodal.hidden = false;
      var f = document.getElementById('oqteacher-email');
      if (f) f.focus();
    }
    function closeTeacher() { tmodal.hidden = true; }
    tchip.addEventListener('click', openTeacher);
    tout.addEventListener('click', function () {
      if (window.OQTeacher) OQTeacher.signOut().then(function () { tmodal.hidden = true; });
    });
    document.getElementById('oqteacher-cancel').addEventListener('click', closeTeacher);
    tmodal.addEventListener('click', function (e) { if (e.target === tmodal) closeTeacher(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !tmodal.hidden) closeTeacher(); });
    document.getElementById('oqteacher-go').addEventListener('click', function () {
      var email = (document.getElementById('oqteacher-email').value || '').trim();
      var pass = document.getElementById('oqteacher-pass').value || '';
      var err = document.getElementById('oqteacher-err');
      var go = document.getElementById('oqteacher-go');
      if (!email || !pass) { err.textContent = 'Type the teacher email and password.'; return; }
      go.disabled = true; err.textContent = 'Signing in…';
      OQTeacher.signIn(email, pass).then(function (st) {
        go.disabled = false;
        if (st.isTeacher) {
          closeTeacher(); document.getElementById('oqteacher-pass').value = '';
          if (st.notice) oqIdentityNotice(st.notice);
        }
        else err.textContent = 'This account is not a teacher on this site.';
      }).catch(function (e2) {
        go.disabled = false;
        var m = (e2 && e2.code) || '';
        if (m.indexOf('auth/wrong-password') > -1 || m.indexOf('auth/invalid-credential') > -1) err.textContent = 'That email and password did not match.';
        else if (m.indexOf('auth/too-many-requests') > -1) err.textContent = 'Too many attempts. Wait a few minutes and try again.';
        else if (m.indexOf('auth/network-request-failed') > -1) err.textContent = 'No connection. Check the network and try again.';
        else err.textContent = e2.message || 'Could not sign in.';
      });
    });
    showTeacher({ isTeacher: false });
    if (window.OQTeacher) OQTeacher.onChange(showTeacher);
  }

  /* ---- Practice page wording: the sets page says "on this device" in its own
     code, so the shared header keeps the sentence true when a student is signed in
     without touching that page. Only runs on the Practice app. ---- */
  /* ---- the account layer, on every page that loads this file ----
     This used to be gated on the path containing /oqab-games, which silently
     left the preview's pages - and the root-level quizzes pages - with no
     session at all: a signed-in student saw "sign in" and a saved quiz was only
     a device draft. A page that must not have the account layer sets
     window.OQ_NO_ACCOUNT before this file, and nothing else decides for it. */
  (function injectAccount() {
    if (window.OQ_NO_ACCOUNT) return;
    if (document.querySelector('script[src*="shared/account.js"]')) return;
    var me = document.querySelector('script[src*="shared/nav.js"]');
    var base = me && me.src ? me.src.replace(/nav\.js.*$/, '') : '/shared/';
    var acc = document.createElement('script');
    acc.src = base + 'account.js';
    acc.defer = true;
    document.head.appendChild(acc);
  })();

  if (location.pathname.indexOf('/oqab-games') >= 0) {
    function signedIn() { return !!accountState().signedIn; }
    function fixWording() {
      var on = signedIn();
      var from = on ? 'on this device' : 'to your account';
      var to = on ? 'to your account' : 'on this device';
      var walk = document.querySelectorAll('p, span, div');
      for (var i = 0; i < walk.length; i++) {
        var el = walk[i];
        if (el.children.length > 1) continue;
        var t = el.textContent || '';
        if (t.length > 160) continue;
        if (t.indexOf('Progress is saved ' + from + '.') >= 0) {
          el.textContent = t.replace('Progress is saved ' + from + '.', 'Progress is saved ' + to + '.');
        } else if (/^\d+ games? saved /.test(t.trim()) && t.indexOf('saved ' + from + '.') >= 0) {
          el.textContent = t.replace('saved ' + from + '.', 'saved ' + to + '.');
        }
      }
    }
    try { new MutationObserver(fixWording).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
    document.addEventListener('oq-account-ready', fixWording);
    document.addEventListener('oq:identity', fixWording);
    setInterval(fixWording, 1500);
    fixWording();
  }

  nav.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a') : null;
    if (a) close();
  });
})();
