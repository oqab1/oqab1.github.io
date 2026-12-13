/* Site navigation drawer. Injects a menu button and a side drawer on any page.
   Items marked soon:true render as plain text, never as a dead link. */
(function () {
  var ITEMS = [
    { label: 'Home', href: '/' },
    { label: 'Practice', href: '/oqab-games/' },
    { label: 'Vocabulary (300 words)', href: '/english-vocabulary/' },
    { label: 'MAP Training', href: '/map-training/' },
    { label: 'Skill Practice', href: '/skill-practice/' },
    { label: 'Grammar - Grade 7', href: '/grammar-grade-7/' },
    { label: 'Placement Diagnostic', href: '/diagnostic/' },
    { label: 'For parents', href: '/#parents' },
    { label: 'About Mr. Ahmed Oqab', href: '/about/' },
    { label: 'Suggestions', href: '/suggestions/' },
    { label: 'Sign in', href: '/account/', signin: true }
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
  function accountState() {
    try {
      var A = window.OQAccount;
      if (A && A.state) {
        var u = A.state.user;
        return { signedIn: !!u, code: (u && u.code) || '' };
      }
    } catch (e) {}
    try {
      var raw = localStorage.getItem('oqm-session');
      if (raw) { var m = JSON.parse(raw); if (m && (m.code || m.uid)) return { signedIn: true, code: m.code || '' }; }
    } catch (e) {}
    return { signedIn: false, code: '' };
  }
  var ST = accountState();
  var signinRow = null;
  function paintSignin(st) {
    if (!signinRow) return;
    var a = signinRow.querySelector('a');
    if (!a) return;
    a.textContent = st.signedIn ? 'Sign out' : 'Sign in';
    var code = signinRow.querySelector('.code');
    if (st.signedIn && st.code) {
      if (!code) { code = document.createElement('span'); code.className = 'code'; signinRow.appendChild(code); }
      code.textContent = st.code;
    } else if (code) { code.remove(); }
  }
  paintSignin(ST);
  ITEMS.forEach(function (it) {
    if (it.hidden) return;
    if (it.signin) {
      it = { label: ST.signedIn ? 'Sign out' : 'Sign in', href: '/account/' };
      it.isSignin = true;
    }
    var li = document.createElement('li');
    if (it.soon) {
      var s = document.createElement('div');
      s.className = 'soon';
      s.innerHTML = '<span></span><span class="tag">Coming soon</span>';
      s.firstChild.textContent = it.label;
      li.appendChild(s);
    } else {
      var a = document.createElement('a');
      a.href = it.href;
      a.textContent = it.label;
      if (current(it.href)) a.setAttribute('aria-current', 'page');
      li.appendChild(a);
      if (it.isSignin) signinRow = li;
    }
    ul.appendChild(li);
  });

  var host = document.querySelector('header.top') || document.querySelector('header.mt-top') || document.querySelector('header.hero') || document.querySelector('header');

  // ---- brand: the emblem and the wordmark, from this one shared component ----
  var brand = null;
  if (!document.querySelector('.oqbrand')) {
    brand = document.createElement('a');
    brand.className = 'oqbrand';
    brand.href = '/';
    brand.setAttribute('aria-label', 'Oqab English - home');
    brand.innerHTML = '<img class="oqbrand-mark" src="/assets/logo/header-56-3x.png" srcset="/assets/logo/header-56-3x.png 3x" width="56" height="56" alt="Oqab English logo" decoding="async">' +
      '<span class="oqbrand-word"><span class="oqbrand-o">Oqab</span> <span class="oqbrand-e">English</span></span>';
  }
  // the emblem has no tile behind it, so the wordmark must follow the surface it sits on
  function surfaceIsDark(el) {
    var node = el;
    while (node && node.nodeType === 1) {
      var bg = getComputedStyle(node).backgroundColor || '';
      var m = bg.match(/rgba?\(([^)]+)\)/);
      if (m) {
        var p = m[1].split(',').map(function (v) { return parseFloat(v); });
        if (p.length < 4 || p[3] > 0.35) {
          return (0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]) < 140;
        }
      }
      node = node.parentElement;
    }
    return false;
  }
  if (host) {
    host.classList.add('oq-has-brand');
    if (surfaceIsDark(host)) host.classList.add('oq-brand-on-dark');
    btn.className = 'oqnav-btn in';
    // a real spacer element, so the page's own header content always starts below the
    // band no matter how that page styles its own header
    var band = document.createElement('div');
    band.className = 'oqnav-band';
    band.setAttribute('aria-hidden', 'true');
    host.insertBefore(band, host.firstChild);
    if (brand) host.insertBefore(brand, host.firstChild);
    host.insertBefore(btn, brand ? brand.nextSibling : host.firstChild);
  } else {
    // pages with no header of their own get a slim brand bar at the top
    var bar = document.createElement('div');
    bar.className = 'oqbrand-bar';
    if (brand) bar.appendChild(brand);
    btn.className = 'oqnav-btn in';
    bar.appendChild(btn);
    document.documentElement.classList.add('oq-brandbar');
    document.body.insertBefore(bar, document.body.firstChild);
  }
  var noChip = document.documentElement.hasAttribute('data-no-chip');
  var chip = document.createElement('a');
  chip.className = 'oqnav-chip';
  chip.href = '/account/';
  function paintChip(st) {
    chip.textContent = st.signedIn ? (st.code ? st.code + ' \u00b7 Sign out' : 'Sign out') : 'Sign in';
    chip.setAttribute('aria-label', st.signedIn ? 'Signed in as ' + (st.code || 'student') + '. Open the account page.' : 'Sign in to a student account');
  }
  paintChip(ST);
  document.body.appendChild(ov);
  document.body.appendChild(nav);
  /* a games-style page has no site header of its own; its top bar is the place for the chips */
  var chipHost = host || document.querySelector('.nav, #main-header, .topbar');
  if (!noChip) { if (chipHost) chipHost.appendChild(chip); else document.body.appendChild(chip); }

  var closeBtn = nav.querySelector('.oqnav-close');
  var lastFocus = null;

  function focusables() {
    return Array.prototype.slice.call(nav.querySelectorAll('a[href], button:not([disabled])'));
  }
  function open() {
    lastFocus = document.activeElement;
    renderTools();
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

  // ---- page tools in the drawer ----
  // A page registers its own controls here (text size, sound, dark mode) instead of
  // floating a "..." panel under the header. OQNavTools() returns an array of
  // { label, on, run }.
  var toolsBox = document.createElement('div');
  toolsBox.className = 'oqnav-tools';
  toolsBox.hidden = true;
  nav.insertBefore(toolsBox, nav.querySelector('.oqnav-wa'));
  function renderTools() {
    var list = [];
    try { if (typeof window.OQNavTools === 'function') list = window.OQNavTools() || []; } catch (e) { list = []; }
    toolsBox.innerHTML = '';
    if (!list.length) { toolsBox.hidden = true; return; }
    var h = document.createElement('h3');
    h.textContent = 'Page tools';
    toolsBox.appendChild(h);
    list.forEach(function (t) {
      if (!t || !t.label) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'oqnav-tool' + (t.on ? ' on' : '');
      b.textContent = t.label;
      b.addEventListener('click', function () {
        try { if (t.run) t.run(); } catch (e) {}
        close();
      });
      toolsBox.appendChild(b);
    });
    toolsBox.hidden = false;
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
      tchip.textContent = st.isTeacher ? 'Teacher tools' : 'Teacher';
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

  /* games-style pages rebuild their own top bar, so the chips are put back into it
     whenever the bar is replaced */
  if (chipHost && !host) {
    var keepChips = function () {
      [noChip ? null : chip, tchip, tout].forEach(function (el) {
        if (el && el.parentNode !== chipHost) chipHost.appendChild(el);
      });
    };
    keepChips();
    new MutationObserver(keepChips).observe(chipHost, { childList: true });
  }

  nav.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a') : null;
    if (a) close();
  });
})();
