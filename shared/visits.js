/* Site visits pill — shared by every section of oqab1.github.io.
   Same counter, same script and same look as the hub: one visit per page load is
   added to oqab-hub/visits, and the number shown is the site total the hub shows
   (hub + practice + vocabulary). A new section only needs this script tag; it
   mounts itself after the section hero, or into #siteVisits when the page has one. */
(function () {
  var HUB = 'https://abacus.jasoncameron.dev';

  function num(p) {
    return fetch(HUB + p, { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) { return (d && typeof d.value === 'number') ? d.value : 0; })
      .catch(function () { return 0; });
  }

  function mount() {
    var el = document.getElementById('siteVisits');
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

    var hit = num('/hit/oqab-hub/visits');
    Promise.all([hit, num('/get/oqab-games/dashboard'), num('/get/ahmedokap2-vocab/visits')])
      .then(function (v) {
        var total = v[0] + v[1] + v[2];
        if (!total) return;
        document.getElementById('vcount').textContent = total.toLocaleString('en-US');
        el.hidden = false;
      });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
