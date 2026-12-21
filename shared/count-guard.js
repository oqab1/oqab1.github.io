/* Whether this page load may be counted as a visit.
 *
 * The visit pill adds one visit by calling abacus.jasoncameron.dev/hit/...; this
 * file decides whether that call is a hit or only a read, and it is the ONLY
 * place that decision is made, so the pages cannot drift apart.
 *
 * A load is NOT counted when any of these is true:
 *   1. the path contains /preview/            - a preview deploy, not the site
 *   2. navigator.webdriver is true            - an automated browser (ours)
 *   3. ?nocount=1 or localStorage.oqab.nocount === '1' - an explicit marker
 *   4. the host is localhost / 127.0.0.1 / *.local - a local server
 * A real visitor's browser carries none of these.
 *
 * When a load is not counted the same call reads /get/... instead of /hit/...,
 * so the pill shows the number and simply does not move. Nothing here ever
 * writes to the service except the ordinary hit a real visit makes, and no
 * counter is ever reset or adjusted.
 *
 *   OQCount.skip()          -> '' when the load counts, otherwise the reason
 *   OQCount.bump(key, fld)  -> Promise<number>  (hit or get, then the value)
 */
(function (w) {
  'use strict';
  var HUB = 'https://abacus.jasoncameron.dev';

  function skip(env) {
    var e = env || {};
    var path = e.path != null ? e.path : (w.location ? w.location.pathname : '');
    var search = e.search != null ? e.search : (w.location ? w.location.search : '');
    var host = e.host != null ? e.host : (w.location ? w.location.hostname : '');
    var webdriver = e.webdriver != null ? e.webdriver : (w.navigator ? w.navigator.webdriver === true : false);
    var marked = e.marked;
    if (marked == null) {
      try { marked = w.localStorage && w.localStorage.getItem('oqab.nocount') === '1'; } catch (err) { marked = false; }
    }
    if (String(path).indexOf('/preview/') >= 0) return 'preview';
    if (webdriver) return 'automated';
    if (/(^|[?&])nocount=1(&|$)/.test(String(search)) || marked) return 'flagged';
    var h = String(host || '');
    if (h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '[::1]' || /\.local$/.test(h)) return 'local';
    return '';
  }

  function url(key, field) {
    return HUB + '/' + (skip() ? 'get' : 'hit') + '/' + key + '/' + (field || 'visits');
  }

  function bump(key, field) {
    return fetch(url(key, field), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) { return (d && typeof d.value === 'number') ? d.value : 0; })
      .catch(function () { return 0; });
  }

  w.OQCount = { skip: skip, url: url, bump: bump, HUB: HUB };
})(window);
