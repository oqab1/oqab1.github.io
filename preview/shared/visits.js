/* Site visits pill — shared by every section of oqab1.github.io.
   Each section has its own counter: the mount point carries data-counter="oqab-map"
   (or oqab-skill-practice, ...), and the pill adds one visit to that counter and shows
   that section's own number. The hub shows the total across all sections.
   A new section only needs this script tag plus its data-counter; with no mount point
   the script mounts itself after the section hero. */
(function (w) {
  var HUB = 'https://abacus.jasoncameron.dev';

  /* Whether this load may be counted is decided in count-guard.js, one place. */
  function num(key, field) {
    if (w.OQCount) return w.OQCount.bump(key, field || 'visits');
    return fetch(HUB + '/hit/' + key + '/' + (field || 'visits'), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) { return (d && typeof d.value === 'number') ? d.value : 0; })
      .catch(function () { return 0; });
  }

  function mount() {
    var el = document.getElementById('siteVisits');
    var key = (el && el.getAttribute('data-counter')) || 'oqab-hub';
    if (!el) {
      el = document.createElement('div');
      el.id = 'siteVisits';
      var hero = document.querySelector('.mt-hero') || document.querySelector('main');
      if (hero && hero.parentNode) hero.parentNode.insertBefore(el, hero.nextSibling);
      else document.body.insertBefore(el, document.body.firstChild);
    }
    el.className = 'visits';
    el.hidden = true;
    el.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 5c-5 0-9 4.5-9 7s4 7 9 7 9-4.5 9-7-4-7-9-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm0-6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>' +
      '<b id="vcount">0</b><span class="vl">visits</span>';

    num(key).then(function (own) {
      if (!own) return;
      document.getElementById('vcount').textContent = own.toLocaleString('en-US');
      el.hidden = false;
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})(window);
