/* MAP Training UI helpers: text scale, option buttons, feedback box, skill cards. */
(function () {
  var MAP = (window.MAP = window.MAP || {});

  /* ---------- text size (A− / A+), remembered on the device ---------- */
  MAP.scale = {
    KEY: 'oqab-map-scale',
    get: function () { try { return parseFloat(localStorage.getItem(MAP.scale.KEY)) || 1; } catch (e) { return 1; } },
    set: function (v) {
      v = Math.min(1.5, Math.max(0.85, Math.round(v * 100) / 100));
      document.documentElement.style.setProperty('--scale', v);
      try { localStorage.setItem(MAP.scale.KEY, v); } catch (e) {}
      return v;
    },
    init: function () {
      MAP.scale.set(MAP.scale.get());
      var minus = document.getElementById('fminus'), plus = document.getElementById('fplus');
      if (minus) minus.addEventListener('click', function () { MAP.scale.set(MAP.scale.get() - 0.1); });
      if (plus) plus.addEventListener('click', function () { MAP.scale.set(MAP.scale.get() + 0.1); });
    }
  };

  /* ---------- option buttons ---------- */
  MAP.ui = {
    letters: ['A', 'B', 'C', 'D'],
    options: function (item, opts) {
      opts = opts || {};
      var html = '<div class="opts" role="group" aria-label="Answer choices">';
      item.options.forEach(function (text, i) {
        var cls = 'opt';
        if (opts.reveal) {
          if (i === item.correct_index) cls += ' correct';
          else if (i === opts.chosen) cls += ' wrong';
          else cls += ' dim';
        }
        if (opts.chosen === i && !opts.reveal) cls += ' chosen';
        html += '<button type="button" class="' + cls + '" data-i="' + i + '"' +
          (opts.disabled ? ' disabled' : '') + '>' +
          '<span class="ltr" aria-hidden="true">' + MAP.ui.letters[i] + '</span>' +
          '<span class="otext">' + MAP.esc(text) + '</span></button>';
      });
      html += '</div>';
      return html;
    },

    /* Which option does a single distractor note talk about? Explicit data wins;
       otherwise match the note's own words against each wrong option. -1 when unsure. */
    noteTarget: function (item, note) {
      if (typeof item.distractor_index === 'number') return item.distractor_index;
      if (!note) return -1;
      var STOP = { a: 1, an: 1, the: 1, is: 1, it: 1, its: 1, of: 1, to: 1, in: 1, on: 1, and: 1, or: 1, but: 1, not: 1, be: 1, can: 1, do: 1, does: 1, so: 1, if: 1, at: 1, as: 1, by: 1, he: 1, she: 1, we: 1, you: 1, they: 1, his: 1, her: 1, this: 1, that: 1, with: 1, for: 1, from: 1, was: 1, are: 1, were: 1 };
      var words = function (s) {
        return (String(s || '').toLowerCase().match(/[a-z']+/g) || []).filter(function (w) { return !STOP[w]; })
          .map(function (w) { return w.length > 5 ? w.slice(0, 5) : w; });   /* rough stem: practising / practice / practised */
      };
      var nw = words(note);
      var best = -1, bestScore = 0;
      (item.options || []).forEach(function (o, i) {
        if (i === item.correct_index) return;
        var ow = words(o);
        if (!ow.length) return;
        var hit = ow.filter(function (w) { return nw.indexOf(w) >= 0; }).length;
        var score = hit / ow.length;
        if (score > bestScore) { bestScore = score; best = i; }
      });
      return bestScore >= 0.5 ? best : -1;
    },

    feedback: function (item, chosen, correct) {
      var ex = item.explanation || {};
      var h = '<div class="fb ' + (correct ? 'right' : 'wrong') + '" role="status">';
      if (correct) {
        h += '<h3>Correct: ' + MAP.esc(item.options[item.correct_index]) + '</h3>';
        h += '<p class="en"><b>Why:</b> ' + MAP.esc(ex.evidence_or_rule || '') + '</p>';
        if (ex.strategy) h += '<p class="en"><b>Next time:</b> ' + MAP.esc(ex.strategy) + '</p>';
      } else {
        var pick = item.options[chosen] || '';
        var notes = ex.option_notes || item.option_notes || null;
        var own = notes ? (notes[chosen] || notes[String(chosen)]) : null;
        var target = own ? chosen : MAP.ui.noteTarget(item, ex.distractor_note);
        if (!own && target === chosen) own = ex.distractor_note;
        h += '<h3>Not this one. You picked: ' + MAP.esc(pick) + '</h3>';
        h += own
          ? '<p class="en"><b>Why your choice is wrong:</b> ' + MAP.esc(own) + '</p>'
          : '<p class="en"><b>Why your choice is wrong:</b> it does not fit the evidence in the question, so it cannot be the best answer.</p>';
        h += '<p class="en"><b>Correct answer:</b> ' + MAP.esc(item.options[item.correct_index]) + '</p>';
        h += '<p class="en"><b>Why:</b> ' + MAP.esc(ex.evidence_or_rule || '') + '</p>';
        if (!own && ex.distractor_note) {
          h += target >= 0
            ? '<p class="en"><b>Why the tempting answer (' + MAP.esc(item.options[target]) + ') fails:</b> ' + MAP.esc(ex.distractor_note) + '</p>'
            : '<p class="en"><b>Why the tempting wrong answer fails:</b> ' + MAP.esc(ex.distractor_note) + '</p>';
        }
        if (ex.strategy) h += '<p class="en"><b>Next time:</b> ' + MAP.esc(ex.strategy) + '</p>';
      }
      h += '</div>';
      return h;
    },

    passage: function (p) {
      if (!p) return '';
      return '<div class="passage"><h3>' + MAP.esc(p.title) + '</h3>' +
        p.text.split(/\n+/).map(function (par) { return '<p>' + MAP.esc(par) + '</p>'; }).join('') +
        '</div>';
    },

    skillCard: function (profile, sk) {
      var s = MAP.skillState(profile, sk.id);
      var st = MAP.STATES[s.state] || MAP.STATES.new;
      var band = s.band ? MAP.band(s.band) : null;
      var attempts = s.attempts ? s.attempts + (s.attempts === 1 ? ' answer' : ' answers') : 'No answers yet';
      return '<article class="skill ' + sk.subject + '">' +
        '<div class="sn">SKILL ' + sk.n + ' · ' + (sk.subject === 'reading' ? 'READING' : 'LANGUAGE USAGE') + '</div>' +
        '<div class="sname">' + MAP.esc(sk.name) + '</div>' +
        '<div class="sar">' + MAP.esc(sk.ar) + '</div>' +
        '<div class="smeta"><span class="tag ' + st.cls + '">' + st.en + '</span>' +
        (band ? '<span class="tag band">Band ' + band.id + ' · ' + MAP.esc(band.name) + '</span>' : '') +
        '<span class="attempts">' + attempts + '</span>' +
        '<a class="small" style="margin-left:auto" href="/skill-practice/map/">Train this skill &rarr;</a></div>' +
        '</article>';
    },

    bandRows: function (profile, skills) {
      var out = '';
      skills.forEach(function (sk) {
        var s = MAP.skillState(profile, sk.id);
        var b = s.band || MAP.adaptive.currentBand(profile, sk.id);
        var bd = MAP.band(b);
        out += '<div class="bandrow"><div><div class="bl">' + MAP.esc(sk.name) + '<span class="sar2">' + MAP.esc(sk.ar) + '</span></div>' +
          '<div class="bd">' + (s.attempts ? s.attempts + ' answers' : 'Not started') + '</div></div>' +
          '<span class="tag band">Band ' + b + ' · ' + MAP.esc(bd.name) + '</span></div>';
      });
      return out;
    }
  };


  /* ---------- bilingual toggle (Arabic default) ---------- */
  MAP.lang = {
    KEY: 'oqab-map-lang',
    get: function () { try { return localStorage.getItem(MAP.lang.KEY) === 'en' ? 'en' : 'ar'; } catch (e) { return 'ar'; } },
    set: function (l) {
      try { localStorage.setItem(MAP.lang.KEY, l); } catch (e) {}
      MAP.lang.apply(l);
    },
    apply: function (l) {
      var blocks = document.querySelectorAll('[data-lang]');
      for (var i = 0; i < blocks.length; i++) {
        var el = blocks[i];
        var show = el.getAttribute('data-lang') === l;
        el.hidden = !show;
        el.setAttribute('lang', el.getAttribute('data-lang') === 'ar' ? 'ar' : 'en');
      }
      var btns = document.querySelectorAll('[data-langbtn]');
      for (var j = 0; j < btns.length; j++) {
        var b = btns[j];
        var on = b.getAttribute('data-langbtn') === l;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.className = on ? 'langbtn on' : 'langbtn';
      }
      if (document.body && document.body.getAttribute('data-langpage') === 'bilingual') {
        document.documentElement.lang = l === 'ar' ? 'ar' : 'en';
        document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
      }
      var label = document.getElementById('langToggle');
      if (label) label.setAttribute('aria-label', l === 'ar' ? 'Switch to English' : 'التبديل إلى العربية');
    },
    init: function () {
      var btns = document.querySelectorAll('[data-langbtn]');
      for (var j = 0; j < btns.length; j++) {
        btns[j].addEventListener('click', function () { MAP.lang.set(this.getAttribute('data-langbtn')); });
      }
      MAP.lang.apply(MAP.lang.get());
    }
  };

  MAP.ui.init = function () {
    MAP.scale.init();
    MAP.lang.init();
  };
})();
