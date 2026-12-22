/* Oqab English — header component (v1, unreleased draft).
 *
 * One script per page. It mounts the same header the home prototype draws,
 * brings the icon sprite and the display-settings behaviour with it, and
 * leaves the page's own content untouched.
 *
 *   <script src="/preview/redesign-v3/oqab-header.js" data-page="vocabulary" defer></script>
 */
(function () {
  'use strict';
  if (window.__oqabHeader) return;

  var ME = document.currentScript || (function () {
    var s = document.getElementsByTagName('script');
    return s[s.length - 1];
  })();
  var ROOT = (ME && ME.getAttribute('data-root')) || '/preview/';
  var ACTIVE = (ME && ME.getAttribute('data-page')) || '';

  var LINKS = [
    ['practice', ROOT + 'oqab-games/', 'Practice'],
    ['vocabulary', 'vocabulary.html', 'Vocabulary'],
    ['map', ROOT + 'map-training/', 'MAP'],
    ['grammar', ROOT + 'grammar-grade-7/', 'Grammar'],
    ['skills', ROOT + 'skill-practice/', 'Skills'],
    ['dashboard', 'dashboard.html', 'Dashboard']
  ];

  var SPRITE = '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">' +
    '<symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16.5 16.5 21 21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>' +
    '<symbol id="i-settings" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.9 1.9M16.6 16.6l1.9 1.9M18.5 5.5l-1.9 1.9M7.4 16.6l-1.9 1.9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>' +
    '<symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>' +
    '<symbol id="i-menu" viewBox="0 0 24 24"><path d="M3.5 7h17M3.5 12h17M3.5 17h17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>' +
    '</svg>';

  function el(tag, cls, attrs, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (attrs) for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (html != null) n.innerHTML = html;
    return n;
  }

  function icon(id) { return '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'; }

  function navMarkup() {
    return LINKS.map(function (l) {
      var on = l[0] === ACTIVE ? ' aria-current="page"' : '';
      return '<a href="' + l[1] + '"' + on + '>' + l[2] + '</a>';
    }).join('');
  }

  function toolsMarkup() {
    return '' +
      '<div class="textsize" role="group" aria-label="Reading size">' +
        '<span>Text</span>' +
        '<button data-ts="s" style="font-size:.78rem" aria-label="Smaller text">A</button>' +
        '<button data-ts="m" style="font-size:.95rem" aria-pressed="true" aria-label="Normal text">A</button>' +
        '<button data-ts="l" style="font-size:1.12rem" aria-label="Larger text">A</button>' +
      '</div>' +
      '<button class="icon-btn" data-search-open aria-label="Search the site">' + icon('i-search') + '</button>' +
      '<button class="icon-btn" data-pop-toggle aria-label="Display settings" aria-expanded="false">' + icon('i-settings') + '</button>' +
      '<a class="icon-btn" href="' + ROOT + 'account/" aria-label="Your account">' + icon('i-user') + '</a>' +
      '<button class="icon-btn burger" data-drawer-open aria-label="Open menu">' + icon('i-menu') + '</button>';
  }

  function popMarkup() {
    return '' +
      '<h4>Appearance</h4>' +
      '<div class="pop__row"><span class="pop__label">Theme<span class="pop__hint">Light, dark, or follow the device</span></span>' +
        '<div class="seg"><button data-set-theme="auto">Auto</button><button data-set-theme="light">Light</button><button data-set-theme="dark">Dark</button></div></div>' +
      '<div class="pop__row"><span class="pop__label">Animation<span class="pop__hint">Turn motion off for a calm page</span></span>' +
        '<div class="seg"><button data-set-motion="on">On</button><button data-set-motion="off">Off</button></div></div>' +
      '<div class="pop__row"><span class="pop__label">Sound<span class="pop__hint">Feedback tones and game blips</span></span>' +
        '<div class="seg"><button data-set-sound="on">On</button><button data-set-sound="off">Off</button></div></div>' +
      '<div class="pop__row"><span class="pop__label">Reading size<span class="pop__hint">For long reading sessions</span></span>' +
        '<div class="seg"><button data-set-textsize="s">Small</button><button data-set-textsize="m">Normal</button><button data-set-textsize="l">Large</button></div></div>';
  }

  function findAnchor() {
    var a = document.querySelector('[data-oqab-header]') ||
      document.querySelector('header.site-header') ||
      document.querySelector('header') ||
      document.querySelector('div.hdr, div.navbar, div.topbar, div.top-bar');
    if (a) return a;
    var nav = document.querySelector('nav');
    return nav ? nav.parentElement : null;
  }

  function build() {
    var head = el('header', 'site-header');
    var wrap = el('div', 'wrap hdr');
    var brand = el('a', 'brand', { href: ROOT },
      '<img class="brand__mark" src="' + ROOT + 'assets/logo/header-dark.png" alt="" width="40" height="40">' +
      '<span class="brand__name">Oqab English<small>Mr. Ahmed Oqab</small></span>');
    var nav = el('nav', 'nav', { 'aria-label': 'Main' }, navMarkup());
    var tools = el('div', 'hdr__tools', null, toolsMarkup());
    var pop = el('div', 'pop', { role: 'dialog', 'aria-label': 'Display settings' }, popMarkup());
    wrap.appendChild(brand); wrap.appendChild(nav); wrap.appendChild(tools); wrap.appendChild(pop);
    head.appendChild(wrap);
    return head;
  }

  function mount() {
    if (!document.getElementById('i-search')) {
      document.body.insertBefore(el('div', 'oqab-sprite', { 'aria-hidden': 'true' }, SPRITE), document.body.firstChild);
    }
    var anchor = findAnchor();
    var head = build();
    if (anchor && anchor.parentNode) anchor.parentNode.replaceChild(head, anchor);
    else document.body.insertBefore(head, document.body.firstChild);
    wire(head);
    document.documentElement.setAttribute('data-oqab-header', 'mounted');
  }

  function wire(head) {
    var pop = head.querySelector('.pop');
    var toggle = head.querySelector('[data-pop-toggle]');
    function closePop() { if (pop) pop.classList.remove('is-open'); if (toggle) toggle.setAttribute('aria-expanded', 'false'); }
    if (toggle) toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = pop.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', function (e) {
      if (pop && pop.classList.contains('is-open') && !pop.contains(e.target)) closePop();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(); });

    var searchBtn = head.querySelector('[data-search-open]');
    if (searchBtn) searchBtn.addEventListener('click', function () {
      var own = document.querySelector('[data-search-input], #siteSearch, .search input');
      if (own) { own.focus(); return; }
      document.dispatchEvent(new CustomEvent('oqab:search-open'));
    });

    var burger = head.querySelector('[data-drawer-open]');
    if (burger) burger.addEventListener('click', function () {
      var drawer = document.querySelector('.drawer, [data-drawer]');
      if (drawer) { drawer.classList.add('is-open'); document.body.classList.add('drawer-open'); }
    });

    var ts = head.querySelectorAll('[data-ts]');
    [].forEach.call(ts, function (b) {
      b.addEventListener('click', function () {
        [].forEach.call(ts, function (o) { o.removeAttribute('aria-pressed'); });
        b.setAttribute('aria-pressed', 'true');
        var size = b.getAttribute('data-ts');
        document.documentElement.setAttribute('data-textsize', size);
        var panel = document.querySelector('[data-set-textsize="' + size + '"]');
        if (panel) panel.click();
      });
    });
  }

  window.__oqabHeader = { version: 2, mount: mount, findAnchor: findAnchor };
  /* Mount as early as the parser allows: the script is loaded without defer, so
     the header exists before first paint and nothing jumps when it arrives. */
  if (document.readyState === 'loading') {
    var early = function () { if (!document.documentElement.getAttribute('data-oqab-header')) mount(); };
    document.addEventListener('readystatechange', early);
    document.addEventListener('DOMContentLoaded', early);
  } else mount();
})();
