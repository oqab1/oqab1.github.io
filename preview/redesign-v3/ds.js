/* ==========================================================================
   Oqab English — design system v2 runtime (prototype)
   Vanilla JS, no dependencies. Each module guards for its own markup.
   Content comes from content.js (single source of truth).
   ========================================================================== */
(function () {
  "use strict";
  var C = window.OQAB_CONTENT || {};
  var SNAP = /[?&]snap/.test(location.search);

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem("oqab." + k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("oqab." + k, v); } catch (e) {} }
  };

  /* ---------- 1. Appearance --------------------------------------------- */
  var media = window.matchMedia("(prefers-color-scheme: dark)");
  var motionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
  var prefs = {
    theme: store.get("theme", "auto"),
    motion: store.get("motion", motionMedia.matches ? "off" : "on"),
    sound: store.get("sound", "off")
  };

  function applyTheme() {
    var dark = prefs.theme === "dark" || (prefs.theme === "auto" && media.matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", dark ? "#0A1725" : "#FAF7EF");
    document.querySelectorAll("[data-set-theme]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.setTheme === prefs.theme));
    });
  }
  function applyMotion() {
    document.documentElement.setAttribute("data-motion", prefs.motion);
    document.querySelectorAll("[data-set-motion]").forEach(function (b) {
      b.setAttribute("aria-pressed", String((b.dataset.setMotion === "on") === (prefs.motion === "on")));
    });
  }
  function applySound() {
    document.querySelectorAll("[data-set-sound]").forEach(function (b) {
      var on = (b.dataset.setSound === "on") === (prefs.sound === "on");
      b.setAttribute("aria-pressed", String(on));
      var lab = b.querySelector("[data-sound-label]");
      if (lab) lab.textContent = "Sound: " + (prefs.sound === "on" ? "on" : "off");
      else if (!b.querySelector("svg")) b.textContent = prefs.sound === "on" ? "On" : "Off";
    });
  }
  applyTheme(); applyMotion();

  media.addEventListener("change", function () { if (prefs.theme === "auto") applyTheme(); });

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-set-theme],[data-set-motion],[data-set-sound]");
    if (!t) return;
    if (t.dataset.setTheme) { prefs.theme = t.dataset.setTheme; store.set("theme", prefs.theme); applyTheme(); }
    if (t.dataset.setMotion) { prefs.motion = t.dataset.setMotion; store.set("motion", prefs.motion); applyMotion(); }
    if (t.dataset.setSound) { prefs.sound = t.dataset.setSound; store.set("sound", prefs.sound); applySound(); if (prefs.sound === "on") sound.blip(660); }
  });

  /* ---------- 2. Sound --------------------------------------------------- */
  var sound = (function () {
    var ctx = null;
    function ready() {
      if (prefs.sound !== "on") return null;
      if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
      if (ctx.state === "suspended") ctx.resume();
      return ctx;
    }
    function tone(f, dur, type, gain) {
      var c = ready(); if (!c) return;
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, c.currentTime);
      g.gain.exponentialRampToValueAtTime(gain || 0.07, c.currentTime + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + dur + 0.02);
    }
    return {
      blip: function (f) { tone(f || 520, 0.09, "triangle", 0.05); },
      right: function () { tone(660, 0.11, "sine", 0.07); setTimeout(function () { tone(880, 0.16, "sine", 0.06); }, 90); },
      wrong: function () { tone(220, 0.16, "sawtooth", 0.045); },
      score: function () { tone(760, 0.08, "square", 0.035); setTimeout(function () { tone(1010, 0.12, "square", 0.03); }, 80); },
      fanfare: function () { [523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { tone(f, 0.22, "triangle", 0.06); }, i * 130); }); }
    };
  })();
  applySound();

  /* ---------- 3. Scroll chrome ------------------------------------------ */
  var rail = document.querySelector(".progress-rail i");
  var header = document.querySelector(".site-header");
  function onScroll() {
    if (rail) {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      rail.style.width = (h > 0 ? Math.min(100, (window.scrollY / h) * 100) : 0) + "%";
    }
    if (header) header.classList.toggle("is-stuck", window.scrollY > 8);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  /* ---------- 4. Drawer, popover, search -------------------------------- */
  var drawer = document.querySelector(".drawer");
  document.querySelectorAll("[data-drawer-open]").forEach(function (b) {
    b.addEventListener("click", function () {
      if (drawer) { drawer.classList.add("is-open"); document.body.classList.add("is-locked"); }
      var f = drawer && drawer.querySelector("a,button"); if (f) f.focus();
    });
  });
  document.querySelectorAll("[data-drawer-close]").forEach(function (b) {
    b.addEventListener("click", function () { if (drawer) { drawer.classList.remove("is-open"); document.body.classList.remove("is-locked"); } });
  });
  if (drawer) drawer.addEventListener("click", function (e) { if (e.target === drawer) { drawer.classList.remove("is-open"); document.body.classList.remove("is-locked"); } });

  var pop = document.querySelector(".pop");
  var popBtn = document.querySelector("[data-pop-toggle]");
  if (pop && popBtn) {
    /* The display panel paints above the mascot, so the character steps aside
       while the panel is open and comes back when it closes. The component
       owns the behaviour through quiet() on the handle the shell mounted;
       nothing here reaches into its files or its markup. */
    function mascotQuiet(on) {
      var m = window.oqabMascot;
      if (!m || typeof m.quiet !== "function") return;
      try { m.quiet(!!on); } catch (e) {}
    }
    popBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = pop.classList.toggle("is-open");
      popBtn.setAttribute("aria-expanded", String(open));
      mascotQuiet(open);
    });
    document.addEventListener("click", function (e) {
      if (!pop.contains(e.target) && e.target !== popBtn) { pop.classList.remove("is-open"); popBtn.setAttribute("aria-expanded", "false"); mascotQuiet(false); }
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") { pop.classList.remove("is-open"); popBtn.setAttribute("aria-expanded", "false"); mascotQuiet(false); } });
  }

  var searchBtn = document.querySelector("[data-search-open]");
  var searchBox = document.querySelector("[data-search]");
  if (searchBtn && searchBox) {
    /* Resolved on use, not once at load: the header shell can replace the overlay's
       inner nodes after this file runs, and a captured node then takes every write
       while the panel on screen stays empty. */
    function liveBox() { return document.querySelector("[data-search]") || searchBox; }
    function liveInput() { return liveBox().querySelector("input"); }
    function liveList() { return liveBox().querySelector("[data-search-results]"); }
    /* Built on every render, not once at parse: content.js can publish its sections
       after this file runs, and an index captured at parse time stayed empty. */
    function index() {
      var src = (window.OQAB_CONTENT || C || {}).sections || [];
      return src.map(function (s) { return { t: s.t, u: s.u, k: s.s + " " + s.cat }; });
    }
    function render(q) {
      q = (q || "").trim().toLowerCase();
      var list = liveList();
      if (!list) return;
      var rows = index().filter(function (r) { return !q || (r.t + " " + r.k).toLowerCase().indexOf(q) > -1; });
      list.innerHTML = rows.length
        ? rows.map(function (r) { return '<a class="sr-item" href="' + r.u + '"><span>' + r.t + "</span><small>" + r.u + "</small></a>"; }).join("")
        : '<p class="sr-empty">Nothing matches “' + (q || "") + '”. Try “vocabulary”, “grammar” or “MAP”.</p>';
    }
    searchBtn.addEventListener("click", function () {
      var box = liveBox(), inp = liveInput();
      box.classList.add("is-open"); document.body.classList.add("is-locked");
      render(""); if (inp) inp.value = ""; setTimeout(function () { var i2 = liveInput(); if (i2) i2.focus(); }, 40);
    });
    searchBox.addEventListener("click", function (e) { var box = liveBox(); if (e.target === box) { box.classList.remove("is-open"); document.body.classList.remove("is-locked"); } });
    searchBox.addEventListener("input", function (e) { if (e.target && e.target.tagName === "INPUT") render(e.target.value); });
    var firstInput = liveInput();
    if (firstInput) firstInput.addEventListener("input", function () { render(firstInput.value); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && liveBox().classList.contains("is-open")) { liveBox().classList.remove("is-open"); document.body.classList.remove("is-locked"); }
      if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); liveBox().classList.add("is-open"); document.body.classList.add("is-locked"); var ik = liveInput(); if (ik) ik.focus(); }
    });
  }

  /* ---------- 5. Reveals, counters, rings ------------------------------- */
  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && reveals.length) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    reveals.forEach(function (el) { io.observe(el); });
  } else { reveals.forEach(function (el) { el.classList.add("is-in"); }); }

  function animateCount(el) {
    var target = parseFloat(el.dataset.count || "0"), dur = 1500, t0 = performance.now();
    if (prefs.motion === "off") { el.textContent = target.toLocaleString("en-US"); return; }
    function tick(t) {
      var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * e).toLocaleString("en-US");
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  var counters = document.querySelectorAll("[data-count]");
  if ("IntersectionObserver" in window && counters.length) {
    var cio = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { animateCount(en.target); cio.unobserve(en.target); } });
    }, { threshold: 0.4 });
    if (!SNAP) counters.forEach(function (c) { cio.observe(c); });
  } else { counters.forEach(function (c) { c.textContent = c.dataset.count; }); }

  var rings = document.querySelectorAll(".ring[data-pct]");
  rings.forEach(function (r) {
    var pct = Math.max(0, Math.min(100, parseFloat(r.dataset.pct)));
    r.style.setProperty("--off", String(283 - (283 * pct) / 100));
  });
  if ("IntersectionObserver" in window && rings.length) {
    var rio = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-in"); rio.unobserve(en.target); } });
    }, { threshold: 0.3 });
    rings.forEach(function (r) { rio.observe(r); });
  } else { rings.forEach(function (r) { r.classList.add("is-in"); }); }

  /* ---------- 6. Parallax ----------------------------------------------- */
  document.querySelectorAll("[data-parallax]").forEach(function (host) {
    if (!window.matchMedia("(hover:hover)").matches) return;
    host.addEventListener("pointermove", function (e) {
      if (prefs.motion === "off") return;
      var r = host.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5;
      var y = (e.clientY - r.top) / r.height - 0.5;
      host.querySelectorAll("[data-depth]").forEach(function (el) {
        var d = parseFloat(el.dataset.depth || "10");
        el.style.transform = "translate3d(" + (-x * d) + "px," + (-y * d) + "px,0)";
      });
    });
    host.addEventListener("pointerleave", function () {
      host.querySelectorAll("[data-depth]").forEach(function (el) { el.style.transform = ""; });
    });
  });

  /* ---------- 7. Word of the day (single source) ------------------------ */
  var word = C.wordOfTheDay ? C.wordOfTheDay() : null;
  if (word) {
    document.querySelectorAll("[data-wotd]").forEach(function (box) {
      var set = function (sel, val) { var el = box.querySelector(sel); if (el) el.textContent = val; };
      set("[data-w]", word.w); set("[data-pos]", word.pos);
      if (word.say) set("[data-say]", "/" + word.say + "/");
      set("[data-def]", word.def);
      set("[data-ex]", "“" + word.ex + "”");
      var u = box.querySelector("[data-unit]"); if (u) u.textContent = "Unit " + word.unit;
      var sp = box.querySelector("[data-speak]");
      if (sp) sp.addEventListener("click", function () {
        if ("speechSynthesis" in window) {
          var ut = new SpeechSynthesisUtterance(word.w); ut.lang = "en-US"; ut.rate = 0.92;
          window.speechSynthesis.cancel(); window.speechSynthesis.speak(ut);
        } else sound.blip(600);
      });
    });
    document.querySelectorAll("[data-wotd-word]").forEach(function (el) { el.textContent = word.w; });
  }

  /* ---------- 8. Interactive question (home) ---------------------------- */
  document.querySelectorAll("[data-question]").forEach(function (box) {
    var q = C.homeQuestion; if (!q) return;
    var stem = box.querySelector("[data-q-stem]"); if (stem) stem.textContent = q.stem;
    var opts = box.querySelector("[data-q-opts]");
    var fb = box.querySelector("[data-q-why]");
    var src = box.querySelector("[data-q-source]"); if (src) src.textContent = q.source;
    var streakEl = box.querySelector("[data-streak]");
    var streak = parseInt(store.get("streak", "3"), 10);
    function paintStreak() {
      if (!streakEl) return;
      streakEl.innerHTML = "";
      for (var i = 0; i < 7; i++) { var d = document.createElement("i"); if (i < streak) d.className = "on"; streakEl.appendChild(d); }
      var lab = box.querySelector("[data-streak-label]"); if (lab) lab.textContent = streak + "-day streak";
    }
    paintStreak();
    var answered = false;
    q.options.forEach(function (o, i) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "opt";
      b.innerHTML = '<span class="opt__key">' + "ABCD"[i] + "</span><span>" + o + "</span>";
      b.addEventListener("click", function () {
        if (answered) return; answered = true;
        var right = i === q.correct;
        opts.querySelectorAll(".opt").forEach(function (x, xi) {
          x.disabled = true;
          if (xi === q.correct) x.classList.add("is-right");
        });
        if (!right) b.classList.add("is-wrong");
        if (fb) { fb.hidden = false; fb.classList.add("is-in"); fb.innerHTML = "<b>" + (right ? "Right." : "Not quite.") + "</b> " + q.why; }
        if (right) { sound.right(); streak = Math.min(7, streak + 1); store.set("streak", String(streak)); paintStreak(); confetti(24); }
        else sound.wrong();
        var fal = document.querySelector("[data-falcon-home]");
        if (fal && window.OqabFalcon) window.OqabFalcon.setMood(fal, right ? "success" : "hint");
        var next = box.querySelector("[data-next]"); if (next) next.hidden = false;
      });
      opts.appendChild(b);
    });
  });

  /* ---------- 9. Grammar in Motion v2 ----------------------------------- */
  document.querySelectorAll("[data-gm]").forEach(function (gm) {
    var pairs = (C.grammar && C.grammar.pairs) || [];
    if (!pairs.length) return;
    var roles = C.grammar.roles || {};
    var idx = 0, phase = "from", speed = 1, timer = null;

    var chips = gm.querySelector("[data-gm-chips]");
    var stage = gm.querySelector("[data-gm-stage]");
    var note = gm.querySelector("[data-gm-note]");
    var toggle = gm.querySelector("[data-gm-toggle]");
    var replay = gm.querySelector("[data-gm-replay]");
    var speedSel = gm.querySelector("[data-gm-speed]");
    var legend = gm.querySelector("[data-gm-legend]");

    function renderChips() {
      chips.innerHTML = "";
      pairs.forEach(function (p, i) {
        var b = document.createElement("button");
        b.type = "button"; b.textContent = p.label;
        b.setAttribute("aria-pressed", String(i === idx));
        b.addEventListener("click", function () { idx = i; phase = "from"; renderChips(); paint(false); });
        chips.appendChild(b);
      });
    }

    function sentenceEl(side, conf) {
      var row = document.createElement("div");
      row.className = "gm__row gm__row--" + side;
      var line = document.createElement("p");
      line.className = "gm__line";
      conf.tokens.forEach(function (tok, i) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "tok tok--" + tok.role;
        b.textContent = tok.t;
        b.dataset.role = tok.role;
        b.style.setProperty("--i", String(i));
        var tag = document.createElement("span");
        tag.className = "tok__tag";
        tag.textContent = (roles[tok.role] || tok.role).split(" — ")[0];
        b.appendChild(tag);
        b.addEventListener("click", function () {
          b.classList.toggle("is-on");
          sound.blip(560);
        });
        line.appendChild(b);
      });
      row.appendChild(line);
      return row;
    }

    function paint(animate) {
      var p = pairs[idx];
      stage.innerHTML = "";
      var a = sentenceEl("from", p.from), b = sentenceEl("to", p.to);
      stage.appendChild(a); stage.appendChild(b);
      stage.classList.toggle("is-to", phase === "to");
      if (note) note.textContent = phase === "to" ? p.to.note : p.from.note;
      if (toggle) toggle.textContent = phase === "to" ? "Show the statement again" : "Show the question";
      if (legend) {
        legend.innerHTML = ["subject", "verb", "auxiliary", "question", "end"].map(function (r) {
          return '<span class="lg lg--' + r + '"><i></i>' + (roles[r] || r).split(" — ")[0] + "</span>";
        }).join("");
      }
      stage.style.setProperty("--gm-speed", String(speed));
      if (animate) { stage.classList.remove("is-playing"); void stage.offsetWidth; stage.classList.add("is-playing"); }
    }

    function transform() {
      phase = phase === "to" ? "from" : "to";
      paint(true);
      sound.blip(phase === "to" ? 700 : 600);
      if (timer) clearTimeout(timer);
    }

    renderChips();
    paint(false);
    if (toggle) toggle.addEventListener("click", transform);
    if (replay) replay.addEventListener("click", function () { paint(true); });
    if (speedSel) speedSel.addEventListener("change", function () { speed = parseFloat(speedSel.value) || 1; stage.style.setProperty("--gm-speed", String(speed)); paint(true); });
  });

  /* ---------- 10. Lesson flow ------------------------------------------- */
  var lesson = document.querySelector("[data-lesson]");
  if (lesson) {
    var fill = lesson.querySelector(".lprog__fill");
    var label = lesson.querySelector("[data-lprog-label]");
    var total = lesson.querySelectorAll("[data-step]").length;
    var done = 0;
    function paint() {
      if (fill) fill.style.width = Math.round((done / Math.max(1, total)) * 100) + "%";
      if (label) label.textContent = done + " of " + total + " steps";
    }
    paint();
    lesson.querySelectorAll("[data-step]").forEach(function (step) {
      step.addEventListener("step-done", function () {
        if (step.dataset.doneFlag) return;
        step.dataset.doneFlag = "1"; done++; paint();
        var m = lesson.querySelector("[data-mastery]");
        if (m) {
          var pct = Math.round((done / Math.max(1, total)) * 100);
          m.dataset.pct = String(pct);
          m.style.setProperty("--off", String(283 - (283 * pct) / 100));
          m.classList.add("is-in");
          var n = m.querySelector(".ring__n"); if (n) n.textContent = pct + "%";
        }
      });
    });
    lesson.querySelectorAll("[data-q]").forEach(function (card) {
      var answered = false;
      card.querySelectorAll(".opt").forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (answered) return; answered = true;
          var right = btn.dataset.correct === "1";
          card.querySelectorAll(".opt").forEach(function (o) {
            o.disabled = true;
            if (o.dataset.correct === "1") o.classList.add("is-right");
          });
          if (!right) btn.classList.add("is-wrong");
          var ex = card.querySelector(".explain"); if (ex) ex.hidden = false;
          var fb = card.querySelector(".feedback");
          if (fb) { fb.classList.add("is-in"); fb.textContent = right ? "Correct. Read the reason, then keep going." : "Look at the reason below, then try the next one."; }
          if (right) { sound.right(); confetti(18); } else sound.wrong();
          card.dispatchEvent(new CustomEvent("step-done", { bubbles: true }));
        });
      });
    });
    lesson.querySelectorAll("[data-complete]").forEach(function (b) {
      b.addEventListener("click", function () {
        b.dispatchEvent(new CustomEvent("step-done", { bubbles: true }));
        b.textContent = "Done ✓"; b.disabled = true; sound.fanfare();
      });
    });
  }

  /* ---------- 11. Vocabulary flashcards --------------------------------- */
  var vf = document.querySelector("[data-flash]");
  if (vf) {
    var list = (C.words || []).slice();
    var i2 = 0, flipped = false, known = {};
    var card = vf.querySelector("[data-card]");
    function paintCard() {
      var w = list[i2];
      var f = vf.querySelector("[data-face-front]"), b = vf.querySelector("[data-face-back]");
      if (f) {
        f.querySelector("[data-word]").textContent = w.w;
        f.querySelector("[data-pos]").textContent = w.pos;
        var say = f.querySelector("[data-say]");
        if (say) say.textContent = w.say ? "/" + w.say + "/" : "Unit " + w.unit;
      }
      if (b) { b.querySelector("[data-def]").textContent = w.def; b.querySelector("[data-ex]").textContent = "“" + w.ex + "”"; }
      card.classList.remove("is-flipped"); flipped = false;
      var c = vf.querySelector("[data-cardcount]"); if (c) c.textContent = (i2 + 1) + " / " + list.length;
      var k = vf.querySelector("[data-known]"); if (k) k.textContent = Object.keys(known).length;
      var bar = vf.querySelector("[data-vbar]"); if (bar) bar.style.width = Math.round((Object.keys(known).length / list.length) * 100) + "%";
    }
    paintCard();
    card.addEventListener("click", function () { card.classList.toggle("is-flipped"); flipped = !flipped; sound.blip(flipped ? 620 : 520); });
    vf.querySelectorAll("[data-rate]").forEach(function (b) {
      b.addEventListener("click", function () {
        known[list[i2].w] = b.dataset.rate;
        i2 = (i2 + 1) % list.length;
        paintCard();
        if (b.dataset.rate === "got") { sound.right(); confetti(10); } else sound.blip(480);
      });
    });
    var prev = vf.querySelector("[data-prev]"), next = vf.querySelector("[data-next-card]");
    if (prev) prev.addEventListener("click", function () { i2 = (i2 - 1 + list.length) % list.length; paintCard(); });
    if (next) next.addEventListener("click", function () { i2 = (i2 + 1) % list.length; paintCard(); });
  }

  /* ---------- 12. Leaderboard + achievements ---------------------------- */
  var lb = document.querySelector("[data-leaderboard]");
  if (lb) {
    var rows = [].slice.call(lb.querySelectorAll("[data-lb-row]"));
    rows.sort(function (a, b) { return parseFloat(b.dataset.score) - parseFloat(a.dataset.score); });
    rows.forEach(function (r, i) { r.style.order = String(i); r.querySelector("[data-rank]").textContent = String(i + 1); });
    if ("IntersectionObserver" in window) {
      var lio = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          if (!en.isIntersecting) return;
          en.target.classList.add("is-in");
          rows.forEach(function (r, i) {
            var bar = r.querySelector("[data-lb-bar]");
            if (bar) setTimeout(function () { bar.style.width = r.dataset.pct + "%"; }, i * 110);
          });
          lio.unobserve(en.target);
        });
      }, { threshold: 0.3 });
      lio.observe(lb);
    }
  }
  document.querySelectorAll("[data-badge]").forEach(function (b) {
    b.addEventListener("click", function () {
      b.classList.add("is-on"); sound.fanfare(); confetti(40);
      var fal = document.querySelector("[data-falcon-home]"); if (fal && window.OqabFalcon) window.OqabFalcon.setMood(fal, "success");
    });
  });

  /* ---------- 13. Game: the v1.30 rules, unchanged ----------------------- */
  var game = document.querySelector("[data-game]");
  if (game && C.quiz) {
    /* Rules read from the approved engine (oqab-games, v1.30):
       +15 correct, -5 wrong, scores never below 0; power-up 20% after a right
       answer from six kinds; challenge 7% (+30/-10); gift 10% after a right
       answer, steal up to 15, max 3; tiles = questions, no power tile shown. */
    var RULES = { correct: 15, wrong: 5, pup: 0.2, chal: 0.07, chalBonus: 30, chalWrong: 10, giftRate: 0.1, giftPoints: 15, giftMax: 3, shiftMax: 30, shiftBonus: 15, stealMax: 15 };
    var QS = C.quiz.questions;
    var teams = [
      { name: "Team A", color: "#E9BA62", score: 0, shield: false, frozen: false },
      { name: "Team B", color: "#57BA8C", score: 0, shield: false, frozen: false },
      { name: "Team C", color: "#7FB6E8", score: 0, shield: false, frozen: false },
      { name: "Team D", color: "#E8927C", score: 0, shield: false, frozen: false },
      { name: "Team E", color: "#C4A6E8", score: 0, shield: false, frozen: false }
    ];
    var turn = 0, used = {}, giftCount = 0, current = null, answered = false;

    var board = game.querySelector("[data-board]");
    var teamBox = game.querySelector("[data-teams]");
    var modal = game.querySelector("[data-qmodal]");
    var powerBox = game.querySelector("[data-powercard]");

    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }

    function paintBoard() {
      board.innerHTML = "";
      QS.forEach(function (q, i) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "tile" + (used[i] ? " is-done" : "");
        b.dataset.i = String(i);
        b.innerHTML = '<span class="tile__n">' + (i + 1) + '</span>';
        b.disabled = !!used[i];
        b.setAttribute("aria-label", "Question " + (i + 1) + (used[i] ? " done" : ""));
        b.addEventListener("click", function () { openQuestion(i); });
        board.appendChild(b);
      });
    }

    function paintTeams() {
      teamBox.innerHTML = "";
      teams.forEach(function (t, i) {
        var row = document.createElement("div");
        row.className = "team" + (i === turn ? " is-active" : "");
        row.innerHTML =
          '<span class="team__dot" style="background:' + t.color + '"></span>' +
          '<span class="team__name">' + esc(t.name) + (t.shield ? ' <span class="badge-shield" title="Shield: blocks the next Steal, Freeze or Shift">🛡</span>' : '') + (t.frozen ? ' <span class="badge-frozen" title="Frozen: next turn on half the timer">❄</span>' : '') + '</span>' +
          '<span class="team__score" data-score="' + i + '">' + t.score + '</span>';
        teamBox.appendChild(row);
      });
      var tn = game.querySelector("[data-turn-name]");
      if (tn) tn.textContent = teams[turn].name;
    }

    function addScore(i, d) {
      var before = teams[i].score;
      teams[i].score = Math.max(0, teams[i].score + d);
      var el = teamBox.querySelector('[data-score="' + i + '"]');
      if (el) {
        el.textContent = teams[i].score;
        el.classList.add("bump", d > 0 ? "up" : "down");
        setTimeout(function () { el.classList.remove("bump", "up", "down"); }, 560);
      }
      return teams[i].score - before;
    }

    function openQuestion(i) {
      current = i; answered = false;
      var q = QS[i];
      modal.querySelector("[data-qstem]").textContent = q.q;
      modal.querySelector("[data-qteam]").textContent = teams[turn].name + " answering";
      modal.querySelector("[data-quizname]").textContent = C.quiz.title;
      var opts = modal.querySelector("[data-qopts]"); opts.innerHTML = "";
      q.o.forEach(function (o, k) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "opt"; b.dataset.k = String(k);
        b.innerHTML = '<span class="opt__key">' + "ABCD"[k] + "</span><span>" + esc(o) + "</span>";
        b.addEventListener("click", function () { answer(k); });
        opts.appendChild(b);
      });
      modal.querySelector("[data-qwhy]").hidden = true;
      modal.classList.add("is-open");
      document.body.classList.add("is-locked");
      modal.querySelector(".modal__box").classList.add("is-in");
      sound.blip(620);
    }

    function answer(k) {
      if (answered) return; answered = true;
      var q = QS[current], right = k === q.a;
      modal.querySelectorAll(".opt").forEach(function (o, oi) {
        o.disabled = true;
        if (oi === q.a) o.classList.add("is-right");
        if (oi === k && !right) o.classList.add("is-wrong");
      });
      var why = modal.querySelector("[data-qwhy]");
      why.hidden = false;
      why.innerHTML = "<b>" + (right ? "Correct." : "Not quite.") + "</b> " + esc(q.w);
      var delta = right ? RULES.correct : -RULES.wrong;
      addScore(turn, delta);
      used[current] = right ? "ok" : "no";
      if (right) { sound.right(); confetti(26); } else sound.wrong();

      var after = function () {
        closeModal();
        paintBoard();
        if (right) {
          /* gift first: the engine gives the gift instead of a power-up on that answer */
          if (maybeGift()) return;
          maybePower();
        } else {
          nextTurn();
        }
      };
      setTimeout(after, right ? 1300 : 1900);
    }

    function closeModal() {
      modal.classList.remove("is-open");
      document.body.classList.remove("is-locked");
    }

    function nextTurn() { turn = (turn + 1) % teams.length; paintTeams(); }

    function maybeGift() {
      if (giftCount >= RULES.giftMax) return false;
      var targets = teams.map(function (t, i) { return { t: t, i: i }; }).filter(function (x) { return x.i !== turn && x.t.score > 0; });
      if (!targets.length) return false;
      if (Math.random() >= RULES.giftRate) return false;
      giftCount++;
      showGift(targets);
      return true;
    }

    function showGift(targets) {
      var box = powerBox;
      box.hidden = false;
      box.className = "powercard powercard--gift";
      box.innerHTML =
        '<div class="powercard__ico">🎁</div>' +
        '<h3>Gift card</h3>' +
        '<p><b>' + esc(teams[turn].name) + '</b>, take points from one team. You can only take what they have.</p>' +
        '<div class="powercard__acts">' +
        targets.map(function (x) {
          var amt = Math.min(RULES.giftPoints, x.t.score);
          return '<button class="btn btn--sm" data-take="' + x.i + '">Take ' + amt + ' from ' + esc(x.t.name) + ' (' + x.t.score + ')</button>';
        }).join("") +
        '</div>';
      box.querySelectorAll("[data-take]").forEach(function (b) {
        b.addEventListener("click", function () {
          var from = parseInt(b.dataset.take, 10);
          var amt = Math.min(RULES.giftPoints, teams[from].score);
          addScore(from, -amt); addScore(turn, amt);
          sound.score(); confetti(30);
          box.hidden = true;
          toast(teams[turn].name + " took " + amt + " from " + teams[from].name);
          nextTurn();
        });
      });
    }

    var SPECIALS = {
      steal: { ico: "🦹", name: "Steal", text: "Take up to 15 points from a team you choose that is not on zero." },
      swap: { ico: "🔀", name: "Power Shift", text: "Move up to 30 points from a team that is ahead to your team. If nobody is ahead, you get +15." },
      freeze: { ico: "❄️", name: "Freeze", text: "A team you choose plays their next turn on half the timer." },
      double: { ico: "⚖️", name: "Double or Nothing", text: "Choose Play Safe (+15 / −5) or Take the Risk (+30 / −10)." },
      fifty: { ico: "½", name: "50:50", text: "Two wrong options are removed before you answer." },
      shield: { ico: "🛡", name: "Shield", text: "Your next right answer earns a shield that blocks the next Steal, Freeze or Shift." }
    };

    function maybePower() {
      if (Math.random() >= RULES.pup) { nextTurn(); return; }
      var keys = Object.keys(SPECIALS);
      var kind = keys[Math.floor(Math.random() * keys.length)];
      showPower(kind);
    }

    function showPower(kind) {
      var sp = SPECIALS[kind];
      var box = powerBox;
      box.hidden = false;
      box.className = "powercard powercard--" + kind;
      var extra = "";
      if (kind === "steal" || kind === "freeze") {
        var cands = teams.map(function (t, i) { return { t: t, i: i }; }).filter(function (x) { return x.i !== turn && !x.t.shield && (kind === "freeze" || x.t.score > 0); });
        extra = cands.length
          ? '<div class="powercard__acts">' + cands.map(function (x) {
              return '<button class="btn btn--sm btn--ghost" data-hit="' + x.i + '">' + (kind === "steal" ? "Steal from " : "Freeze ") + esc(x.t.name) + '</button>';
            }).join("") + '</div>'
          : '<p class="powercard__none">No team can be chosen right now, so the card passes.</p>';
      } else if (kind === "swap") {
        var ahead = teams.map(function (t, i) { return { t: t, i: i }; }).filter(function (x) { return x.i !== turn && x.t.score > teams[turn].score && !x.t.shield; });
        extra = ahead.length
          ? '<div class="powercard__acts">' + ahead.map(function (x) {
              return '<button class="btn btn--sm btn--ghost" data-shift="' + x.i + '">Shift from ' + esc(x.t.name) + ' (' + x.t.score + ')</button>';
            }).join("") + '</div>'
          : '<button class="btn btn--sm" data-shift="-1">Nobody is ahead: take +' + RULES.shiftBonus + '</button>';
      } else if (kind === "double") {
        extra = '<div class="powercard__acts"><button class="btn btn--sm" data-double="safe">Play safe (+15 / −5)</button><button class="btn btn--sm btn--gold" data-double="risk">Take the risk (+30 / −10)</button></div>';
      } else {
        extra = '<button class="btn btn--sm" data-ok>Got it</button>';
      }
      box.innerHTML = '<div class="powercard__ico">' + sp.ico + '</div><h3>' + sp.name + '</h3><p>' + sp.text + '</p>' + extra;
      box.classList.add("is-in");

      var close = function (msg) { box.hidden = true; if (msg) toast(msg); nextTurn(); };
      box.querySelectorAll("[data-hit]").forEach(function (b) {
        b.addEventListener("click", function () {
          var i = parseInt(b.dataset.hit, 10);
          if (kind === "steal") { var amt = Math.min(RULES.stealMax, teams[i].score); addScore(i, -amt); addScore(turn, amt); close("Stole " + amt + " from " + teams[i].name); }
          else { teams[i].frozen = true; paintTeams(); close(teams[i].name + " is frozen: next turn on half the timer"); }
        });
      });
      box.querySelectorAll("[data-shift]").forEach(function (b) {
        b.addEventListener("click", function () {
          var i = parseInt(b.dataset.shift, 10);
          if (i < 0) { addScore(turn, RULES.shiftBonus); close("+" + RULES.shiftBonus + " bonus"); return; }
          var amt = Math.min(RULES.shiftMax, teams[i].score);
          addScore(i, -amt); addScore(turn, amt); close("Shifted " + amt + " from " + teams[i].name);
        });
      });
      box.querySelectorAll("[data-double]").forEach(function (b) {
        b.addEventListener("click", function () {
          var safe = b.dataset.double === "safe";
          teams[turn]._double = safe ? { right: RULES.correct, wrong: -RULES.wrong } : { right: RULES.chalBonus, wrong: -RULES.chalWrong };
          close(safe ? "Next right answer is +15" : "Next right answer is +30, wrong is −10");
        });
      });
      box.querySelectorAll("[data-ok]").forEach(function (b) {
        b.addEventListener("click", function () {
          if (kind === "shield") { teams[turn].shield = true; paintTeams(); close(teams[turn].name + " now carries a shield"); }
          else if (kind === "fifty") {
            var q = QS[current];
            var wrongs = q.o.map(function (_, k) { return k; }).filter(function (k) { return k !== q.a; });
            modal.querySelectorAll(".opt").forEach(function (o, oi) { if (wrongs.slice(0, 2).indexOf(oi) > -1) o.classList.add("is-cut"); });
            close("50:50 used on the next question");
          } else close();
        });
      });
    }

    function openPodium() {
      var sorted = teams.slice().sort(function (a, b) { return b.score - a.score; });
      var box = game.querySelector("[data-podium-box]");
      box.hidden = false;
      box.innerHTML = '<h2 style="text-align:center;margin-bottom:.2em">' + esc(C.quiz.title) + '</h2>' +
        '<div class="podium">' + sorted.slice(0, 3).map(function (t, i) {
          return '<div class="pod pod--' + (i + 1) + '"><div class="pod__n">' + t.score + '</div><div class="pod__t">' + esc(t.name) + '</div></div>';
        }).join("") + '</div>' +
        '<div class="podium__rest">' + sorted.slice(3).map(function (t) { return esc(t.name) + " · " + t.score; }).join(" &nbsp;·&nbsp; ") + '</div>';
      box.scrollIntoView({ behavior: prefs.motion === "off" ? "auto" : "smooth", block: "center" });
      confetti(140); sound.fanfare();
      var fal = document.querySelector("[data-falcon-home]"); if (fal && window.OqabFalcon) window.OqabFalcon.setMood(fal, "success");
    }

    /* timer: 30s, half when frozen */
    var timerBar = game.querySelector("[data-timer-bar]");
    var timerText = game.querySelector("[data-timer-text]");
    var total = 30, left = 30, running = false;
    function paintTimer() {
      if (!timerBar) return;
      var c = 2 * Math.PI * 26;
      timerBar.style.strokeDasharray = String(c);
      timerBar.style.strokeDashoffset = String(c * (1 - left / total));
      if (timerText) timerText.textContent = String(Math.ceil(left));
    }
    paintTimer();
    var tBtn = game.querySelector("[data-timer-toggle]");
    if (tBtn) tBtn.addEventListener("click", function () {
      running = !running;
      tBtn.textContent = running ? "Pause" : "Start timer";
      if (running) sound.blip(700);
    });
    setInterval(function () {
      if (!running) return;
      left = left > 0 ? left - 0.25 : total;
      paintTimer();
      if (left <= 0.25) sound.wrong();
    }, 250);

    var podBtn = game.querySelector("[data-podium]");
    if (podBtn) podBtn.addEventListener("click", openPodium);

    /* projector mode and full screen are owned by oqab-prefs.js, so the
       state is the same on every page and survives a reload */

    paintBoard(); paintTeams();

    if (/[?&]snap/.test(location.search)) {
      teams[0].score = 45; teams[1].score = 30; teams[2].score = 15;
      used[0] = "ok"; used[3] = "no"; used[4] = "ok";
      paintBoard(); paintTeams();
    }
  }

  /* ---------- helpers --------------------------------------------------- */
  function toast(msg) {
    var el = document.querySelector(".toast");
    if (!el) { el = document.createElement("div"); el.className = "toast"; document.body.appendChild(el); }
    el.textContent = msg; el.classList.add("is-in");
    clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove("is-in"); }, 2800);
  }
  function confetti(n) {
    if (prefs.motion === "off") return;
    var wrap = document.querySelector(".confetti");
    if (!wrap) { wrap = document.createElement("div"); wrap.className = "confetti"; document.body.appendChild(wrap); }
    var colors = ["#D9A441", "#1F6B4F", "#57BA8C", "#E9BA62", "#7FB6E8"];
    for (var i = 0; i < n; i++) {
      var p = document.createElement("i");
      p.style.left = Math.random() * 100 + "vw";
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = (1.6 + Math.random() * 1.4) + "s";
      p.style.animationDelay = (Math.random() * 0.35) + "s";
      wrap.appendChild(p);
      setTimeout(function (node) { return function () { node.remove(); }; }(p), 3600);
    }
  }

  /* static-snapshot mode for screenshots */
  if (SNAP) {
    document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("is-in"); });
    document.querySelectorAll("[data-count]").forEach(function (el) { el.textContent = parseFloat(el.dataset.count).toLocaleString("en-US"); delete el.dataset.count; });
    document.querySelectorAll(".ring").forEach(function (r) { r.classList.add("is-in"); });
  }

  window.OqabDS = { toast: toast, confetti: confetti, sound: sound, prefs: prefs };
})();
