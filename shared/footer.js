/* One shared footer for every section.
   Opt in per page with <div data-oqfooter></div>, or call OQFooter.mount(el).
   One footer only: no per-section visit counter. The single site-wide total
   lives in the home hero. */
(function () {
  var VERSION = 'v1.9 - 12 Dec 2026';
  var WA = 'https://wa.me/966599840950';
  var LINKS = [
    { label: 'About', href: '/about/' },
    { label: 'Suggestions', href: '/suggestions/' },
    { label: 'Privacy notice', href: '/privacy/' }
  ];
  function build() {
    var f = document.createElement('footer');
    f.className = 'oqfoot';
    var nav = document.createElement('p');
    nav.className = 'oqfoot-links';
    LINKS.forEach(function (l, i) {
      if (i) nav.appendChild(document.createTextNode(' \u00b7 '));
      var a = document.createElement('a');
      a.href = l.href; a.textContent = l.label;
      nav.appendChild(a);
    });
    var wa = document.createElement('a');
    wa.className = 'oqfoot-wa';
    wa.href = WA; wa.target = '_blank'; wa.rel = 'noopener';
    wa.textContent = 'WhatsApp +966 59 984 0950';
    var credit = document.createElement('p');
    credit.className = 'oqfoot-credit';
    credit.textContent = 'Created by Mr. Ahmed Oqab';
    var ver = document.createElement('span');
    ver.className = 'oqfoot-ver';
    ver.textContent = VERSION;
    f.appendChild(nav);
    f.appendChild(wa);
    f.appendChild(credit);
    f.appendChild(ver);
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
