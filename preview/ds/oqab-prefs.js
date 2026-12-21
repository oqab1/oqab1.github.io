/* Oqab English — reading preferences: text size, teaching font, projector,
   full screen, mascot visibility. Small, dependency-free, safe on a weak device. */
(function () {
  var KEY = 'oqab.prefs.v3';
  var root = document.documentElement;

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function save(p) {
    try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {}
  }

  var prefs = Object.assign({ textsize: 'm', font: 'mixed', projector: 'off', mascot: 'on' }, read());

  function apply() {
    root.setAttribute('data-textsize', prefs.textsize);
    root.setAttribute('data-font', prefs.font);
    root.setAttribute('data-mascot', prefs.mascot);
    document.body.classList.toggle('is-projector', prefs.projector === 'on');

    document.querySelectorAll('[data-ts]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-ts') === prefs.textsize));
    });
    document.querySelectorAll('[data-set-textsize]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-set-textsize') === prefs.textsize));
    });
    document.querySelectorAll('[data-set-font]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-set-font') === prefs.font));
    });
    document.querySelectorAll('[data-set-projector]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-set-projector') === prefs.projector));
    });
    document.querySelectorAll('[data-projector-toggle]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(prefs.projector === 'on'));
      b.classList.toggle('is-on', prefs.projector === 'on');
    });
    document.querySelectorAll('[data-set-mascot]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-set-mascot') === prefs.mascot));
    });
  }

  function set(k, v) { prefs[k] = v; save(prefs); apply(); }

  /* full screen: one owner for every page */
  function fsState() {
    var on = !!(document.fullscreenElement || document.webkitFullscreenElement);
    document.body.classList.toggle('is-fs', on);
    document.querySelectorAll('[data-fullscreen]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(on));
    });
  }

  function toggleFullscreen() {
    var el = document.documentElement;
    if (!(document.fullscreenElement || document.webkitFullscreenElement)) {
      var req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req) { var p = req.call(el); if (p && p.catch) p.catch(function () { document.body.classList.add('is-fs'); }); }
      else { document.body.classList.add('is-fs'); }
    } else {
      var ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (ex) { var q = ex.call(document); if (q && q.catch) q.catch(function () { document.body.classList.remove('is-fs'); }); }
    }
  }

  document.addEventListener('fullscreenchange', fsState);
  document.addEventListener('webkitfullscreenchange', fsState);

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-ts],[data-set-textsize],[data-set-font],[data-set-projector],[data-projector-toggle],[data-fullscreen],[data-set-mascot]');
    if (!t) return;
    if (t.hasAttribute('data-ts')) set('textsize', t.getAttribute('data-ts'));
    else if (t.hasAttribute('data-set-textsize')) set('textsize', t.getAttribute('data-set-textsize'));
    else if (t.hasAttribute('data-set-font')) set('font', t.getAttribute('data-set-font'));
    else if (t.hasAttribute('data-set-projector')) set('projector', t.getAttribute('data-set-projector'));
    else if (t.hasAttribute('data-projector-toggle')) set('projector', prefs.projector === 'on' ? 'off' : 'on');
    else if (t.hasAttribute('data-fullscreen')) toggleFullscreen();
    else if (t.hasAttribute('data-set-mascot')) set('mascot', t.getAttribute('data-set-mascot'));
  });

  /* keyboard: Alt+P projector, Alt+F full screen */
  document.addEventListener('keydown', function (e) {
    if (!(e.altKey || e.metaKey)) return;
    if (e.key === 'p' || e.key === 'P') { e.preventDefault(); set('projector', prefs.projector === 'on' ? 'off' : 'on'); }
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); toggleFullscreen(); }
  });

  window.OQAB_PREFS = {
    get: function () { return Object.assign({}, prefs); },
    set: set,
    fullscreen: toggleFullscreen
  };

  if (document.body) apply();
  else document.addEventListener('DOMContentLoaded', apply);
})();
