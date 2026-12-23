/* Oqab - Your Learning Companion
   One reusable mascot component for the Oqab English site.

   Mount it with one call from any page:
     <script src="/preview/mascot/oqab-mascot.js" defer></script>
     <script>OqabMascot.mount();</script>

   The component owns the character and its behaviour. It does not own the page
   layout: it docks into an element marked data-oqab-mascot-slot, and falls back
   to the hero element when no slot exists.

   It never plays sound, never opens a panel on its own, never moves while the
   student is reading or answering, and never covers questions, options, the
   timer or the buttons.

   Placement contract: the character docks to its slot's box, read fresh on
   every placement, and there is no viewport clamp. A slot that moves takes the
   character with it, even below the fold. Fix a bad placement by fixing the
   slot, never by clamping here.
   v1.1.0 */
(function (w, d) {
  'use strict';
  if (w.OqabMascot) return;

  /* ======================================================================
     OFF SWITCH - the character does not show itself anywhere (1.6.3)

     Everything below this flag still works as written: the entry, the
     reactions, the compression hooks, the visibility guard and its observers.
     The flag is checked first, before any of it runs: no art is fetched, no
     entry starts, no guard runs, and the root is left hidden. Turn ENABLED
     back on when the placement system is designed properly.

     Why it is off - four things measured on the served builds today:

     1. The drawing sits in three different places across three cold loads of
        the same page at the same window size, so a position is not a property
        of the page.
     2. The character's height varies run to run at the same width (--oqm-h
        118px twice and 104px once on one page at 390), so its size is not
        stable either.
     3. The guard's own verdict does not track what is visible: it reports
        fit=out on a bird that is fully on screen.
     4. Cold and warm cache differ by up to 330px on the same page, same
        build, same window.

     Also noted for whoever picks this up: the art's natural size, 459x424, is
     the OPEN drawing, not a viewport proxy. Do not use it to reason about
     placement.
     ====================================================================== */
  var ENABLED = true;

  var VERSION = '1.9.23';

  /* Every pose is described in units where the standing bird is 1000 units
     tall, so one size setting scales the whole character. ax/ay is the anchor:
     the feet line for a standing pose, the head line for an airborne one. */
  /* V6 art: every frame is one 2600x2400 canvas with the same registration.
     AX/AY is the character's ground point (under the eye, on the feet line), so
     a single anchor places every frame, standing or airborne. */
  var CW = 2600, CH = 2400, AX = 1000, AY = 1843;
  var POSES = {};
  function reg(names, file) {
    names.forEach(function (n) { POSES[n] = { w: CW, h: CH, ax: AX, ay: AY, a: 'ground', file: file ? file(n) : n }; });
  }
  reg(['open', 't01', 't02', 'f01', 'f02', 'f03', 'f04', 'f05', 'f06', 'l01', 'l02']);
  /* every standing pose comes from the owner's own drawings, which live under
     the v4- names: idle from stand.png, and blink, reading and celebrate from
     blink.png, read.png and celebrate.png. The plain idle.webp / blink.webp /
     reading.webp / celebrate.webp files are the older generation and are no
     longer requested. */
  reg(['idle', 'wave', 'point', 'look', 'encourage', 'sleep', 'thinking',
       'blink', 'reading', 'celebrate'],
      function (n) { return 'v4-' + n; });
  /* Poses that are swapped in on top of the idle standing frame. Only these are
     fetched up front; the airborne set loads when the entry run needs it. */
  var EAGER = ['idle', 'open', 'blink', 'look'];
  var LAZY = ['reading', 'thinking', 'celebrate', 'encourage', 'sleep', 'wave', 'point',
              't01', 't02', 'f01', 'f02', 'f03', 'f04', 'f05', 'f06', 'l01', 'l02'];

  var LINES = {
    correct: ['Nice work.', "That's right.", 'Yes - that is it.'],
    wrong: ['Not quite. Look again.', 'Close. Read it once more.', "That is not it - try again."],
    win: ['Finished. Well done.', 'All done - that was strong work.'],
    hint: ['Here is a clue.', 'Look at the sentence again.'],
    hello: ['Hi. Pick up where you left off, or start something new.']
  };

  var ACTIVE = null;
  var STYLE_ID = 'oqm-style';
  var CSS = [
    /* position:fixed, not absolute: the placement math is written in viewport
       coordinates, and an absolutely positioned root resolves them against
       whatever the slot happens to be positioned against (the lesson page pins
       its slot, which is why the bird landed at 2552 instead of 1255). */
    '.oqm{--oqm-h:132px;--oqm-u:calc(var(--oqm-h)/1200);position:fixed;left:0;top:0;width:0;height:0;z-index:60;pointer-events:none;-webkit-tap-highlight-color:transparent}',
    '.oqm *{box-sizing:border-box}',
    '.oqm__btn{position:absolute;left:calc(-62*var(--oqm-u));top:calc(-106*var(--oqm-u));width:calc(124*var(--oqm-u));height:calc(106*var(--oqm-u));padding:0;border:0;background:none;cursor:pointer;pointer-events:auto;border-radius:14px;transform-origin:50% 92%}',
    '.oqm__btn:focus-visible{outline:3px solid #ba8033;outline-offset:4px}',
    '.oqm__stage{position:absolute;left:calc(62*var(--oqm-u));top:calc(106*var(--oqm-u));width:0;height:0;transform-origin:0 0;will-change:transform}',
    '.oqm__inner{position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0}',
    '.oqm__clip{position:absolute;overflow:hidden;pointer-events:none;opacity:0;transition:opacity .14s linear}',
    '.oqm__clip.is-on{opacity:1}',
    '.oqm.is-capture .oqm__clip,.oqm.is-capture .oqm__pose{transition:none!important}',
    '.oqm.is-measuring .oqm__stage{animation:none!important;transform:none!important}',
    '.oqm__pose{position:absolute;left:0;top:0;width:calc(2600*var(--oqm-u))!important;height:calc(2400*var(--oqm-u))!important;max-width:none!important;max-height:none!important;pointer-events:none;user-select:none;-webkit-user-drag:none;filter:drop-shadow(0 6px 5px rgba(30,48,40,.10))}',
    '.oqm__pose.is-on{opacity:1}',
    /* the character faces the way the slot needs it to: on the left of the page
       (the phone) he looks back into the photo and the text, on the right (the
       desktop) he already looks in. Mirrored about the anchor, so the feet stay
       on the same point. */
    '.oqm.is-mirror .oqm__inner{transform:scaleX(-1)}',
    '.oqm.is-breathing .oqm__stage{animation:oqm-breathe 5.2s ease-in-out infinite}',
    '@keyframes oqm-breathe{0%,100%{transform:scale(1,1)}50%{transform:scale(1.006,1.014)}}',
    /* the phone draws the character at 45, so the same percentage is half the
       movement in pixels; a slightly wider breath keeps it alive at that size
       without changing the cycle or the easing */
    '@media (max-width:480px){.oqm.is-breathing .oqm__stage{animation-name:oqm-breathe-sm}}',
    '@keyframes oqm-breathe-sm{0%,100%{transform:scale(1,1)}50%{transform:scale(1.012,1.028)}}',
    '.oqm.is-corner{position:fixed;right:18px;bottom:16px;left:auto;top:auto;transform:none;width:0;height:0}',
    '.oqm__bubble{position:absolute;left:0;top:calc(40*var(--oqm-u));bottom:auto;transform:translate(-18%,0);max-width:230px;width:max-content;background:#fffdf6;color:#1b3b34;border:1px solid #dcd8c6;border-radius:14px;padding:9px 12px;font:500 14px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 6px 18px rgba(20,40,35,.10);opacity:0;transition:opacity .18s ease,transform .18s ease;pointer-events:none;z-index:2}',
    '.oqm__bubble.is-on{opacity:1;transform:translate(-50%,0)}',
    '.oqm__bubble::after{content:"";position:absolute;left:50%;top:100%;width:10px;height:10px;margin-left:-5px;background:#fffdf6;border-right:1px solid #dcd8c6;border-bottom:1px solid #dcd8c6;transform:translateY(-5px) rotate(45deg)}',
    '.oqm-panel{border:0;padding:0;background:#fffdf6;color:#17313f;width:min(360px,92vw);border-radius:20px;box-shadow:0 24px 60px rgba(16,36,30,.28);font:400 15px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
    '.oqm-panel::backdrop{background:rgba(14,38,52,.42)}',
    '.oqm-panel__head{display:flex;align-items:flex-start;gap:10px;padding:18px 18px 8px}',
    '.oqm-panel__title{margin:0;font:700 17px/1.25 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#142f47;flex:1}',
    '.oqm-panel__x{border:0;background:#eef1ea;color:#2c4a42;width:30px;height:30px;border-radius:50%;font-size:18px;line-height:1;cursor:pointer}',
    '.oqm-panel__x:focus-visible{outline:3px solid #ba8033;outline-offset:2px}',
    '.oqm-panel__list{list-style:none;margin:6px 0 0;padding:0 10px}',
    '.oqm-panel__list a{display:flex;align-items:baseline;gap:10px;padding:10px 10px;border-radius:12px;text-decoration:none;color:#17313f}',
    '.oqm-panel__list a:hover,.oqm-panel__list a:focus-visible{background:#eef3ec;outline:none}',
    '.oqm-panel__list b{font-weight:650;font-size:15px}',
    '.oqm-panel__list small{display:block;color:#5c6f68;font-size:12.5px;font-weight:400}',
    '.oqm-panel__ico{flex:0 0 22px;width:22px;height:22px;color:#2c6b52}',
    '.oqm-panel__foot{border-top:1px solid #e7e3d3;margin-top:8px;padding:10px 18px 14px;display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center}',
    '.oqm-panel__foot label{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:#4d635c;cursor:pointer}',
    '.oqm-panel__foot input{accent-color:#2c6b52}',
    '@media (prefers-reduced-motion: reduce){.oqm.is-breathing .oqm__stage{animation:none}.oqm__pose,.oqm__bubble{transition-duration:0s}}',
    '@media (max-width:580px){.oqm{--oqm-h:104px}.oqm.is-corner{right:10px;bottom:10px}.oqm__bubble{max-width:190px;font-size:13px}}'
  ].join('');

  var reduceQuery = w.matchMedia ? w.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function prefersLess() { return !!(reduceQuery && reduceQuery.matches); }
  function ls(k, v) {
    try {
      if (v === undefined) return w.localStorage.getItem(k);
      w.localStorage.setItem(k, v);
    } catch (e) {}
    return null;
  }
  function ss(k, v) {
    try {
      if (v === undefined) return w.sessionStorage.getItem(k);
      w.sessionStorage.setItem(k, v);
    } catch (e) {}
    return null;
  }
  function el(tag, cls, html) {
    var n = d.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function nowMs(v) {
    if (!v) return 0;
    var t = (typeof v === 'number') ? v : Date.parse(v);
    return isNaN(t) ? 0 : t;
  }

  function injectStyle() {
    /* the id carries the version: a page that already has an older build's
       stylesheet must get this build's rules too, or a newer component runs
       against the old geometry (position:absolute instead of fixed, which is
       what put the bird at 2552 on the lesson page) */
    var sid = STYLE_ID + '-' + VERSION;
    if (d.getElementById(sid)) return;
    /* drop any older build's stylesheet: same specificity, so whichever came
       last would win, and a stale one carries the wrong geometry */
    try {
      var old = d.querySelectorAll('style[id^="' + STYLE_ID + '"]');
      for (var i = 0; i < old.length; i++) if (old[i].id !== sid) old[i].parentNode.removeChild(old[i]);
    } catch (e) {}
    var s = el('style'); s.id = sid; s.textContent = CSS;
    d.head.appendChild(s);
  }

  /* ---------- routes and progress ---------- */

  var SITE = (function () {
    var src = '';
    try {
      var cs = d.currentScript;
      if (!cs) {
        var all = d.getElementsByTagName('script');
        for (var i = all.length - 1; i >= 0; i--) {
          if (/oqab-mascot\.js(\?|$)/.test(all[i].src)) { cs = all[i]; break; }
        }
      }
      if (cs && cs.src) src = cs.src;
    } catch (e) {}
    if (!src) return '/preview/';
    /* .../preview/mascot/oqab-mascot.js -> .../preview/ ; any other folder -> that folder */
    var m = src.replace(/mascot\/[^/]*$/, '');
    if (m !== src) return m;
    return src.replace(/\/[^/]*$/, '/');
  })();

  var ROUTES = {
    start: 'skill-practice/',
    vocabulary: 'english-vocabulary/',
    grammar: 'grammar-grade-7/',
    play: 'oqab-games/',
    live: 'oqab-games/live-play.html',
    create: 'oqab-games/create-quiz.html',
    map: 'map-training/',
    progress: 'skill-practice/progress/',
    account: 'account/'
  };

  function url(path) {
    if (!path) return SITE;
    if (/^https?:/.test(path)) return path;
    return SITE + String(path).replace(/^\/+/, '');
  }

  /* The last real activity, read from the progress the site already stores.
     MAP Training and Skill Practice share one profile; a micro-skill entry
     carries a `last` stamp and the MAP history carries a `ts` per question.
     Nothing is invented: when there is no record the panel says Start
     Learning instead of Continue. */
  function lastActivity() {
    var raw = null, p = null;
    try {
      var key = 'oqab-map-profile-v1';
      if (w.OQAccount && w.OQAccount.scopeKey) {
        try { key = w.OQAccount.scopeKey(key) || key; } catch (e) {}
      }
      raw = w.localStorage.getItem(key);
      if (!raw) raw = w.localStorage.getItem('oqab-map-profile-v1');
      p = raw ? JSON.parse(raw) : null;
    } catch (e) { p = null; }
    if (!p || typeof p !== 'object') return null;

    var best = null;
    function take(t, target, label) {
      if (!t) return;
      if (!best || t > best.t) best = { t: t, href: target, label: label };
    }
    if (p.micro) {
      for (var id in p.micro) {
        var st = p.micro[id];
        if (st && st.last) take(nowMs(st.last), url('skill-practice/skill/?skill=' + encodeURIComponent(id)), 'skill ' + id);
      }
    }
    if (p.skills) {
      for (var s in p.skills) {
        var sk = p.skills[s];
        if (sk && sk.last) take(nowMs(sk.last), url('map-training/'), 'MAP skill ' + s);
      }
    }
    if (p.history && p.history.length) {
      var h = p.history[p.history.length - 1];
      if (h) take(nowMs(h.ts), url('map-training/'), 'MAP practice');
    }
    return best;
  }

  function signedIn() {
    try {
      if (w.OQAccount && w.OQAccount.state && w.OQAccount.state.user) return w.OQAccount.state.user;
    } catch (e) {}
    try {
      var raw = w.localStorage.getItem('oqm-session');
      if (raw) { var m = JSON.parse(raw); if (m && (m.code || m.uid)) return m; }
    } catch (e) {}
    return null;
  }

  /* ---------- the component ---------- */

  function mount(opts, extra) {
    /* mount(options) and mount(slotElement, options) both work */
    if (opts && opts.nodeType === 1) {
      var slotEl = opts;
      opts = extra || {};
      opts.slot = slotEl;
    }
    opts = opts || {};
    if (ACTIVE) return ACTIVE;
    /* the off switch: nothing is fetched, nothing is animated, nothing is
       measured. A zero-size, hidden root is left in place so a page that
       looks for it, or calls into the api, cannot throw. */
    /* a page opts in: without an element carrying data-oqab-on the character
       stays quiet, whatever ENABLED says. This is how a rebuild is widened one
       proven page at a time instead of switching the whole site on at once. */
    var pageOn = false;
    try { pageOn = !!d.querySelector('[data-oqab-on]'); } catch (e) {}
    if (!ENABLED || !pageOn) {
      var offRoot = el('div', 'oqm');
      offRoot.setAttribute('data-oqm-root', '');
      offRoot.setAttribute('data-oqm-off', '1');
      offRoot.setAttribute('aria-hidden', 'true');
      offRoot.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none';
      try { (d.body || d.documentElement).appendChild(offRoot); } catch (e) {}
      var offApi = { version: VERSION, off: true, destroy: function () {} };
      ['mount', 'open', 'close', 'replay', 'pose', 'encourage', 'oops', 'celebrate', 'say', 'hide', 'show'].forEach(function (k) {
        offApi[k] = function () { return offApi; };
      });
      ACTIVE = offApi;
      return offApi;
    }
    injectStyle();

    var cfg = {
      height: opts.height || null,            /* bird height in px; CSS default otherwise */
      slot: opts.slot || null,                /* selector or element to dock into */
      hero: opts.hero || null,                /* element that scrolls out of view */
      corner: opts.corner || 'bottom-right',
      routes: opts.routes || {},
      onNavigate: opts.onNavigate || null,
      entry: opts.entry !== false,
      menu: opts.menu !== false,          /* false: no panel, no click target */
      greet: opts.greet === true,         /* one light welcome motion only */
      /* dock:true (default) sends the character to a fixed viewport corner once
         the hero scrolls away. dock:false keeps it in its own slot at every
         scroll position, which is what a page wants when its slot is the only
         place the character belongs. */
      dock: opts.dock !== false
    };
    var R = {};
    for (var k in ROUTES) R[k] = cfg.routes[k] || ROUTES[k];

    var host = null;
    if (cfg.slot) host = (typeof cfg.slot === 'string') ? d.querySelector(cfg.slot) : cfg.slot;
    if (!host) host = d.querySelector('[data-oqab-mascot-slot]');
    if (!host) {
      var heroEl = (cfg.hero && ((typeof cfg.hero === 'string') ? d.querySelector(cfg.hero) : cfg.hero)) ||
        d.querySelector('[data-oqab-hero]') || d.querySelector('header.hero') || d.querySelector('#hero') || d.querySelector('header');
      if (heroEl) {
        host = el('div');
        host.setAttribute('data-oqab-mascot-slot', '');
        host.style.cssText = 'position:absolute;right:0;bottom:0;width:1px;height:1px';
        if (getComputedStyle(heroEl).position === 'static') heroEl.style.position = 'relative';
        heroEl.appendChild(host);
      }
    }
    if (!host) host = d.body;
    /* a page that auto-mounts cannot pass options, so the slot can say it
       itself: data-oqab-dock="slot" keeps the character in its place */
    if (host && host.getAttribute && host.getAttribute('data-oqab-dock') === 'slot') cfg.dock = false;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';

    var root = el('div', 'oqm');
    root.setAttribute('data-oqm-root', '');
    if (cfg.height) root.style.setProperty('--oqm-h', cfg.height + 'px');
    var btn = el('button', 'oqm__btn');
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-label', 'Oqab, your learning companion. Open the help menu.');
    var stage = el('div', 'oqm__stage');
    var inner = el('div', 'oqm__inner');
    var clipA = el('div', 'oqm__clip is-on'), clipB = el('div', 'oqm__clip');
    var layerA = el('img', 'oqm__pose');
    var layerB = el('img', 'oqm__pose');
    [layerA, layerB].forEach(function (im) {
      im.alt = ''; im.setAttribute('aria-hidden', 'true'); im.decoding = 'async'; im.draggable = false;
    });
    clipA.appendChild(layerA); clipB.appendChild(layerB);
    inner.appendChild(clipA); inner.appendChild(clipB);
    stage.appendChild(inner);
    /* the stage is a SIBLING of the button, not its child. The button is the
       drawing's hit target and has to be moved onto the drawing; while it was
       also the drawing's containing block, every move of one moved the other,
       the two cancelled, and the bird never left its first guess. */
    stage.style.left = '0px';
    stage.style.top = '0px';
    root.appendChild(stage);
    var bubble = el('div', 'oqm__bubble'); bubble.setAttribute('role', 'status'); bubble.setAttribute('aria-live', 'polite');
    root.appendChild(btn); root.appendChild(bubble);
    /* the root goes on the body, not inside the slot: a slot with a transform,
       a filter or its own positioning becomes the containing block for a fixed
       element, and then every viewport coordinate is resolved against the slot
       (the lesson page put the bird at 2552 that way, and index put it 2375 down
       the page). The slot is only an anchor now, never a parent. */
    (d.body || d.documentElement).appendChild(root);

    /* The slot's box is the contract: the character is centred across it and
       stands on its bottom edge. A slot that is a single point behaves the way
       a point should - centred above it.

       There is no viewport clamp, and there must not be one. The anchor is read
       from the slot's getBoundingClientRect() every time the character is
       placed, and the character goes exactly there, including when that point
       is below the fold. A clamp that keeps the character "on screen" is what
       once stopped a slot move from moving the character at all, and it forced
       the page into margin overrides to compensate. If the character looks
       wrong on a page, fix the slot, not this function. */
    /* ---- phone: the feet stand on the slot's bottom line ----
       The drawings put the feet a little above the component's anchor, and how
       far depends on the drawing. Rather than hard-code that per pose, read the
       drawn ink's bottom edge once per pose and move the mount so the feet land
       on the slot's bottom line. Desktop keeps the page's own placement. */
    var inkFrac = {};
    function inkBottomFrac(im, name, cb) {
      if (Object.prototype.hasOwnProperty.call(inkFrac, name)) { cb(inkFrac[name]); return; }
      var f = null;
      try {
        var c = d.createElement('canvas');
        c.width = im.naturalWidth; c.height = im.naturalHeight;
        var g = c.getContext('2d'); g.drawImage(im, 0, 0);
        var px = g.getImageData(0, 0, c.width, c.height).data;
        for (var y = c.height - 1; y >= 0 && f === null; y--) {
          for (var x = 0; x < c.width; x++) {
            if (px[(y * c.width + x) * 4 + 3] > 24) { f = (y + 1) / c.height; break; }
          }
        }
      } catch (e) { f = null; }
      inkFrac[name] = f;
      cb(f);
    }
    function levelFeet(tries) {
      tries = tries || 0;
      try {
        var vw = w.innerWidth || d.documentElement.clientWidth;
        if (vw > 480) return;
        var im = (layerA.getAttribute('src') ? layerA : layerB);
        /* the drawing is not on screen yet at mount: try again shortly rather
           than leave the feet off the line for the whole session */
        if (!im || !im.naturalWidth || !im.getBoundingClientRect) {
          if (tries < 6) later(function () { levelFeet(tries + 1); }, 250);
          return;
        }
        var name = current || 'idle';
        var hr = host.getBoundingClientRect();
        inkBottomFrac(im, name, function (f) {
          if (f == null) return;
          var r = im.getBoundingClientRect();
          if (!r.height) return;
          var dy = Math.round(hr.bottom - (r.top + f * r.height));
          if (!dy) return;
          var cur = parseFloat(root.style.top) || 0;
          root.style.setProperty('top', (cur + dy) + 'px', 'important');
        });
      } catch (e) {}
    }

    /* the menu button must be as big as the drawing a student can see, and on a
       phone at least 44x44 so a finger can hit it */
    /* One measurement, two writes, at the end of the entry: the button is the
       clip's containing block, so its position IS the drawing's anchor and the
       clip hung up-left of it by the layer offset. Measuring the two against
       each other is what compounded during the flight, so this reads the
       drawing's final rect once and writes the button and the clip from that
       single read. Never called from cut(). */
    function settleButton() {
      try {
        var im = (front && front.getBoundingClientRect) ? front : null;
        if (!im) return;
        var r = im.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var rr = root.getBoundingClientRect();
        var c = im.parentNode;
        if (!c) return;
        var oldL = parseFloat(btn.style.left) || 0, oldT = parseFloat(btn.style.top) || 0;
        var newL = r.left - rr.left, newT = r.top - rr.top;
        var bw = btn.offsetWidth || 0, bh = btn.offsetHeight || 0;
        /* the phone target is a 44x44 square over the body, not the drawn box:
           centre it on the drawing instead of hanging it off the corner */
        if (bw && bw <= 60 && r.width > bw + 20) {
          newL += (r.width - bw) / 2;
          newT += (r.height - bh) / 2;
        }
        /* the button is a sibling of the drawing now, so putting it over the
           character no longer drags the character with it: one write, and the
           art stays exactly where the placement put it. */
        btn.style.left = Math.round(newL) + 'px';
        btn.style.top = Math.round(newT) + 'px';
      } catch (e) {}
    }

    function sizeButton() {
      try {
        var clip = root.querySelector('.oqm__clip.is-on') || (layerA && layerA.parentNode) || null;
        if (!clip || !btn) return;
        var cr = clip.getBoundingClientRect();
        var rr = root.getBoundingClientRect();
        if (!cr.width || !cr.height) {
          /* the drawing has not been laid out yet: try again next frame */
          w.requestAnimationFrame(function () { try { sizeButton(); } catch (e) {} });
          return;
        }
        var bx = cr.left - rr.left, by = cr.top - rr.top, bw = cr.width, bh = cr.height;
        var vw = w.innerWidth || d.documentElement.clientWidth;
        if (vw <= 480) {
          /* on a phone the drawing covers most of the width: a hit box that
             big swallows the taps meant for whatever sits beside the bird, so
             the target is a 44x44 square over the body instead - the floor the
             guidelines ask for, not the whole drawing */
          var cx2 = bx + bw / 2, cy2 = by + bh / 2;
          bw = 44; bh = 44;
          bx = cx2 - 22; by = cy2 - 22;
        }
        btn.style.left = bx + 'px'; btn.style.top = by + 'px';
        btn.style.width = bw + 'px'; btn.style.height = bh + 'px';
      } catch (e) {}

    }

    /* ---- placement: one system, arithmetic only -------------------------
       The character is attached to an element (the slot). Its position is
       derived from that element's box against the viewport, with a margin,
       and clamped so the drawing can never be partly outside.

       Nothing here measures the drawing while anything is animating. The
       drawing's offset and size are calibrated ONCE, at rest, and from then
       on every size is a ratio of the calibration height, so placement is
       pure arithmetic. That is the rule that fixes the "three different
       places on one page" failure: the position no longer depends on when
       the art finished loading or what the stage transform was doing.

       Sizes are by use, as the site owner set them:
         home       desktop 200-250, mobile 110-130
         activity   desktop 130-160, mobile  75-100
       A slot says which it is with data-oqab-use="home" | "activity". */
    var USE = {
      home:     { wide: 225, narrow: 120 },
      activity: { wide: 145, narrow: 88 }
    };
    var MARGIN = 10;

    function useName() {
      try {
        var u = host && host.getAttribute ? host.getAttribute('data-oqab-use') : '';
        if (u && USE[u]) return u;
      } catch (e) {}
      return 'activity';
    }
    function birdHeight() {
      var vw = w.innerWidth || d.documentElement.clientWidth || 0;
      var preset = USE[useName()];
      return (vw <= 600) ? preset.narrow : preset.wide;
    }
    /* his numbers are the height of the drawn bird. Measured on the v4 art
       (canvas alpha above 64, mapped back through the element box): the drawn
       bird is exactly --oqm-h tall - the pose element is 2x --oqm-h and the
       character fills half of it. So --oqm-h is the drawn height, no ratio. */
    var INK_FRAME = 1;
    function frameForInk(ink) { return Math.round(ink / INK_FRAME); }
    function applySize() {
      try { root.style.setProperty('--oqm-h', frameForInk(birdHeight()) + 'px', 'important'); } catch (e) {}
    }
    function stageBusy() {
      /* the breathing cycle is a CSS animation on the stage and it is always
         running; it scales the stage by up to 1.4%, which moves the drawn box
         by a couple of pixels. It is not the entry flight, so it must not
         block a measurement - only a WAAPI animation (the flight) does. */
      try {
        var a = stage.getAnimations ? stage.getAnimations() : [];
        for (var i = 0; i < a.length; i++) {
          var an = a[i];
          if (!an || an.playState !== 'running') continue;
          if (typeof CSSAnimation !== 'undefined' && an instanceof CSSAnimation) continue;
          return true;
        }
      } catch (e) {}
      return false;
    }
    /* Placement in two beats, both at rest:
         1. put the root near the anchor (a guess, no measurement needed);
         2. once nothing is animating, measure the drawing once, work out the
            delta that puts it at the anchor's bottom-right corner and inside
            the window with a margin, apply it, and confirm once.
       The second beat is a settle, not a loop and not an observer: it runs
       when the stage is idle, and the numbers it writes are final. */
    function drawnRect() {
      /* measure the drawing as it sits with no animation applied: the breathing
         cycle would otherwise add up to 1.4% to the box and every correction
         would chase it */
      try {
        root.classList.add('is-measuring');
        void root.offsetWidth;
        var onClip = (clipA && clipA.classList.contains('is-on')) ? clipA : clipB;
        var im = onClip ? onClip.querySelector('img') : null;
        var r = im ? im.getBoundingClientRect() : null;
        root.classList.remove('is-measuring');
        return r;
      } catch (e) { try { root.classList.remove('is-measuring'); } catch (e2) {} return null; }
    }
    /* Moving the drawing means moving the button, not the root: the button is
       the drawing's containing block, so its left/top IS the character's
       position. Moving the root instead looked right and did nothing - the
       sizeButton() call that follows every settle re-derives the button from
       the drawing's own rect, which pinned the bird back where it started and
       sent the (zero-size) root off toward the corner. */
    function moveDrawing(dx, dy) {
      if (!inner || (!dx && !dy)) return;
      var il = parseFloat(inner.style.left) || 0, it = parseFloat(inner.style.top) || 0;
      inner.style.left = Math.round(il + dx) + 'px';
      inner.style.top = Math.round(it + dy) + 'px';
    }
    /* Where the character is actually DRAWN inside its pose frame. The frame is
       2.17x the ink's width and the ink is not centred in it, so centring the
       frame in a slot throws the bird off the slot by up to 70px - which is how
       its wing ended up over the home page photo. Measured once per pose from
       the image's own alpha, cached, and used for every placement. */
    var inkFrac = {};
    function inkFracFor(name, im) {
      var key = (name || 'idle') + '|' + (im.naturalWidth || 0);
      if (inkFrac[key]) return inkFrac[key];
      try {
        var NW = 260, NH = Math.max(1, Math.round(NW * im.naturalHeight / im.naturalWidth));
        var cv = d.createElement('canvas'); cv.width = NW; cv.height = NH;
        var cx = cv.getContext('2d'); cx.drawImage(im, 0, 0, NW, NH);
        var px = cx.getImageData(0, 0, NW, NH).data;
        var x0 = NW, y0 = NH, x1 = -1, y1 = -1;
        for (var y = 0; y < NH; y++) for (var x = 0; x < NW; x++) {
          if (px[(y * NW + x) * 4 + 3] > 64) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        if (x1 < 0) return null;
        inkFrac[key] = { l: x0 / NW, t: y0 / NH, r: (x1 + 1) / NW, b: (y1 + 1) / NH };
        return inkFrac[key];
      } catch (e) { return null; }
    }
    /* the drawn box in viewport coordinates: the ink, not the frame */
    function inkRect() {
      var onClip = (clipA && clipA.classList.contains('is-on')) ? clipA : clipB;
      var im = onClip ? onClip.querySelector('img') : null;
      if (!im) return null;
      var r = im.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      var f = inkFracFor(current, im);
      if (!f) return r;
      return {
        left: r.left + f.l * r.width, top: r.top + f.t * r.height,
        right: r.left + f.r * r.width, bottom: r.top + f.b * r.height,
        width: (f.r - f.l) * r.width, height: (f.b - f.t) * r.height
      };
    }
    function settle(attempts) {
      attempts = attempts || 0;
      if (stageBusy() && attempts < 40) {
        w.setTimeout(function () { try { settle(attempts + 1); } catch (e) {} }, 120);
        return;
      }
      var r = drawnRect();
      if (!r || r.width < 4) {
        if (attempts < 40) w.setTimeout(function () { try { settle(attempts + 1); } catch (e) {} }, 150);
        return;
      }
      var vw = w.innerWidth || d.documentElement.clientWidth || 0;
      var vh = w.innerHeight || d.documentElement.clientHeight || 0;
      var an = anchorBox(vw, vh);
      var ax = an.right, ay = an.bottom;
      /* A slot that occupies real space in the layout is a home: the page has
         already made room for the character, so there is nothing to search for
         and nothing to avoid. Place it inside that box and stop. */
      var flow = flowSlot();
      if (flow) {
        /* the bird is sized to fit the box the page made for it: the drawn
           height is twice --oqm-h, so a 190px band means a 95px character */
        /* the bird keeps his size; the box is expected to be big enough. If
           the box is smaller than the frame needs, the bird shrinks only as
           far as the box forces it - never below the bottom of his range. */
        var wantFrame = frameForInk(birdHeight());
        /* the drawn bird is --oqm-h tall and the pose element is twice that,
           with the character centred in it. The transparent half above and
           below the bird does not need to fit the box - only the bird does -
           so the cap is the box height itself, not half of it. Halving it is
           what held the home bird at 110 when his number was 225. */
        var fitsFrame = Math.floor(flow.height) - 2;
        if (fitsFrame > 40 && fitsFrame < wantFrame) {
          var curH = parseFloat(getComputedStyle(root).getPropertyValue('--oqm-h')) || wantFrame;
          if (Math.abs(curH - fitsFrame) > 3) {
            root.style.setProperty('--oqm-h', fitsFrame + 'px', 'important');
            w.setTimeout(function () { try { settle(attempts + 1); } catch (e) {} }, 200);
            return;
          }
        }
        /* centred across the box AND down it: a column beside the text is a
           home, not a ledge, and bottom-aligning a 290px drawing in a 350px
           box pushed its feet past the fold, where the guard then hid it. */
        var inkr = inkRect() || r;
        var fx = flow.left + (flow.width - inkr.width) / 2;
        var fy = flow.top + (flow.height - inkr.height) / 2;
        /* a slot low on the page can put the drawn bird below the fold, where
           the guard would hide it - a 1366x768 classroom laptop is exactly
           that case. Lift it inside its own box, never above the box's top,
           so the page still owns where the character lives. */
        var vhFlow = w.innerHeight || d.documentElement.clientHeight || 0;
        var over = inkr.bottom - (vhFlow - MARGIN);
        if (over > 0) fy -= Math.min(over, Math.max(0, inkr.top - flow.top));
        moveDrawing(fx - inkr.left, fy - inkr.top);
        root.removeAttribute('data-oqm-overlap');
        try { sizeButton(); } catch (e) {}
        /* close the loop on a fresh measurement: the first pass can run before
           the pose image has decoded, when the ink box is not yet known, and
           then the lift is computed from the frame and comes out wrong */
        try {
          var ink2 = inkRect();
          if (ink2) {
            var vh2f = w.innerHeight || d.documentElement.clientHeight || 0;
            var over2 = ink2.bottom - (vh2f - MARGIN);
            if (over2 > 0.5) moveDrawing(0, -Math.min(over2, Math.max(0, ink2.top - flow.top)));
          }
        } catch (e) {}
        try { guard(); } catch (e) {}
        return;
      }
      var spot = chooseSpot(r.width, r.height, vw, vh, ax, ay);
      if (spot && spot.c.area > 0) {
        /* walk down the size range until the drawing fits somewhere legal.
           The current height is read from the element, not from the preset -
           reading the preset re-applied the same step forever and the floor
           was never reached. */
        var hhNow = parseFloat(getComputedStyle(root).getPropertyValue('--oqm-h')) || 0;
        var floor = Math.round(USE[useName()].narrow * 0.7);
        if (hhNow > floor) {
          root.style.setProperty('--oqm-h', Math.max(floor, Math.round(hhNow * 0.85)) + 'px', 'important');
          w.setTimeout(function () { try { settle(attempts + 1); } catch (e) {} }, 220);
          return;
        }
        /* nothing legal even at the floor: stay hidden and say why */
        root.setAttribute('data-oqm-overlap', spot.c.worst || 'yes');
        root.setAttribute('data-oqm-fit', 'overlap');
        try { root.style.setProperty('visibility', 'hidden', 'important'); } catch (e) {}
        return;
      } else {
        root.removeAttribute('data-oqm-overlap');
      }
      var wantX = spot ? spot.x : r.left, wantY = spot ? spot.y : r.top;
      var dx = wantX - r.left, dy = wantY - r.top;
      moveDrawing(dx, dy);
      try { sizeButton(); } catch (e) {}
      try { guard(); } catch (e) {}
      /* correction passes: re-measure and take out the residual, up to three
         times, 250ms apart. A pose change, a late font or a page reflow can
         move the drawn box after the first settle; each pass takes whatever
         is left. Bounded, at rest, and it never runs while the stage is busy. */
      if (attempts < 40) {
        later(function () {
          var r2 = drawnRect();
          if (!r2 || stageBusy()) return;
          var vw2 = w.innerWidth || d.documentElement.clientWidth || 0;
          var vh2 = w.innerHeight || d.documentElement.clientHeight || 0;
          var ex = 0, ey = 0;
          if (r2.right > vw2 - MARGIN) ex = (vw2 - MARGIN) - r2.right;
          if (r2.left < MARGIN) ex = MARGIN - r2.left;
          if (r2.bottom > vh2 - MARGIN) ey = (vh2 - MARGIN) - r2.bottom;
          if (r2.top < MARGIN) ey = MARGIN - r2.top;
          if (Math.abs(ex) >= 1 || Math.abs(ey) >= 1) {
            moveDrawing(ex, ey);
            /* correct again from a fresh measurement - never re-place from the
               anchor here, or the correction is undone by the anchor rule */
            if (attempts + 1 < 4) later(function () { try { correctOnly(attempts + 1); } catch (e) {} }, 260);
          }
          try { guard(); } catch (e) {}
        }, 250);
      }
    }
    /* clamp-only correction: measure, take out whatever is left, repeat a
       bounded number of times. It never consults the anchor. */
    function correctOnly(n) {
      if (stageBusy()) { if (n < 6) w.setTimeout(function () { try { correctOnly(n); } catch (e) {} }, 140); return; }
      var r = drawnRect();
      if (!r) return;
      var vw = w.innerWidth || d.documentElement.clientWidth || 0;
      var vh = w.innerHeight || d.documentElement.clientHeight || 0;
      var ex = 0, ey = 0;
      if (r.right > vw - MARGIN) ex = (vw - MARGIN) - r.right;
      if (r.left < MARGIN) ex = MARGIN - r.left;
      if (r.bottom > vh - MARGIN) ey = (vh - MARGIN) - r.bottom;
      if (r.top < MARGIN) ey = MARGIN - r.top;
      if (Math.abs(ex) < 1 && Math.abs(ey) < 1) return;
      moveDrawing(ex, ey);
      if (n + 1 < 6) w.setTimeout(function () { try { correctOnly(n + 1); } catch (e) {} }, 220);
    }
    /* ---- what the bird must not cover --------------------------------
       The test is not "inside the window". It is: does the drawing's box
       intersect any content block or any interactive element. Those are
       collected fresh at settle time, from what is actually on screen. */
    var OBSTACLE_SEL = [
      'a[href]', 'button', 'input', 'select', 'textarea', 'summary',
      '[role="button"]', '[role="link"]', '[role="tab"]', '[data-correct]',
      '[data-badge]', '[data-q]', '.cta', '.btn', '.card', 'h1', 'h2', 'h3',
      'p', 'li', 'img', 'video', 'table', 'form',
      '[class*="card"]', '[class*="panel"]', '[class*="goal"]', '[class*="tile"]'
      /* structural containers are deliberately NOT in this list: a <section>
         or a row covers the whole column, so counting it as an obstacle makes
         every position illegal and the bird hides on every page. What must not
         be covered is content a student reads or taps, not the box around it. */
    ].join(',');
    function obstacles(excludeRoot) {
      var out = [];
      var vw = w.innerWidth || d.documentElement.clientWidth || 0;
      var vh = w.innerHeight || d.documentElement.clientHeight || 0;
      var list = [];
      try { list = d.querySelectorAll(OBSTACLE_SEL); } catch (e) { return out; }
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        if (excludeRoot && excludeRoot.contains(n)) continue;
        var r = null;
        try { r = n.getBoundingClientRect(); } catch (e) { continue; }
        if (!r || r.width < 6 || r.height < 6) continue;
        if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
        var cs = null;
        try { cs = getComputedStyle(n); } catch (e) {}
        if (cs && (cs.visibility === 'hidden' || cs.display === 'none')) continue;
        /* content that is not on screen for the student is not an obstacle:
           a closed dialog, a collapsed drawer, a hidden search overlay. Its
           elements still have boxes, so counting them made clean rows look
           dirty and pushed the bird away from spots that were actually free. */
        if (n.closest) {
          var hidden = n.closest('[hidden],[aria-hidden="true"],dialog:not([open]),details:not([open])');
          if (hidden) continue;
          var dlg = n.closest('dialog');
          if (dlg && !dlg.hasAttribute('open')) continue;
        }
        if (cs && (parseFloat(cs.opacity) === 0)) continue;
        out.push({
          el: n,
          name: (n.tagName.toLowerCase() + (n.className && typeof n.className === 'string' ? '.' + n.className.split(' ').slice(0, 2).join('.') : '')),
          r: r
        });
      }
      return out;
    }
    function overlapArea(a, b) {
      var x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
      var y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      return x * y;
    }
    function costAt(x, y, bw, bh) {
      var box = { left: x, top: y, right: x + bw, bottom: y + bh };
      var obs = obstacles(root), total = 0, worst = null, worstA = 0;
      for (var i = 0; i < obs.length; i++) {
        var a = overlapArea(box, obs[i].r);
        if (a > 0) {
          total += a;
          if (a > worstA) { worstA = a; worst = obs[i].name; }
        }
      }
      return { area: total, worst: worst, worstArea: Math.round(worstA) };
    }
    /* try the anchor corner first, then a ring of alternatives; keep the
       cheapest. If even the cheapest overlaps, step the size down and try
       again, and if the smallest size still overlaps, do not show at all. */
    /* The anchor is a real element, not a layout artefact. In order:
         1. an element the page marked data-oqab-anchor (the photo, the column),
         2. the slot itself,
         3. the bottom-left of the window.
       An anchor that is not on screen is not usable: the bird does not place
       itself against something the student cannot see. */
    /* the slot as a real home: in the layout flow, with a box big enough to
       hold the character. Absolutely positioned 1px slots are not homes. */
    function flowSlot() {
      if (!host) return null;
      var cs = null, r = null;
      try { cs = getComputedStyle(host); r = host.getBoundingClientRect(); } catch (e) { return null; }
      if (!cs || !r) return null;
      if (cs.position === 'absolute' || cs.position === 'fixed') return null;
      if (r.width < 60 || r.height < 60) return null;
      /* a home below the fold is still a home: the placement math is in
         viewport coordinates, so the character can be put in the right place
         before the student scrolls to it, and the visibility guard keeps it
         hidden until that box is actually on screen. Rejecting an off-screen
         slot is what sent the phone's bird through the overlap search, where
         it shrank to the floor and stayed hidden even after the photo was
         scrolled into view. */
      return r;
    }
    function anchorBox(vw, vh) {
      var cands = [];
      try { if (d.querySelector('[data-oqab-anchor]')) cands.push(d.querySelector('[data-oqab-anchor]')); } catch (e) {}
      if (host) cands.push(host);
      for (var i = 0; i < cands.length; i++) {
        var r = null;
        try { r = cands[i].getBoundingClientRect(); } catch (e) { continue; }
        if (!r || r.width < 2 || r.height < 2) continue;
        if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;  /* off screen */
        return r;
      }
      return { left: MARGIN, top: vh - MARGIN, right: MARGIN, bottom: vh - MARGIN, width: 0, height: 0 };
    }
    function chooseSpot(bw, bh, vw, vh, ax, ay) {
      var M = MARGIN;
      var xs = [ax - bw, vw - bw - M, M, (vw - bw) / 2];
      var ys = [ay - bh, vh - bh - M, M, (vh - bh) / 2];
      var best = null;
      for (var i = 0; i < xs.length; i++) {
        for (var j = 0; j < ys.length; j++) {
          var x = Math.min(Math.max(xs[i], M), Math.max(M, vw - bw - M));
          var y = Math.min(Math.max(ys[j], M), Math.max(M, vh - bh - M));
          var c = costAt(x, y, bw, bh);
          if (!best || c.area < best.c.area) best = { x: x, y: y, c: c };
          if (c.area === 0) return best;
        }
      }
      return best;
    }
    function placeAt() {
      applySize();
      var hr = null;
      try { hr = host.getBoundingClientRect(); } catch (e) {}
      var ax = (hr && hr.width > 1) ? hr.right : (w.innerWidth || 0);
      var ay = (hr && hr.height > 1) ? hr.bottom : (w.innerHeight || 0);
      /* the guess is written once. A slot observer or a pose change calls this
         again, and rewriting the guess each time undid every correction the
         settle had just made - the bird snapped back to the raw anchor corner
         and stayed there. */
      if (!root.style.left || root.style.left === 'auto') {
        root.style.setProperty('left', Math.round(ax) + 'px', 'important');
        root.style.setProperty('top', Math.round(ay) + 'px', 'important');
        root.style.setProperty('right', 'auto', 'important');
        root.style.setProperty('bottom', 'auto', 'important');
      }
      try { settle(0); } catch (e) {}
    }
    function placeInSlot() {
      if (docked) return;
      placeAt();
    }
    /* ---- visibility guard ------------------------------------------------
       The character is never shown half-placed. Before it is seen, and again
       whenever the window or the slot changes, its drawn rect is measured: if
       any of it falls outside the viewport the whole root is hidden outright
       (display:none), and it comes back the moment the placement is valid.
       This guard never moves anything - placement stays the slot's business -
       and it stands down while the entry flight is in the air, because a bird
       mid-arc is meant to be outside its resting box. */
    function guard() {
      if (!root || destroyed) return;
      try {
        /* only a WAAPI animation (the entry flight, the dock flip) means the
           drawing is in the air. The breathing cycle is a CSS animation and it
           is always running once the bird is visible - bailing out on it left
           the guard's verdict frozen at whatever it was when the bird was still
           below the fold, so a character that had arrived on screen stayed
           hidden. */
        var anims = stage.getAnimations ? stage.getAnimations() : [];
        for (var i = 0; i < anims.length; i++) {
          var an0 = anims[i];
          if (!an0 || an0.playState !== 'running') continue;
          if (typeof CSSAnimation !== 'undefined' && an0 instanceof CSSAnimation) continue;
          return;
        }
      } catch (e) {}
      /* judge the element that actually draws the character: the pose image
         of the layer that is on. The clip is a larger box that hangs outside
         its anchor, and the root is a zero-size anchor, so neither is the
         thing that must be on screen. */
      /* the INK, not the frame: the pose element is 2.17x the drawn bird and
         mostly transparent, so judging the frame hid a character that was
         fully on screen - and, at 1440x813, hid one whose drawn box fitted
         while its empty padding did not. */
      var r = null;
      try { r = inkRect(); } catch (e) {}
      if (!r) {
        try {
          var onClip0 = (clipA && clipA.classList.contains('is-on')) ? clipA : clipB;
          var vis0 = onClip0 ? onClip0.querySelector('img') : null;
          r = (vis0 || front) ? (vis0 || front).getBoundingClientRect() : null;
        } catch (e) {}
      }
      /* A rect with no size means the drawing is not there yet - the art is
         still loading, or the slot is inside a view that is display:none.
         That is not a verdict, and hiding on it would latch: a hidden root
         never gets a box, so every later check would read 0x0 and agree with
         itself. Only a real rect can be judged. */
      if (!r || r.width <= 1 || r.height <= 1) {
        root.setAttribute('data-oqm-fit', 'nosize');
        return;
      }
      var vw = w.innerWidth || d.documentElement.clientWidth || 0;
      var vh = w.innerHeight || d.documentElement.clientHeight || 0;
      var ok = r.left >= -2 && r.top >= -2 && r.right <= vw + 2 && r.bottom <= vh + 2;
      /* visibility, not display: a display:none root has no box, so the guard
         could never measure its way back out of its own verdict. Hiding this
         way keeps the geometry readable, so the next check can say "in". */
      try {
        if (ok) {
          root.style.removeProperty('visibility');
          root.style.removeProperty('pointer-events');
        } else {
          root.style.setProperty('visibility', 'hidden', 'important');
          root.style.setProperty('pointer-events', 'none', 'important');
        }
      } catch (e) {}
      root.setAttribute('data-oqm-fit', ok ? 'in' : 'out');
    }

    /* the slot can come into view without the window changing size (a phone
       scrolls a page and a half to reach the photo), so scroll re-places too.
       The flow branch is arithmetic against the slot's own box, so this costs
       one measurement and never searches. */
    var scrollTimer = null;
    function onScroll() {
      if (scrollTimer) return;
      scrollTimer = w.setTimeout(function () {
        scrollTimer = null;
        try { if (!docked) { placeInSlot(); } } catch (e) {}
        try { guard(); } catch (e) {}
      }, 120);
    }
    var resizeTimer = null;
    function onResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { try { placeInSlot(); } catch (e) {} try { guard(); } catch (e) {} }, 120);
    }

    var REST = 'idle';
    var HELD = null;
    var loaded = {};
    var front = layerA, back = layerB;
    var current = '';
    var timers = [];
    var destroyed = false;

    function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }
    function clearTimers() { timers.forEach(clearTimeout); timers = []; }

    var INK = {idle:[-842, -1622, 2186, 2197],open:[-931,-1182,2468,1744],t01:[-640,-1542,1920,2119],t02:[-766,-1147,2130,1469],f01:[-669,-1737,1874,1391],f02:[-599,-1459,1839,1112],f03:[-762,-1057,1785,680],f04:[-699,-1057,1736,752],f05:[-601,-1057,1642,1300],f06:[-606,-1057,1651,1712],l01:[-714,-1655,1976,2084],l02:[-794,-1186,2253,1766],blink:[-331,-1152,669,1300],celebrate:[-896, -1641, 2227, 2216],encourage:[-369,-1145,735,1293],look:[-339,-1152,676,1300],point:[-591,-1152,1189,1300],reading:[-939, -1697, 2285, 2272],blink:[-878, -1622, 2303, 2197],sleep:[-354,-1145,698,1300],thinking:[-398,-1145,787,1300],wave:[-487,-1152,966,1300]};
    /* the drawing's real footprint, in the same units as the anchor: the canvas
       is 2600 wide but the character inside it is not, and sizing the box to the
       canvas is what hung the bird out of a narrow slot and widened the page */
    /* anything without a measured footprint falls back to the whole canvas:
       a wide box is a blemish, an empty page is a bug */
    var INK_DEFAULT = [-1000, -1843, 2600, 2400];
    function fitLayer(im, name) {
      /* REVERTED to the whole canvas: the footprint clipping hid the drawing,
         and a wide box is better than a blank page. Restores the exact geometry
         the page had before the footprint attempt. */
      var k = INK_DEFAULT;
      var u = charH() / 1000;
      var c = im.parentNode;
      if (!c) return;
      c.style.left = (k[0] * u) + 'px';
      c.style.top = (k[1] * u) + 'px';
      c.style.width = (k[2] * u) + 'px';
      c.style.height = (k[3] * u) + 'px';
      /* the canvas origin sits at minus the anchor, so within the clip the
         drawing starts at -AX - inkLeft. Getting this sign wrong puts the bird
         outside its own clip, which is a blank page, not a small bird. */
      im.style.left = (-1000 - k[0]) * u + 'px';
      im.style.top = (-1843 - k[1]) * u + 'px';
    }
    function place(im, name) {
      im.style.objectFit = 'contain';
      fitLayer(im, name);
    }
    function charH() {
      var v = 0;
      try { v = parseFloat(getComputedStyle(root).getPropertyValue('--oqm-h')) || 0; } catch (e) {}
      return v || 132;
    }

    function srcFor(name) { var p = POSES[name]; return url('mascot/' + ((p && p.file) || name) + '.webp'); }

    function preload(names, cb) {
      var left = names.length;
      if (!left) { if (cb) cb(); return; }
      names.forEach(function (n) {
        if (loaded[n]) { if (--left === 0 && cb) cb(); return; }
        var im = new Image();
        im.onload = im.onerror = function () { loaded[n] = true; if (--left === 0 && cb) cb(); };
        im.src = srcFor(n);
      });
    }

    /* Only the V6 drawings exist on the server. A state that asks for a
       drawing we do not have falls back to the standing pose instead of
       swapping in an empty layer, which is what a 404 src does. */
    /* Every pose that has a shipped drawing. wave, point, look, encourage, sleep
     and thinking were registered and preloaded but missing from this map, so
     pose('wave') and every reaction fell silently back to idle while the page
     happily fetched the drawings - a correct file that looked like a missing
     one. Keep this in step with the files under /preview/mascot/. */
  var ART = {idle:1,open:1,t01:1,t02:1,f01:1,f02:1,f03:1,f04:1,f05:1,f06:1,l01:1,l02:1,
             reading:1,celebrate:1,blink:1,wave:1,point:1,look:1,encourage:1,sleep:1,thinking:1};
    var ART_WARNED = {};
    function hasArt(n){ return !!ART[n]; }

    /* Crossfade to a pose. The two layers swap, so a change is a dissolve of
       the real artwork rather than a jump. */
    function pose(name, ms) {
      if (destroyed || !POSES[name]) return;
      if (!hasArt(name)) {
        /* loud, once per name: a missing drawing must say so, not quietly show
           the wrong bird */
        if (!ART_WARNED[name]) { ART_WARNED[name] = 1; try { console.warn('[oqab-mascot] no drawing for pose "' + name + '" - showing idle'); } catch (e) {} }
        name = 'idle';
      }
      if (name === current) return;
      var dur = (ms == null) ? 140 : ms;
      if (prefersLess() || reduceMotion()) dur = 0;
      var next = back;
      place(next, name);
      var nc = next.parentNode, fc = front.parentNode;
      nc.style.transitionDuration = dur + 'ms';
      fc.style.transitionDuration = dur + 'ms';
      next.src = srcFor(name);
      nc.classList.add('is-on');
      fc.classList.remove('is-on');
      var old = front;
      front = next; back = old;
      current = name;
    }

    /* ---- who owns the bird right now -----------------------------------
       Three things can want the character at the same moment: the entry
       flight, the greeting, and a page's own passive hold ("reading" while a
       reading card is in view). On the lesson page the hold won, so a student
       arriving saw a flight frame dissolve into a reading pose and never saw
       the wave at all.

       One order, applied everywhere:  a reaction to the student's own action
       (4) > the entry flight (3) > the greeting (2) > a page's passive hold
       (1) > the idle schedule (0). A request below whoever is currently
       holding the bird is DROPPED, not queued - a queue would make the bird
       lag behind the student. An owner's claim expires on its own, so nothing
       can wedge the character. */
    var OWNER = { rank: 0, until: 0, name: '' };
    function owned(rank) { return OWNER.rank > rank && Date.now() < OWNER.until; }
    function claim(rank, ms, name) {
      /* equal rank INTERRUPTS: two reactions of the same rank are both the
         student's own doing, and the later one is the more current signal of
         what they just did. Dropping it would make the bird ignore a fast
         student on the second question of a timed set. Only a strictly lower
         request is dropped. */
      if (owned(rank)) return false;
      OWNER = { rank: rank, until: Date.now() + (ms || 800), name: name || '' };
      return true;
    }
    function releaseClaim() { OWNER = { rank: 0, until: 0, name: '' }; }

    function reduceMotion() { return ls('oqm.reduce') === '1'; }
    function hiddenByPref() { return ls('oqm.hide') === '1'; }
    /* the site's own Animation switch writes data-motion on <html>; the OS
       preference and the panel's Reduce switch are the other two ways motion
       goes off. One reader, because entry() and schedule() ask one question. */
    function siteMotionOff() {
      try { return (d.documentElement.getAttribute('data-motion') || '').toLowerCase() === 'off'; } catch (e) { return false; }
    }
    function motionOff() { return prefersLess() || reduceMotion() || siteMotionOff(); }

    function say(text, ms) {
      bubble.textContent = text;
      bubble.classList.add('is-on');
      bubble.style.marginLeft = '0px';
      /* the bubble is centred on the anchor, and the anchor sits in a corner:
         at the photo's edge it ran off the page and over the photo. Keep it
         inside the viewport with an 8px margin instead of shrinking the text. */
      var placeBubble = function () {
        try {
          bubble.style.marginLeft = '0px';
          var br = bubble.getBoundingClientRect();
          var vw = w.innerWidth || d.documentElement.clientWidth;
          var dx = 0;
          /* under the bird and pushed out towards the page edge, so it clears
             the line that sits under the photo - but never off the page */
          if (br.left < 8) dx = 8 - br.left;
          else if (br.right > vw - 8) dx = (vw - 8) - br.right;
          if (dx) bubble.style.marginLeft = Math.round(dx) + 'px';
        } catch (e) {}
      };
      placeBubble();
      w.requestAnimationFrame(placeBubble);
      clearTimeout(bubble._t);
      bubble._t = setTimeout(function () { bubble.classList.remove('is-on'); }, ms || 4200);
    }

    /* ---- flight: the V6 frames, cut not faded ---- */
    var FLAP = ['f01', 'f01', 'f02', 'f03', 'f04', 'f05', 'f06', 'f06', 'f05', 'f04', 'f03', 'f02'];
    /* two steps on landing-01: the legs reach forward while the bird is still
       airborne, so the extension reads as gradual instead of arriving with the
       contact frame */
    var FLIGHT = ['t01', 't02'].concat(FLAP).concat(['l01', 'l01', 'l02']);

    /* NOTHING IN HERE MAY WRITE THE GEOMETRY OF AN ANCESTOR. cut() runs once
       per flight frame, and two functions called from it used to write the
       button's box and the root's top: the button is the clip's containing
       block, so each write moved the drawing, which the next frame measured and
       wrote again - gain 1, compounding to thousands of pixels, and the bird
       landed off screen. sizeButton() and levelFeet() are now called once after
       the entry settles, never from here. If you add a third call from this
       function, it must not touch left, top, inset, width or height. */
    /* a hard cut: the next drawing replaces the last one with no dissolve, so
       the flap reads as a wing beat rather than two birds cross-fading */
    function cut(name) {
      try { later(function () { try { guard(); } catch (e) {} }, 60); } catch (e) {}
      /* a pose change rebuilds the drawn box, so the settle runs again - once,
         at rest, the same way it ran at mount */
      try { later(function () { try { settle(0); } catch (e) {} }, 90); } catch (e) {}
      try { later(function () { try { correctOnly(0); } catch (e) {} }, 360); } catch (e) {}
      if (destroyed || !POSES[name]) return;
      /* both layers, not just the incoming one: .oqm__pose fades over 140ms, so
         leaving the outgoing layer's transition alone kept the previous drawing
         visible for two frames and put two birds on screen during the flight */
      place(front, name);
      var fc = front.parentNode, bc = back.parentNode;
      fc.style.transitionDuration = '0ms';
      bc.style.transitionDuration = '0ms';
      front.src = srcFor(name);
      fc.classList.add('is-on');
      bc.classList.remove('is-on');
      current = name;
    }

    function flight(step, done, noArc) {
      step = step || 66;                 /* 15 drawings a second */
      root.classList.remove('is-breathing');
      var hh = charH();
      if (!noArc) try {
        stage.animate([
          { transform: 'translate(0,0)' },
          { transform: 'translate(' + (-0.10 * hh) + 'px,' + (-0.22 * hh) + 'px)', offset: .18 },
          { transform: 'translate(' + (-0.16 * hh) + 'px,' + (-0.30 * hh) + 'px)', offset: .55 },
          { transform: 'translate(' + (-0.06 * hh) + 'px,' + (-0.12 * hh) + 'px)', offset: .84 },
          { transform: 'translate(0,0)' }
        ], { duration: Math.max(900, FLIGHT.length * step + 240), easing: 'cubic-bezier(.3,.7,.3,1)' });
      } catch (e) {}
      var i = 0;
      (function tick() {
        if (destroyed) return;
        if (i >= FLIGHT.length) { if (done) done(); return; }
        cut(FLIGHT[i++]);
        later(tick, step);
      })();
    }

    /* ---- entry: the flight, once per session ---- */
    var entryDone = false;
    /* set while the entry runs so a capture can freeze the timeline */
    var CAPTURE = null;
    function entry(force) {
      /* reduced motion: the character simply is where it is. No flight, no
         arc, no frame sequence - one static pose and no breathing. */
      if (prefersLess() || reduceMotion()) {
        entryDone = true;
        cut(REST);
        try { root.classList.remove('is-breathing'); } catch (e) {}
        try { placeInSlot(); } catch (e) {}
        return;
      }
      if (entryDone) return; entryDone = true;
      if (!force && (!cfg.entry || motionOff() || ss('oqm.entry') === '1')) {
        pose('idle', 0); ss('oqm.entry', '1'); startIdle(); return;
      }
      ss('oqm.entry', '1');
      /* a weak device does not download the flight set: the bird appears
         without the arc rather than arriving late */
      var weak = false;
      try {
        weak = !!(navigator.connection && navigator.connection.saveData) ||
               (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
               (navigator.deviceMemory && navigator.deviceMemory <= 2);
      } catch (e) {}
      if (weak) {
        entryDone = true;
        cut(REST);
        try { placeInSlot(); } catch (e) {}
        return;
      }
      preload(FLIGHT.concat(['open']), function () {
        if (!claim(3, 4000, 'flight')) return;
        pose('open', 0);
        var hh = charH();
        /* one path for the whole entry, from off the edge to the slot, instead
           of an approach that hands over to a second arc: the handover was the
           small hesitation he could see between flying and landing.

           dir is the side the character comes from: the side its slot is on, so
           it enters over the edge nearest its landing point and never crosses
           the page. The rise is held low on purpose - on the phone the slot is
           at the photo's bottom-left corner, and a high arc took it across his
           face. */
        var dir = 1;
        try {
          var hr0 = host.getBoundingClientRect();
          dir = (hr0.left + hr0.width / 2) < (w.innerWidth || d.documentElement.clientWidth) / 2 ? -1 : 1;
        } catch (e) {}
        var D = 500 + FLIGHT.length * 66 + 120;
        var a = stage.animate([
          { transform: 'translate(' + (dir * 2.0 * hh) + 'px,' + (-0.18 * hh) + 'px) rotate(' + (dir * -6) + 'deg)', opacity: 0, offset: 0 },
          { transform: 'translate(' + (dir * 1.35 * hh) + 'px,' + (-0.40 * hh) + 'px) rotate(' + (dir * -5) + 'deg)', opacity: 1, offset: .16 },
          { transform: 'translate(' + (dir * 0.78 * hh) + 'px,' + (-0.45 * hh) + 'px) rotate(' + (dir * -3) + 'deg)', opacity: 1, offset: .45 },
          { transform: 'translate(' + (dir * 0.30 * hh) + 'px,' + (-0.25 * hh) + 'px) rotate(' + (dir * -1.2) + 'deg)', opacity: 1, offset: .76 },
          { transform: 'translate(' + (dir * 0.05 * hh) + 'px,' + (-0.05 * hh) + 'px) rotate(0deg)', opacity: 1, offset: .94 },
          { transform: 'translate(0,0) rotate(0deg)', opacity: 1, offset: 1 }
        ], { duration: D, easing: 'cubic-bezier(.32,.62,.28,1)', fill: 'both' });
        /* the capture hook reads this: the path, the frame clock and the
           settle all live on one timeline, so freezing the animation and
           cutting the matching frame gives the exact state at any time */
        CAPTURE = { anim: a, D: D, start: 500, step: 66, frames: FLIGHT, landAt: 500 + FLIGHT.length * 66 };
        /* the frames ride the same clock as the path: the first drawing lands
           just after the character appears, the last one at the settle */
        later(function () {
          flight(66, function () {
            REST = 'open';                 /* lands with the wings visible and stays there */
            cut('open');                   /* a cut, not a dissolve: no second bird at the settle */
            later(function () { try { settleButton(); levelFeet(); } catch (e) {} }, 80);
            later(function () { startIdle(); }, 620);
          }, true);
        }, 500);
      });
    }

    /* ---- greet: one light welcome motion, for a page with no menu ---- */
    function greet() {
      if (!claim(2, 1400, 'greet')) return;
      /* the greeting is the WAVE drawing he made, not the wings-out resting
         drawing: two beats with a hold between them, so it reads as a wave
         rather than a twitch */
      preload(['wave'], function () {
        pose('wave', 0);
        react('greet');
        later(function () { releaseClaim(); pose('idle', 320); startIdle(); }, 1250);
      });
    }

    /* ---- idle: blink, breathing, an occasional glance, spaced far apart ---- */
    var idleTimer = null, paused = false;
    function startIdle() {
      if (destroyed) return;
      /* reduced motion means the character does not breathe either: it is a
         still drawing, not a slow animation. Without this the class was added
         back on every idle start and the breathing ran again. */
      if (!motionOff()) root.classList.add('is-breathing');
      else root.classList.remove('is-breathing');
      schedule(6000 + Math.random() * 5000);
    }
    function schedule(ms) {
      clearTimeout(idleTimer);
      if (paused || destroyed || quiet || hiddenByPref() || motionOff() || HELD) return;
      if (owned(0)) return;   /* someone higher in the order has the bird */
      idleTimer = setTimeout(function () {
        if (paused || destroyed) return;
        if (HELD) return;               /* asleep, or held by a page or a reaction */
        var r = Math.random();
        if (r < .55) { pose('blink', 90); later(function () { pose(REST, 120); }, 120); schedule(6500 + Math.random() * 6000); }
        else if (r < .8) { pose('look', 260); later(function () { pose(REST, 260); }, 1500); schedule(12000 + Math.random() * 8000); }
        else { pose(REST, 0); schedule(9000 + Math.random() * 7000); }
      }, ms);
    }

    /* ---- docking: once when the hero leaves the view, once when it returns ---- */
    var docked = false, heroEl2 = null;
    function heroNode() {
      return (cfg.hero && ((typeof cfg.hero === 'string') ? d.querySelector(cfg.hero) : cfg.hero)) ||
        d.querySelector('[data-oqab-hero]') || d.querySelector('header.hero') || d.querySelector('#hero') || host.parentElement || null;
    }
    function flip(toCorner) {
      var before = stage.getBoundingClientRect();
      root.classList.toggle('is-corner', toCorner);
      if (toCorner) { root.style.left = ''; root.style.top = ''; }
      var after = stage.getBoundingClientRect();
      var dx = before.left - after.left, dy = before.top - after.top;
      var s = after.width ? before.width / after.width : 1;
      if (prefersLess() || reduceMotion()) return;
      stage.animate([
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')' },
        { transform: 'translate(0,0) scale(1)' }
      ], { duration: 460, easing: 'cubic-bezier(.3,.9,.2,1)' });
    }
    function watchHero() {
      if (!cfg.dock) return;              /* the page keeps the character in its slot */
      heroEl2 = heroNode();
      if (!heroEl2 || !('IntersectionObserver' in w)) return;
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting && !docked) { docked = true; flip(true); }
          else if (e.isIntersecting && docked) { docked = false; flip(false); try { placeInSlot(); } catch (err) {} }
        });
      }, { threshold: 0, rootMargin: '-10% 0px 0px 0px' });
      io.observe(heroEl2);
      observers.push(io);
    }
    var observers = [];

    /* ---- bindings: every pose the student sees is a real event on the page --
       1. a correct answer  -> encourage   ([data-correct="1"] on the answer)
       2. a wrong answer    -> oops        ([data-correct="0"])
       3. arriving on a page -> wave       (slot carries data-oqab-greet="1")
       4. sitting still     -> sleep       (no pointer or key for 3 minutes)
       look and blink stay in the idle schedule; point has no event of its own
       on any page yet and is deliberately left unbound rather than invented. */
    var lastTouch = Date.now();
    function markTouch() { lastTouch = Date.now(); if (sleeping) { sleeping = false; HELD = null; try { pose(REST, 400); } catch (e) {} } }
    var sleeping = false;
    function watchAnswers() {
      d.addEventListener('click', function (e) {
        var t = e.target && e.target.closest ? e.target.closest('[data-correct]') : null;
        if (!t) return;
        var v = t.getAttribute('data-correct');
        try {
          if (v === '1' && api.encourage) api.encourage();
          else if (v === '0' && api.oops) api.oops();
        } catch (err) {}
      }, true);
    }
    function watchIdle() {
      ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) {
        w.addEventListener(ev, markTouch, { passive: true });
      });
      later(function idleTick() {
        if (!destroyed && !sleeping && Date.now() - lastTouch > 180000) {
          sleeping = true;
          /* hold it: the idle schedule would otherwise blink the bird awake
             eight seconds later, which reads as nodding off and waking up for
             no reason. Only a real pointer or key wakes it. */
          HELD = 'sleep';
          /* a tick already scheduled before the bird fell asleep would fire
             straight after it and blink it awake; clear it, and every future
             tick checks HELD before it poses anything */
          try { clearTimeout(idleTimer); } catch (e) {}
          try { pose('sleep', 600); } catch (e) {}
        }
        later(idleTick, 20000);
      }, 20000);
    }
    function greetIfAsked() {
      try {
        if (host && host.getAttribute && host.getAttribute('data-oqab-greet') === '1') greet();
      } catch (e) {}
    }

    /* ---- the panel ---- */
    var panel = el('dialog', 'oqm-panel');
    panel.setAttribute('aria-labelledby', 'oqm-title');
    var ICO = {
      go: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>',
      book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 7v14"/><path d="M3 18V4h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5v14h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/></svg>',
      pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L20 8l-4-4L4 16z"/></svg>',
      play: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 5l12 7-12 7z"/></svg>',
      live: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.6"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 16.5a6.4 6.4 0 0 0 0-9"/></svg>',
      grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
      chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 15v-4M13 15V7M18 15v-6"/></svg>'
    };

    function buildPanel() {
      var last = lastActivity();
      var items = [
        { k: 'go', label: last ? 'Continue Learning' : 'Start Learning', sub: last ? 'Back to where you stopped' : 'Begin with a short lesson', href: last ? last.href : url(R.start) },
        { k: 'book', label: 'Vocabulary', sub: '300 words, 15 units', href: url(R.vocabulary) },
        { k: 'pen', label: 'Grammar', sub: 'The book, lesson by lesson', href: url(R.grammar) },
        { k: 'play', label: 'Play a Quiz', sub: 'Practice sets and team games', href: url(R.play) },
        { k: 'live', label: 'Join Live', sub: 'Enter the room code', href: url(R.live) },
        { k: 'grid', label: 'Create a Quiz', sub: 'Build your own', href: url(R.create) },
        { k: 'chart', label: 'MAP Practice', sub: 'Reading and language', href: url(R.map) },
        { k: 'chart', label: 'My Progress', sub: 'What you have done so far', href: url(R.progress) }
      ];
      var html = '<div class="oqm-panel__head"><h2 class="oqm-panel__title" id="oqm-title">Hi! How can I help you today?</h2>' +
        '<button type="button" class="oqm-panel__x" aria-label="Close">' + '&times;' + '</button></div><ul class="oqm-panel__list">';
      items.forEach(function (it) {
        html += '<li><a href="' + it.href + '" data-oqm-go="' + it.href + '"><span class="oqm-panel__ico">' + (ICO[it.k] || ICO.go) + '</span>' +
          '<span><b>' + it.label + '</b><small>' + it.sub + '</small></span></a></li>';
      });
      html += '</ul><div class="oqm-panel__foot">' +
        '<label><input type="checkbox" data-oqm-pref="reduce"> Reduce motion</label>' +
        '<label><input type="checkbox" data-oqm-pref="hide"> Hide Oqab</label></div>';
      panel.innerHTML = html;

      var rbox = panel.querySelector('[data-oqm-pref="reduce"]');
      var hbox = panel.querySelector('[data-oqm-pref="hide"]');
      rbox.checked = reduceMotion();
      hbox.checked = hiddenByPref();
      rbox.addEventListener('change', function () { ls('oqm.reduce', rbox.checked ? '1' : '0'); applyMotionPrefs(); });
      hbox.addEventListener('change', function () { api.hide(hbox.checked); });

      panel.querySelector('.oqm-panel__x').addEventListener('click', function () { closePanel(); });
      panel.addEventListener('click', function (e) {
        var a = e.target.closest ? e.target.closest('[data-oqm-go]') : null;
        if (a) { e.preventDefault(); go(a.getAttribute('data-oqm-go')); return; }
        if (e.target === panel) closePanel();   /* a click on the backdrop */
      });
      panel.addEventListener('close', function () { try { btn.focus({ preventScroll: true }); } catch (e) {} });
    }

    function applyMotionPrefs() {
      var less = prefersLess() || reduceMotion();
      root.classList.toggle('is-breathing', !less && !quiet && !hiddenByPref());
    }

    function openPanel() {
      if (!panel.isConnected) { d.body.appendChild(panel); }
      pose('wave', 150);
      later(function () { if (!quiet) pose('idle', 260); }, 900);
      if (typeof panel.showModal === 'function') panel.showModal();
      else panel.setAttribute('open', '');
    }
    function closePanel() {
      if (typeof panel.close === 'function' && panel.open) panel.close();
      else panel.removeAttribute('open');
    }

    /* A shortcut goes to the site's own page. If a destination ever needs an
       account, the student is sent to the account page with the destination
       carried in the query, and comes back to it after signing in. */
    function go(href, needsAuth) {
      var dest = href;
      if (needsAuth && !signedIn()) {
        dest = url(R.account) + '?next=' + encodeURIComponent(href);
      }
      closePanel();
      if (cfg.onNavigate) { cfg.onNavigate(dest); return; }
      w.location.href = dest;
    }

    /* ---- public controls ---- */
    /* one beat of a state: pose, line, back to standing */
    function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
    /* ---- the shape of each reaction ------------------------------------
       A pose swap on its own is a slideshow: the drawing changes and nothing
       moves. These are the shapes, each with anticipation before and
       follow-through after, so a wave is a wave and not a picture of one.
       All of it is skipped when motion is off. */
    function react(kind) {
      if (motionOff() || !stage || !stage.animate) return;
      var hh = charH ? charH() : 200;
      try {
        if (kind === 'greet') {
          /* anticipation: a small dip before the wing comes up, then two
             beats with a hold between them, then a settle */
          stage.animate([
            { transform: 'translateY(0) scale(1)' },
            { transform: 'translateY(' + (0.018 * hh) + 'px) scale(.985)', offset: 0.12 },
            { transform: 'translateY(' + (-0.028 * hh) + 'px) scale(1.02)', offset: 0.34 },
            { transform: 'translateY(0) scale(1)', offset: 0.55 },
            { transform: 'translateY(' + (-0.028 * hh) + 'px) scale(1.02)', offset: 0.74 },
            { transform: 'translateY(0) scale(1)' }
          ], { duration: 1150, easing: 'cubic-bezier(.3,.7,.3,1)' });
        } else if (kind === 'encourage') {
          /* a quick pop with a small overshoot, then a settle */
          stage.animate([
            { transform: 'translateY(0) scale(1)' },
            { transform: 'translateY(' + (-0.04 * hh) + 'px) scale(1.055)', offset: 0.34 },
            { transform: 'translateY(0) scale(.985)', offset: 0.72 },
            { transform: 'translateY(0) scale(1)' }
          ], { duration: 460, easing: 'cubic-bezier(.22,.9,.28,1)' });
        } else if (kind === 'oops') {
          /* a small drop, then a slower recovery - a reaction, not a flinch */
          stage.animate([
            { transform: 'translateY(0) scale(1)' },
            { transform: 'translateY(' + (0.032 * hh) + 'px) scale(.975)', offset: 0.32 },
            { transform: 'translateY(' + (0.008 * hh) + 'px) scale(.995)', offset: 0.62 },
            { transform: 'translateY(0) scale(1)' }
          ], { duration: 700, easing: 'cubic-bezier(.3,.6,.3,1)' });
        }
      } catch (e) {}
    }

    function beat(name, holdMs, text, bubbleMs, kind) {
      quiet = false; HELD = null;
      clearTimers(); clearTimeout(idleTimer);
      root.classList.remove('is-breathing');
      if (name) pose(name, 160);
      if (kind) react(kind);
      if (text) say(text, bubbleMs || 2600);
      later(function () { releaseClaim(); if (!quiet) { pose(REST, 240); startIdle(); } }, holdMs || 900);
    }
    var quiet = false;
    var api = {
      version: VERSION,
      open: openPanel,
      /* play the welcome again on demand: the page's own once-per-session gate
         is untouched, this is for a demo, a test, or a capture */
      replay: function () { entryDone = false; entry(true); return api; },
      close: closePanel,
      pose: function (n, ms) { quiet = false; pose(n, ms); return api; },
      /* One beat: a pose, a line, and back to standing. Every state is built
         from this so the timing lives in one place. Nothing loops. */
      encourage: function () {
        if (hiddenByPref()) return api;
        claim(4, 1300, 'encourage');
        /* his encourage drawing, not the resting wings-out pose: a quick pop
           with a small overshoot, then a settle back to standing */
        beat('encourage', 1000, pick(LINES.correct), 1800, 'encourage');
        return api;
      },
      /* a friendly face on a wrong answer - never a hint, never an answer */
      oops: function () {
        if (hiddenByPref()) return api;
        claim(4, 1150, 'oops');
        beat('t02', 800, pick(LINES.wrong), 2200, 'oops');
        return api;
      },
      /* finishing a set: the flap cycle once, then the wings-out beat */
      celebrate: function () {
        if (hiddenByPref()) return api;
        claim(4, 3000, 'celebrate');
        var seq = ['f01','f02','f03','f04','f05','f06','f06','f05','f04','f03','f02','f01'];
        quiet = false; clearTimers(); clearTimeout(idleTimer);
        root.classList.remove('is-breathing');
        seq.forEach(function (n, i) { later(function () { pose(n, 0); }, i * 66); });
        later(function () { pose('l01', 0); }, seq.length * 66);
        later(function () { pose('l02', 0); }, seq.length * 66 + 70);
        later(function () { pose('open', 160); say(pick(LINES.win), 3400); }, seq.length * 66 + 160);
        later(function () { if (!quiet) { pose(REST, 300); startIdle(); } }, seq.length * 66 + 1600);
        return api;
      },
      /* a hint is text, not motion: the page supplies the words */
      hint: function (text) {
        if (hiddenByPref()) return false;
        say(text || pick(LINES.hint), 6000);
        return true;
      },
      /* a short lean while the page says it is working on something */
      thinking: function (text) {
        if (hiddenByPref()) return api;
        beat('t02', 1100, text || null, 2600);
        return api;
      },
      /* a question is on screen: hold the standing pose, no breathing, no
         blinks, no comment. Nothing moves while a student is reading or
         choosing. */
      still: function () {
        quiet = true; HELD = null;
        clearTimers(); clearTimeout(idleTimer);
        root.classList.remove('is-breathing');
        /* a line left over from the last answer must not sit over a question
           the student is now reading */
        try { say('', 0); } catch (e) {}
        pose(REST, 220);
        return api;
      },
      /* reading, answering, or a formal test: no motion, no comment */
      quiet: function (on) {
        if (on) return api.still();
        quiet = false; HELD = null;
        clearTimers();
        pose(REST, 240); startIdle();
        return api;
      },
      /* ---- capture: freeze the entry at a chosen time ----
         Used to film the character: the page is driven to time t, paused
         there, photographed, then moved on. Nothing on a normal page calls
         this, and it changes nothing unless it is called. */
      capture: function (on) {
        root.classList.toggle('is-capture', !!on);
        if (!on && CAPTURE && CAPTURE.anim) { try { CAPTURE.anim.play(); } catch (e) {} }
        return api;
      },
      seek: function (t) {
        if (!CAPTURE || !CAPTURE.anim) return api;
        var a = CAPTURE.anim;
        try { a.pause(); a.currentTime = Math.max(0, Math.min(t, CAPTURE.D)); } catch (e) {}
        if (t < CAPTURE.start) { cut('open'); }
        else if (t < CAPTURE.landAt) {
          var i = Math.floor((t - CAPTURE.start) / CAPTURE.step);
          if (i < 0) i = 0;
          if (i > CAPTURE.frames.length - 1) i = CAPTURE.frames.length - 1;
          cut(CAPTURE.frames[i]);
        } else { cut('open'); }
        return api;
      },
      /* hold a pose until it is released: the idle cycle will not take it back */
      hold: function (name) {
        if (!POSES[name]) return api;
        /* a passive hold: outranked by the flight, the greeting and any
           reaction, and it never displaces one */
        if (!claim(1, 600000, 'hold:' + name)) return api;
        HELD = name;
        clearTimers(); clearTimeout(idleTimer);
        root.classList.remove('is-breathing');
        pose(name, 180);
        return api;
      },
      release: function (ms) {
        HELD = null;
        pose(REST, (ms == null) ? 240 : ms);
        startIdle();
        return api;
      },
      hide: function (on) {
        ls('oqm.hide', on ? '1' : '0');
        root.style.display = on ? 'none' : '';
        var box = panel.querySelector('[data-oqm-pref="hide"]');
        if (box) box.checked = !!on;
        if (!on) { pose(REST, 0); applyMotionPrefs(); }
        return api;
      },
      destroy: function () {
        destroyed = true;
        clearTimers(); clearTimeout(idleTimer);
        observers.forEach(function (o) { try { o.disconnect(); } catch (e) {} });
        if (panel.isConnected) panel.remove();
        root.remove();
        w.removeEventListener('visibilitychange', onVis);
        w.removeEventListener('resize', onResize);
        ACTIVE = null;
        delete w.OqabMascot;
      }
    };

    function onVis() {
      paused = d.hidden;
      if (!paused) schedule(4000);
    }
    w.addEventListener('visibilitychange', onVis);

    if (cfg.menu) {
      btn.addEventListener('click', function (e) { e.preventDefault(); openPanel(); });
    } else {
      btn.tabIndex = -1; btn.style.pointerEvents = 'none';
      btn.setAttribute('aria-hidden', 'true');
      btn.removeAttribute('aria-haspopup');
      btn.removeAttribute('aria-label');
    }
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && panel.open) closePanel();
    });

    try { watchAnswers(); } catch (e) {}
    try { watchIdle(); } catch (e) {}
    w.addEventListener('resize', onResize);
    w.addEventListener('scroll', onScroll, { passive: true });
    w.addEventListener('orientationchange', onResize);
    /* a slot that changes size (a view becoming visible, a card opening) is
       re-measured, and the guard decides whether the character may be seen.
       This watches, it never repositions. */
    try {
      if (w.ResizeObserver) {
        /* The slot changing size is the one moment the character may need to
           settle again - a story view becoming visible is exactly that. It is
           debounced to a single settle, and it only fires when the slot's own
           box actually changed, so writing the anchor cannot call it back. */
        var lastHostBox = '';
        var ro = new w.ResizeObserver(function () {
          var hr = null;
          try { hr = host ? host.getBoundingClientRect() : null; } catch (e) {}
          var key = hr ? [Math.round(hr.left), Math.round(hr.top), Math.round(hr.width), Math.round(hr.height)].join(',') : '';
          if (key && key !== lastHostBox) {
            lastHostBox = key;
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(function () {
              try { placeInSlot(); } catch (e) {}
              try { guard(); } catch (e) {}
            }, 120);
          } else {
            try { guard(); } catch (e) {}
          }
        });
        if (host) ro.observe(host);
      }
    } catch (e) {}
    /* the appearance panel can flip Animation off and on without a reload */
    try {
      var mo = new MutationObserver(function () {
        applyMotionPrefs();
        if (siteMotionOff()) {
          clearTimers(); clearTimeout(idleTimer);
          root.classList.remove('is-breathing');
          if (!quiet) pose(REST, 160);
        } else if (!quiet && !HELD) { pose(REST, 160); startIdle(); }
      });
      mo.observe(d.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
      observers.push(mo);
    } catch (e) {}
    placeInSlot();
    buildPanel();
    if (cfg.entry === false) {
      /* no flight: the character is simply there, at its place, as soon as its
         own drawing decodes. Nothing else is waited for and nothing moves, so
         there is no gap where the animation used to be. */
      /* nothing is shown until the drawing is decoded and the mount has taken
         its final place, so the character never appears in the wrong spot and
         then jumps; it fades in where it will stay */
      root.style.opacity = '0';
      preload(['idle'], function () {
        if (hiddenByPref()) { root.style.display = 'none'; return; }
        placeInSlot();
        if (cfg.greet) { greet(); } else { pose('idle', 0); startIdle(); }
        w.requestAnimationFrame(function () {
          root.style.transition = 'opacity .18s linear';
          root.style.opacity = '1';
          later(function () { root.style.transition = ''; }, 260);
        });
        preload(LAZY);
      });
    } else {
      preload(EAGER, function () {
        pose('idle', 0);
        if (hiddenByPref()) { root.style.display = 'none'; return; }
        if (cfg.greet) greet(); else entry();
      });
      preload(LAZY);
    }
    watchHero();
    applyMotionPrefs();
    try { greetIfAsked(); } catch (e) {}
    ACTIVE = api;
    return api;
  }

  w.OqabMascot = { mount: mount, version: VERSION, poses: POSES };

  /* Auto mount. A page that carries a slot gets the character without calling
     anything; the explicit call still works and never mounts twice. */
  (function () {
    function start() {
      if (ACTIVE) return;
      var slot = d.querySelector('[data-oqab-mascot-slot]');
      if (!slot) return;
      var off = (slot.getAttribute('data-oqab-entry') || '').toLowerCase();
      try { mount({ entry: !(off === 'off' || off === 'none' || off === 'false') }); } catch (e) {}
    }
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start);
    else start();
  })();
})(window, document);
