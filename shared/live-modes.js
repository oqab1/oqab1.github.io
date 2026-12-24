/* Live on every quiz: one script that puts "Live Quiz" beside Solo and Team
   wherever a quiz is chosen, and opens a room with that page's own questions.
   It writes the same frozen handoff the unified engine writes, so the host
   page needs no special case. Nothing here decides who may host: the host
   page asks for the account, and a guest only joins. */
(function (w) {
  'use strict';

  var KEY = 'oqe.host.v1';
  var HOST = '/oqab-games/live-host.html?uqe=1&import=';
  var SECONDS = 20, POINTS = 15;

  function pick() {
    for (var i = 0; i < arguments.length; i++) {
      var v = arguments[i];
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return '';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* One question model, whatever shape the page keeps: the engine's canonical
     rows, a practice game {q,c,a,w}, or the lesson items the site stores. */
  function toQuestions(rows) {
    var out = [];
    rows = rows || [];
    for (var i = 0; i < rows.length; i++) {
      var q = rows[i] || {};
      var opts = pick(q.options, q.opts, q.c) || [];
      if (!Array.isArray(opts) || opts.length < 2) continue;
      /* already canonical? keep its own ids and answer */
      if (opts[0] && typeof opts[0] === 'object') {
        var oids = opts.map(function (o, j) { return String((o && o.id) || ('o' + (j + 1))); });
        var cid = String(pick(q.correctOptionId, ''));
        var at = oids.indexOf(cid);
        if (at < 0) at = Number(pick(q.correctIndex, q.a, q.ans));
        if (!(at >= 0 && at < opts.length)) continue;
        out.push({
          id: String(pick(q.id, 'q' + (i + 1))),
          prompt: String(pick(q.prompt, q.stem, q.q)),
          options: opts.map(function (o, j) { return { id: oids[j], text: String((o && o.text != null) ? o.text : o) }; }),
          correctOptionId: oids[at],
          explanation: String(pick(q.explanation, q.why, q.w))
        });
        continue;
      }
      var idx = Number(pick(q.correctIndex, q.a, q.ans));
      if (!(idx >= 0 && idx < opts.length)) continue;
      out.push({
        id: 'q' + (i + 1),
        prompt: String(pick(q.prompt, q.stem, q.q)),
        options: opts.map(function (t, j) { return { id: 'o' + (j + 1), text: String(t) }; }),
        correctOptionId: 'o' + (idx + 1),
        explanation: String(pick(q.explanation, q.why, q.w))
      });
    }
    return out;
  }

  /* The frozen handoff the host page reads. Settings travel with it, so a room
     opened from here runs on the same numbers as one opened anywhere else. */
  function handoff(quiz, qs) {
    return {
      v: 1,
      quizId: String((quiz && quiz.id) || ''),
      contentVersion: 1,
      title: String(pick(quiz && quiz.title, 'Quiz')),
      rulesVersion: 1,
      settings: { live: { seconds: SECONDS, correct: POINTS, speedBonus: false } },
      questions: qs
    };
  }

  /* Open a room for this quiz. Returns {ok, why} so a caller can say what went
     wrong instead of navigating into a page that cannot find the handoff. */
  function host(quiz) {
    if (!quiz) return { ok: false, why: 'no quiz' };
    var qs = quiz.questions ? toQuestions(quiz.questions) : toQuestions(quiz.qs || quiz);
    if (!qs.length) return { ok: false, why: 'no questions' };
    var id = String(quiz.id || '') || ('live-' + qs.length);
    var payload = handoff({ id: id, title: quiz.title }, qs);
    try { localStorage.setItem(KEY, JSON.stringify(payload)); }
    catch (e) { return { ok: false, why: 'storage' }; }
    location.href = HOST + encodeURIComponent(id);
    return { ok: true };
  }

  function say(node, msg) {
    if (!node) { try { alert(msg); } catch (e) {} return; }
    var p = node.querySelector('[data-testid="live-modes-say"]');
    if (!p) {
      p = document.createElement('p');
      p.setAttribute('data-testid', 'live-modes-say');
      p.setAttribute('role', 'status');
      p.style.cssText = 'margin:.5rem 0 0;font-size:.9rem;color:#a63512';
      node.appendChild(p);
    }
    p.textContent = msg;
  }

  function fail(why) {
    if (why === 'storage') return 'This browser would not keep the room handoff, so the room was not opened. Allow site storage for this page, then try again.';
    if (why === 'no questions') return 'This quiz has no questions the live room can use, so it was not opened.';
    return 'The live room could not be opened from this page.';
  }

  /* ---- a legacy game page: the Live button sits with Solo and Team ---- */
  function pageQuiz() {
    var id = w.OQ_LEGACY_QUIZ;
    try { if (id && typeof gameById === 'function') { var g = gameById(id); if (g && g.qs && g.qs.length) return g; } } catch (e) {}
    try { if (typeof games !== 'undefined' && Array.isArray(games) && games.length) return games[0]; } catch (e) {}
    return null;
  }

  function placeChoice() {
    var panel = document.querySelector('[data-testid="choice"]');
    if (!panel) return;
    if (panel.querySelector('[data-testid="play-live"]')) return;
    var g = pageQuiz();
    if (!g) return;
    var row = panel.querySelector('.btns') || panel;
    var b = document.createElement('button');
    b.className = 'b-green big';
    b.setAttribute('data-testid', 'play-live');
    b.textContent = 'Live Quiz';
    b.addEventListener('click', function () {
      b.disabled = true;
      var r = host(g);
      if (!r.ok) { b.disabled = false; say(panel, fail(r.why)); }
    });
    row.appendChild(b);
    /* The page may still carry the older "also play in the new engine" bar,
       whose Live link just reopened the chooser. One Live control per page:
       this button replaces it. */
    try {
      var oldLive = document.querySelector('[data-testid="legacy-live"]');
      if (oldLive && oldLive.parentNode) oldLive.parentNode.removeChild(oldLive);
    } catch (e) {}
    var note = document.createElement('p');
    note.style.cssText = 'margin:.5rem 0 0;font-size:.9rem;color:#5f5647';
    note.textContent = 'Live: every student answers on their own phone with a room code.';
    row.parentNode.insertBefore(note, row.nextSibling);
  }

  /* ---- a lesson page: the same three ways to play, through one bar ---- */
  function lesson() {
    var cfg = w.OQ_LESSON_MODES;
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
    function rows(items) {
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

    /* The lesson pages already carry the older bar. If it is on the page, take
       its Live link over instead of drawing a second bar: one bar, one Live. */
    function upgrade(title, q) {
      var bar = document.querySelector('[data-testid="lesson-modes"]');
      if (!bar) return false;
      var link = bar.querySelector('[data-testid="lesson-live"]');
      if (!link) return false;
      if (link.getAttribute('data-live-ready') === '1') return true;
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-testid', 'lesson-live');
      b.setAttribute('data-live-ready', '1');
      b.textContent = 'Live';
      b.style.cssText = 'font:inherit;font-weight:700;border:0;cursor:pointer;padding:.5rem .9rem;border-radius:.45rem;background:#1c7d49;color:#fff';
      b.addEventListener('click', function () {
        b.disabled = true;
        var r = host({ id: 'packed-' + q.length, title: title, questions: q.map(function (t) {
          return { q: t[0], c: t[1], a: t[2], w: t[3] };
        }) });
        if (!r.ok) { b.disabled = false; say(bar, fail(r.why)); }
      });
      link.parentNode.replaceChild(b, link);
      return true;
    }

    function draw(title, q) {
      var base = cfg.base || '/oqab-games/';
      var link = base + '#q=' + pack(title, q);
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
        '<button type="button" data-testid="lesson-live" style="font:inherit;font-weight:700;border:0;cursor:pointer;padding:.5rem .9rem;border-radius:.45rem;background:#1c7d49;color:#fff">Live</button>' +
        '</div></div>';
      var live = box.querySelector('[data-testid="lesson-live"]');
      live.addEventListener('click', function () {
        live.disabled = true;
        var r = host({ id: 'packed-' + q.length, title: title, questions: q.map(function (t) {
          return { q: t[0], c: t[1], a: t[2], w: t[3] };
        }) });
        if (!r.ok) { live.disabled = false; say(box, fail(r.why)); }
      });
      function place() {
        if (box.parentNode) return;
        var h = document.getElementById('lesson') || document.querySelector('main');
        if (h && h.parentNode) h.parentNode.insertBefore(box, h);
        else document.body.insertBefore(box, document.body.firstChild);
      }
      place();
      setTimeout(place, 800);
      setTimeout(place, 2500);
    }

    fetch(src, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j) return;
      var items = Array.isArray(j) ? j : (j.items || []);
      var q = rows(items);
      if (!q.length) return;
      var h1 = document.querySelector('h1');
      var title = (cfg.title || (h1 && h1.textContent) || document.title || '')
        .replace(/\s*[|\u2013-]\s*Oqab.*$/i, '').replace(/\s+/g, ' ').trim();
      if (!title || /^lesson$/i.test(title)) {
        title = lesson.replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
      }
      /* The older bar may draw after this fetch returns, so keep trying for a
         few seconds before drawing one of our own. */
      if (upgrade(title, q)) return;
      var tries = 0;
      var t = setInterval(function () {
        if (upgrade(title, q)) { clearInterval(t); return; }
        if (++tries > 12) { clearInterval(t); draw(title, q); }
      }, 400);
    }).catch(function () {});
  }

  function boot() {
    if (w.OQ_LESSON_MODES) { lesson(); return; }
    placeChoice();
    try {
      new MutationObserver(function () { placeChoice(); }).observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
    setTimeout(placeChoice, 600);
    setTimeout(placeChoice, 1800);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  w.OQLiveModes = { host: host, questions: toQuestions, handoff: handoff };
})(window);
