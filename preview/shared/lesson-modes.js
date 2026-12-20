/* Every lesson gets the same three ways to play, through the one engine.
   The page says where its questions live; this turns them into the same packed
   quiz the maker produces, so Solo, Team and Live all run on the shared engine
   with no per-lesson code. */
(function () {
  var cfg = window.OQ_LESSON_MODES;
  if (!cfg || !cfg.src) return;
  var p = new URLSearchParams(location.search);
  var lesson = p.get('lesson') || p.get('skill') || p.get('id') || '';
  if (!lesson) return;
  var src = cfg.src.replace('{lesson}', encodeURIComponent(lesson));

  function b64e(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function pack(title, qs) {
    var obj = { v: 1, a: '', t: String(title || 'This lesson').slice(0, 60),
      s: String(cfg.subject || '').slice(0, 30), g: String(cfg.grade || ''), l: String(cfg.level || ''),
      q: qs };
    return 'u' + b64e(new TextEncoder().encode(JSON.stringify(obj)));
  }
  function toQuestions(items) {
    var out = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || !it.stem || !it.options || typeof it.correct_index !== 'number') continue;
      var why = '';
      if (it.explanation && typeof it.explanation === 'object') {
        why = it.explanation.evidence_or_rule || it.explanation.answer || '';
      } else if (typeof it.explanation === 'string') why = it.explanation;
      out.push([it.stem, it.options, it.correct_index, why]);
    }
    return out;
  }
  function draw(title, payload) {
    var base = cfg.base || '/preview/oqab-games/';
    var link = base + '#q=' + payload;
    var box = document.createElement('div');
    box.className = 'oq-lesson-modes';
    box.setAttribute('data-testid', 'lesson-modes');
    box.innerHTML =
      '<div style="max-width:760px;margin:0 auto 1rem;padding:.9rem 1rem;border:2px solid #d9d1c0;border-radius:.6rem;background:#fffdf7">' +
      '<b>Play this lesson</b>' +
      '<p style="margin:.2rem 0 .6rem;font-size:.9rem;color:#5b5347">Solo on your own, Team on one screen, or Live with a code. All three use the same questions.</p>' +
      '<div style="display:flex;gap:.5rem;flex-wrap:wrap">' +
      '<a data-testid="lesson-solo" href="' + link + '" style="text-decoration:none;padding:.5rem .9rem;border-radius:.45rem;background:#123566;color:#fff;font-weight:700">Solo</a>' +
      '<a data-testid="lesson-team" href="' + link + '" style="text-decoration:none;padding:.5rem .9rem;border-radius:.45rem;background:#1a8fd6;color:#fff;font-weight:700">Team</a>' +
      '<a data-testid="lesson-live" href="' + link + '" style="text-decoration:none;padding:.5rem .9rem;border-radius:.45rem;background:#1c7d49;color:#fff;font-weight:700">Live</a>' +
      '</div></div>';
    /* Sit above the lesson, as a sibling of its container, so the lesson's own
       render cannot wipe the bar when it redraws. */
    function place() {
      if (box.parentNode) return;
      var host = document.getElementById('lesson') || document.querySelector('main');
      if (host && host.parentNode) host.parentNode.insertBefore(box, host);
      else document.body.insertBefore(box, document.body.firstChild);
    }
    place();
    setTimeout(place, 800);
    setTimeout(place, 2500);
  }
  fetch(src, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    if (!j) return;
    var items = Array.isArray(j) ? j : (j.items || []);
    var qs = toQuestions(items);
    if (!qs.length) return;
    var h1 = document.querySelector('h1');
    var title = (cfg.title || (h1 && h1.textContent) || document.title || '')
      .replace(/\s*[|\u2013-]\s*Oqab.*$/i, '').replace(/\s+/g, ' ').trim();
    /* "Lesson" or nothing on its own is not a name: use the skill's own words. */
    if (!title || /^lesson$/i.test(title)) {
      title = lesson.replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    }
    draw(title, pack(title, qs));
  }).catch(function () {});
})();
