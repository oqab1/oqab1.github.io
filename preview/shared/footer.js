/* One shared footer for every section.
   Opt in per page with <div data-oqfooter></div>, or call OQFooter.mount(el).
   One footer only: no per-section visit counter. The single site-wide total
   lives in the home hero. */
(function () {
  var VERSION = 'v1.27 - 21 Dec 2026';   /* the one place the site version lives */
  var WA = 'https://wa.me/966599840950';
  /* one set of contact links: the three site pages and WhatsApp, in one row */
  var LINKS = [
    { label: 'About', href: '/preview/about/' },
    { label: 'Suggestions', href: '/preview/suggestions/' },
    { label: 'Privacy notice', href: '/preview/privacy/' },
    { label: 'WhatsApp +966 59 984 0950', href: WA, external: true }
  ];
  function build() {
    var f = document.createElement('footer');
    f.className = 'oqfoot';
    var brand = document.createElement('div');
    brand.className = 'oqfoot-brand';
    brand.innerHTML = '<img class="oqfoot-mark" src="/preview/assets/logo/footer-light-96-2x.png" width="96" height="96" alt="Oqab English logo" decoding="async">' +
      '<span class="oqfoot-word"><span class="oqbrand-o">Oqab</span> <span class="oqbrand-e">English</span></span>';
    /* the cream footer takes the ring-free mark, the dark footer the ringed one */
    var mark = brand.querySelector('.oqfoot-mark');
    var syncMark = function () {
      var want = document.documentElement.classList.contains('dark') ? '/preview/assets/logo/footer-dark-96-2x.png' : '/preview/assets/logo/footer-light-96-2x.png';
      if (mark.getAttribute('src') !== want) mark.setAttribute('src', want);
    };
    syncMark();
    try { new MutationObserver(syncMark).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
    var nav = document.createElement('p');
    nav.className = 'oqfoot-links';
    LINKS.forEach(function (l, i) {
      if (i) nav.appendChild(document.createTextNode(' \u00b7 '));
      var a = document.createElement('a');
      a.href = l.href; a.textContent = l.label;
      if (l.external) { a.target = '_blank'; a.rel = 'noopener'; }
      nav.appendChild(a);
    });
    var credit = document.createElement('p');
    credit.className = 'oqfoot-credit';
    credit.textContent = 'Created by Mr. Ahmed Oqab';
    f.appendChild(brand);
    f.appendChild(nav);
    f.appendChild(credit);
    return f;
  }
  function mount(target) {
    var host = target || document.querySelector('[data-oqfooter]');
    if (!host) return null;
    var f = build();
    if (host.parentNode) host.parentNode.replaceChild(f, host); else host.appendChild(f);
    return f;
  }
  window.OQFooter = { mount: mount, build: build };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { mount(); });
  else mount();
})();
