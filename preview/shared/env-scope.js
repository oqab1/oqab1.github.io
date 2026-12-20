/* Preview storage scope. The preview shares a domain with the main site, so
   every key it writes is prefixed and nothing else on the domain is touched.
   clear() removes only this preview's keys. */
(function (w) {
  var P = 'oqprev.';
  function wrap(real) {
    if (!real || real.__scoped) return real;
    var o = {
      getItem: function (k) { return real.getItem(P + String(k)); },
      setItem: function (k, v) { return real.setItem(P + String(k), v); },
      removeItem: function (k) { return real.removeItem(P + String(k)); },
      key: function (i) { var k = real.key(i); return (k == null) ? null : (k.indexOf(P) === 0 ? k.slice(P.length) : null); },
      clear: function () {
        var drop = [];
        for (var i = 0; i < real.length; i++) { var k = real.key(i); if (k && k.indexOf(P) === 0) drop.push(k); }
        drop.forEach(function (k) { real.removeItem(k); });
      },
      __scoped: true
    };
    Object.defineProperty(o, 'length', { get: function () {
      var n = 0;
      for (var i = 0; i < real.length; i++) { var k = real.key(i); if (k && k.indexOf(P) === 0) n++; }
      return n;
    } });
    return o;
  }
  try { Object.defineProperty(w, 'localStorage', { value: wrap(w.localStorage), configurable: true }); } catch (e) {}
  try { Object.defineProperty(w, 'sessionStorage', { value: wrap(w.sessionStorage), configurable: true }); } catch (e) {}
})(window);
