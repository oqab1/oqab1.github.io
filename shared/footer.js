/* One shared footer for every section.
   Opt in per page with <div data-oqfooter></div>, or call OQFooter.mount(el).
   The visit counter pill keeps its sitewide design and stays in English. */
(function () {
  var VERSION = 'v1.9 - 12 Dec 2026';
  var WA = 'https://wa.me/966599840950';
  var LINKS = [
    { label: 'About', href: '/about/' },
    { label: 'Suggestions', href: '/suggestions/' },
    { label: 'Privacy notice', href: '/privacy/' }
  ];
  function build(counterKey) {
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
    if (counterKey) {
      var pill = document.createElement('div');
      pill.id = 'siteVisits';
      pill.className = 'visits';
      pill.setAttribute('data-counter', counterKey);
      pill.hidden = true;
      f.appendChild(pill);
    }
    f.appendChild(nav);
    f.appendChild(wa);
    f.appendChild(credit);
    f.appendChild(ver);
    return f;
  }
  function mount(target) {
    var host = target || document.querySelector('[data-oqfooter]');
    if (!host) return null;
    var key = host.getAttribute('data-counter') || '';
    var f = build(key);
    if (key && !window.__oqVisitsLoaded) {
      window.__oqVisitsLoaded = true;
      var sc = document.createElement('script');
      sc.src = '/shared/visits.js';
      document.body.appendChild(sc);
    }
    if (host.parentNode) host.parentNode.replaceChild(f, host); else host.appendChild(f);
    return f;
  }
  window.OQFooter = { mount: mount, build: build };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { mount(); });
  else mount();
})();
