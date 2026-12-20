/* Preview storage scope. The preview shares a domain with the main site, so
   every key it writes is prefixed and nothing else on the domain is touched.
   clear() removes only this preview's keys. */
(function (w) {
  var P = 'oqprev.';
  var LEGACY = ["oqg."];
  /* One-time forward copy from the keys the main site wrote before this build
     existed. The main site saves to 'oqg.games.v1'; this build reads
     'oqprev.oqg.games.v1', so without the copy an existing library would look
     empty the day the build replaces the main site. It never overwrites a
     prefixed key - on this origin the prefixed one is the newer truth - and it
     leaves the old key in place, so running it on every load changes nothing
     after the first. */
  function migrate(real) {
    try {
      if (!real) return;
      var legacy = [], i, k;
      for (i = 0; i < real.length; i++) {
        k = real.key(i);
        for (var L = 0; L < LEGACY.length; L++) {
          if (k && k.indexOf(LEGACY[L]) === 0 && k.indexOf(P) !== 0) { legacy.push(k); break; }
        }
      }
      for (i = 0; i < legacy.length; i++) {
        var old = real.getItem(legacy[i]);
        if (old !== null && real.getItem(P + legacy[i]) === null) real.setItem(P + legacy[i], old);
      }
    } catch (e) {}
  }
  try { migrate(w.localStorage); } catch (e) {}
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
