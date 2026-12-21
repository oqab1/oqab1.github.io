/* Oqab English — reading preferences: text size, teaching font, projector.
   Small, dependency-free, and safe on a weak device. */
(function () {
  var KEY = 'oqab.prefs.v3';
  var root = document.documentElement;

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function save(p) {
    try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {}
  }

  var prefs = Object.assign({ textsize: 'm', font: 'mixed', projector: 'off' }, read());

  function apply() {
    root.setAttribute('data-textsize', prefs.textsize);
    root.setAttribute('data-font', prefs.font);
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
    });
  }

  function set(k, v) { prefs[k] = v; save(prefs); apply(); }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-ts],[data-set-textsize],[data-set-font],[data-set-projector],[data-projector-toggle]');
    if (!t) return;
    if (t.hasAttribute('data-ts')) set('textsize', t.getAttribute('data-ts'));
    else if (t.hasAttribute('data-set-textsize')) set('textsize', t.getAttribute('data-set-textsize'));
    else if (t.hasAttribute('data-set-font')) set('font', t.getAttribute('data-set-font'));
    else if (t.hasAttribute('data-set-projector')) set('projector', t.getAttribute('data-set-projector'));
    else if (t.hasAttribute('data-projector-toggle')) set('projector', prefs.projector === 'on' ? 'off' : 'on');
  });

  /* projector mode is also a page state for a classroom screen */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'p' && (e.altKey || e.metaKey)) { set('projector', prefs.projector === 'on' ? 'off' : 'on'); }
  });

  window.OQAB_PREFS = { get: function () { return Object.assign({}, prefs); }, set: set };

  if (document.body) apply();
  else document.addEventListener('DOMContentLoaded', apply);
})();
