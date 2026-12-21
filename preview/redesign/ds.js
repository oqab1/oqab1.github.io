/* ==========================================================================
   Oqab English — Design System v2 (prototype runtime)
   Vanilla JS, no dependencies. Every module guards for its own markup, so the
   same file loads on every page.
   ========================================================================== */
(function () {
  "use strict";

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem("oqab." + k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("oqab." + k, v); } catch (e) {} }
  };

  /* ---------- 1. Appearance: theme, motion, sound ------------------------ */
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
    document.documentElement.setAttribute("data-theme-pref", prefs.theme);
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

  /* ---------- 2. Sound (synthesised, no files) -------------------------- */
  var sound = (function () {
    var ctx = null;
    function ready() {
      if (prefs.sound !== "on") return null;
      if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
      if (ctx.state === "suspended") ctx.resume();
      return ctx;
    }
    function tone(freq, dur, type, gain) {
      var c = ready(); if (!c) return;
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || "sine"; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, c.currentTime);
      g.gain.exponentialRampToValueAtTime(gain || 0.07, c.currentTime + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      o.connect(g); g.connect(c.destination);
      o.start(); o.stop(c.currentTime + dur + 0.02);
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

  /* ---------- 3. Scroll progress + sticky header ------------------------ */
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

  /* ---------- 4. Drawer + settings popover ------------------------------ */
  var drawer = document.querySelector(".drawer");
  document.querySelectorAll("[data-drawer-open]").forEach(function (b) {
    b.addEventListener("click", function () {
      if (drawer) { drawer.classList.add("is-open"); document.body.classList.add("is-locked"); }
      var first = drawer && drawer.querySelector("a,button"); if (first) first.focus();
    });
  });
  document.querySelectorAll("[data-drawer-close]").forEach(function (b) {
    b.addEventListener("click", function () { if (drawer) { drawer.classList.remove("is-open"); document.body.classList.remove("is-locked"); } });
  });
  if (drawer) drawer.addEventListener("click", function (e) { if (e.target === drawer) { drawer.classList.remove("is-open"); document.body.classList.remove("is-locked"); } });

  var pop = document.querySelector(".pop");
  var popBtn = document.querySelector("[data-pop-toggle]");
  if (pop && popBtn) {
    popBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = pop.classList.toggle("is-open");
      popBtn.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("click", function (e) {
      if (!pop.contains(e.target) && e.target !== popBtn) { pop.classList.remove("is-open"); popBtn.setAttribute("aria-expanded", "false"); }
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") { pop.classList.remove("is-open"); popBtn.setAttribute("aria-expanded", "false"); } });
  }

  /* ---------- 5. Search (client-side index of the real site) ------------ */
  var INDEX = [
    { t: "Practice sets · Oqab Practice", u: "/preview/oqab-games/", k: "quiz games team practice sets questions" },
    { t: "Make your own quiz", u: "/preview/oqab-games/make-your-own-quiz.html", k: "quiz maker community quizzes build" },
    { t: "Oqab Vocabulary · 300 words, 15 units", u: "/preview/english-vocabulary/", k: "sadlier vocabulary flashcards units" },
    { t: "MAP Training", u: "/preview/map-training/", k: "map reading language usage diagnostic grades 5-8" },
    { t: "Grammar · Grade 7", u: "/preview/grammar-grade-7/", k: "grammar units lessons review grade 7" },
    { t: "Skill Practice · 48 skills", u: "/preview/skill-practice/", k: "skills micro lessons reading language" },
    { t: "Diagnostic · parent level check", u: "/preview/diagnostic/", k: "diagnostic level test parent" },
    { t: "Student quizzes", u: "/preview/quizzes/", k: "student quizzes community submit" },
    { t: "About Mr. Ahmed Oqab", u: "/preview/about/", k: "about teacher celta riyadh" },
    { t: "Account", u: "/preview/account/", k: "account profile sign in progress" },
    { t: "Suggestions", u: "/preview/suggestions/", k: "suggestions feedback form" },
    { t: "Privacy", u: "/preview/privacy/", k: "privacy policy data" }
  ];
  var searchBtn = document.querySelector("[data-search-open]");
  var searchBox = document.querySelector("[data-search]");
  if (searchBtn && searchBox) {
    var input = searchBox.querySelector("input");
    var list = searchBox.querySelector("[data-search-results]");
    function render(q) {
      q = (q || "").trim().toLowerCase();
      var rows = INDEX.filter(function (r) { return !q || (r.t + " " + r.k).toLowerCase().indexOf(q) > -1; });
      list.innerHTML = rows.length
        ? rows.map(function (r) { return '<a class="sr-item" href="' + r.u + '"><span>' + r.t + "</span><small>" + r.u + "</small></a>"; }).join("")
        : '<p class="sr-empty">Nothing matches “' + (q || "") + '”. Try “vocabulary”, “grammar” or “MAP”.</p>';
    }
    searchBtn.addEventListener("click", function () {
      searchBox.classList.add("is-open"); document.body.classList.add("is-locked");
      render(""); input.value = ""; setTimeout(function () { input.focus(); }, 40);
    });
    searchBox.addEventListener("click", function (e) { if (e.target === searchBox) { searchBox.classList.remove("is-open"); document.body.classList.remove("is-locked"); } });
    input.addEventListener("input", function () { render(input.value); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && searchBox.classList.contains("is-open")) { searchBox.classList.remove("is-open"); document.body.classList.remove("is-locked"); }
      if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); searchBox.classList.add("is-open"); document.body.classList.add("is-locked"); input.focus(); }
    });
  }

  /* ---------- 6. Reveal on scroll -------------------------------------- */
  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && reveals.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("is-in"); });
  }

  /* ---------- 7. Counters ---------------------------------------------- */
  function animateCount(el) {
    var target = parseFloat(el.dataset.count || "0");
    var dec = (el.dataset.dec | 0);
    var dur = 1500, t0 = performance.now();
    if (prefs.motion === "off") { el.textContent = target.toLocaleString("en-US", { minimumFractionDigits: dec }); return; }
    function tick(t) {
      var p = Math.min(1, (t - t0) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = (target * eased).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  var counters = document.querySelectorAll("[data-count]");
  if ("IntersectionObserver" in window && counters.length) {
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { animateCount(en.target); cio.unobserve(en.target); } });
    }, { threshold: 0.4 });
    counters.forEach(function (c) { cio.observe(c); });
  } else {
    counters.forEach(function (c) { c.textContent = c.dataset.count; });
  }

  /* ---------- 8. Progress rings ---------------------------------------- */
  var rings = document.querySelectorAll(".ring[data-pct]");
  rings.forEach(function (r) {
    var pct = Math.max(0, Math.min(100, parseFloat(r.dataset.pct)));
    r.style.setProperty("--off", String(283 - (283 * pct) / 100));
  });
  if ("IntersectionObserver" in window && rings.length) {
    var rio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-in"); rio.unobserve(en.target); } });
    }, { threshold: 0.3 });
    rings.forEach(function (r) { rio.observe(r); });
  } else { rings.forEach(function (r) { r.classList.add("is-in"); }); }

  /* ---------- 9. Hero parallax ----------------------------------------- */
  var hero = document.querySelector("[data-parallax]");
  if (hero && window.matchMedia("(hover:hover)").matches) {
    hero.addEventListener("pointermove", function (e) {
      if (prefs.motion === "off") return;
      var r = hero.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5;
      var y = (e.clientY - r.top) / r.height - 0.5;
      hero.querySelectorAll("[data-depth]").forEach(function (el) {
        var d = parseFloat(el.dataset.depth || "10");
        el.style.transform = "translate3d(" + (-x * d) + "px," + (-y * d) + "px,0)";
      });
    });
    hero.addEventListener("pointerleave", function () {
      hero.querySelectorAll("[data-depth]").forEach(function (el) { el.style.transform = ""; });
    });
  }

  /* ---------- 10. Falcon tips ------------------------------------------ */
  var TIPS = [
    "Tip: the end mark tells you what a sentence does.",
    "Tip: read the question before the answers.",
    "Tip: every wrong answer on the site comes with a reason.",
    "Tip: five minutes a day beats an hour on Thursday."
  ];
  var falcon = document.querySelector(".falcon");
  if (falcon) {
    var tip = document.querySelector(".falcon__tip");
    falcon.addEventListener("click", function () {
      if (tip) tip.textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
      sound.blip(700);
    });
  }

  /* ---------- 11. Word of the day + daily challenge --------------------- */
  var WORDS = [
    { w: "grueling", pos: "adjective", say: "GROO-uh-ling", def: "Extremely tiring; demanding great effort over a long time.", ex: "The final set of the tournament was grueling, but she never slowed down." },
    { w: "versatile", pos: "adjective", say: "VUR-suh-tul", def: "Able to do many things well, or to be used in many ways.", ex: "A versatile player can defend, pass and score." },
    { w: "reluctant", pos: "adjective", say: "rih-LUK-tunt", def: "Not willing to do something; hesitating.", ex: "He was reluctant to speak first, so he waited for the teacher." },
    { w: "ordeal", pos: "noun", say: "or-DEEL", def: "A very hard or painful experience.", ex: "Waiting for the results felt like an ordeal." },
    { w: "malignant", pos: "adjective", say: "muh-LIG-nunt", def: "Very harmful; dangerous in a way that spreads.", ex: "The story warns that a malignant rumour can spread faster than the truth." }
  ];
  var wotd = document.querySelector("[data-wotd]");
  if (wotd) {
    var day = Math.floor(Date.now() / 86400000) % WORDS.length;
    var word = WORDS[day];
    wotd.querySelector("[data-w]").textContent = word.w;
    wotd.querySelector("[data-pos]").textContent = word.pos;
    wotd.querySelector("[data-say]").textContent = "/" + word.say + "/";
    wotd.querySelector("[data-def]").textContent = word.def;
    wotd.querySelector("[data-ex]").textContent = "“" + word.ex + "”";
    var sayBtn = wotd.querySelector("[data-speak]");
    if (sayBtn) sayBtn.addEventListener("click", function () {
      if ("speechSynthesis" in window) {
        var u = new SpeechSynthesisUtterance(word.w); u.lang = "en-US"; u.rate = 0.92;
        window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
      } else { sound.blip(600); }
    });
  }

  var chal = document.querySelector("[data-challenge]");
  if (chal) {
    var answered = false;
    var streakEl = chal.querySelector("[data-streak]");
    var streak = parseInt(store.get("streak", "3"), 10);
    function paintStreak() {
      if (!streakEl) return;
      streakEl.innerHTML = "";
      for (var i = 0; i < 7; i++) {
        var d = document.createElement("i");
        if (i < streak) d.className = "on";
        streakEl.appendChild(d);
      }
      var lab = chal.querySelector("[data-streak-label]");
      if (lab) lab.textContent = streak + "-day streak";
    }
    paintStreak();
    chal.querySelectorAll(".opt").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (answered) return;
        answered = true;
        var right = btn.dataset.correct === "1";
        chal.querySelectorAll(".opt").forEach(function (o) {
          o.disabled = true;
          if (o.dataset.correct === "1") o.classList.add("is-right");
        });
        if (!right) btn.classList.add("is-wrong");
        var fb = chal.querySelector(".feedback");
        if (fb) { fb.classList.add("is-in"); fb.innerHTML = right ? "<b>Right.</b> " + fb.dataset.right : "<b>Not quite.</b> " + fb.dataset.wrong; }
        if (right) { sound.right(); streak = Math.min(7, streak + 1); store.set("streak", String(streak)); paintStreak(); } else { sound.wrong(); }
        var next = chal.querySelector("[data-next]");
        if (next) next.hidden = false;
      });
    });
  }

  /* ---------- 12. Lesson flow ------------------------------------------ */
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
          var num = m.querySelector(".ring__n");
          if (num) num.textContent = pct + "%";
        }
      });
    });

    // Grammar-in-motion: mark tokens
    var gm = lesson.querySelector("[data-gm]");
    if (gm) {
      var LINES = {
        statement: { text: "The library opens at eight in the morning.", marks: { 1: "subject", 2: "verb", 3: "phrase" }, end: ".", note: "It tells you something and ends with a period: declarative." },
        question: { text: "When does the library open?", marks: { 0: "question word", 2: "subject", 3: "verb" }, end: "?", note: "It asks for information and ends with a question mark: interrogative." }
      };
      var lineEl = gm.querySelector("[data-gm-line]");
      var noteEl = gm.querySelector("[data-gm-note]");
      function paintLine(key) {
        var conf = LINES[key];
        var words = conf.text.replace(/[.?]$/, "").split(" ");
        lineEl.innerHTML = "";
        words.forEach(function (w, i) {
          var b = document.createElement("button");
          b.type = "button"; b.className = "tok"; b.textContent = w;
          if (conf.marks[i]) b.classList.add("is-mark", "is-" + conf.marks[i].split(" ")[0]);
          var t = document.createElement("span"); t.className = "tok__b"; t.textContent = conf.marks[i] || "";
          b.appendChild(t);
          b.addEventListener("click", function () { b.classList.toggle("is-mark"); sound.blip(560); });
          lineEl.appendChild(b);
        });
        var end = document.createElement("span");
        end.className = "tok is-end"; end.textContent = conf.end;
        var eb = document.createElement("span"); eb.className = "tok__b"; eb.textContent = "end mark";
        end.appendChild(eb);
        lineEl.appendChild(end);
        noteEl.textContent = conf.note;
      }
      paintLine("statement");
      gm.querySelectorAll("[data-gm-switch]").forEach(function (b) {
        b.addEventListener("click", function () {
          gm.querySelectorAll("[data-gm-switch]").forEach(function (o) { o.setAttribute("aria-pressed", "false"); });
          b.setAttribute("aria-pressed", "true");
          paintLine(b.dataset.gmSwitch);
        });
      });
    }

    // Question cards
    lesson.querySelectorAll("[data-q]").forEach(function (card) {
      var answered = false;
      card.querySelectorAll(".opt").forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (answered) return;
          answered = true;
          var right = btn.dataset.correct === "1";
          card.querySelectorAll(".opt").forEach(function (o) {
            o.disabled = true;
            if (o.dataset.correct === "1") o.classList.add("is-right");
          });
          if (!right) btn.classList.add("is-wrong");
          var ex = card.querySelector(".explain");
          if (ex) { ex.hidden = false; }
          var fb = card.querySelector(".feedback");
          if (fb) { fb.classList.add("is-in"); fb.textContent = right ? "Correct. Read the rule below and keep going." : "Look at the reason below, then try the next one."; }
          if (right) sound.right(); else sound.wrong();
          card.dispatchEvent(new CustomEvent("step-done", { bubbles: true }));
        });
      });
    });

    lesson.querySelectorAll("[data-complete]").forEach(function (b) {
      b.addEventListener("click", function () {
        b.dispatchEvent(new CustomEvent("step-done", { bubbles: true }));
        b.textContent = "Completed ✓"; b.disabled = true;
        sound.fanfare();
      });
    });
  }

  /* ---------- 13. Game demo -------------------------------------------- */
  var game = document.querySelector("[data-game]");
  if (game) {
    var teams = [
      { name: "Team A", color: "#E9BA62", score: 0 },
      { name: "Team B", color: "#57BA8C", score: 0 },
      { name: "Team C", color: "#7FB6E8", score: 0 },
      { name: "Team D", color: "#E8927C", score: 0 },
      { name: "Team E", color: "#C4A6E8", score: 0 }
    ];
    var active = 0;
    var teamRows = game.querySelectorAll(".team");
    var scoreEls = game.querySelectorAll(".team__score");
    function paintTeams() {
      teamRows.forEach(function (row, i) {
        row.classList.toggle("is-active", i === active);
        scoreEls[i].textContent = teams[i].score;
      });
    }
    paintTeams();
    function bump(i, delta) {
      var el = scoreEls[i];
      el.classList.add("bump", delta > 0 ? "up" : "down");
      setTimeout(function () { el.classList.remove("bump", "up", "down"); }, 560);
    }

    var modal = document.querySelector("[data-qmodal]");
    var current = null;
    game.querySelectorAll(".tile").forEach(function (tile) {
      tile.addEventListener("click", function () {
        if (tile.disabled) return;
        current = tile;
        var kind = tile.dataset.kind;
        if (kind === "gift") { openGift(tile); return; }
        if (kind === "power") { openPower(tile); return; }
        openQuestion(tile);
      });
    });

    function openQuestion(tile) {
      if (!modal) return;
      var q = QUESTIONS[tile.dataset.q | 0];
      modal.querySelector("[data-qstem]").textContent = q.stem;
      var opts = modal.querySelector("[data-qopts]");
      opts.innerHTML = "";
      q.options.forEach(function (o, i) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "opt"; b.dataset.correct = (i === q.correct) ? "1" : "0";
        b.innerHTML = '<span class="opt__key">' + "ABCD"[i] + "</span><span>" + o + "</span>";
        b.addEventListener("click", function () { answer(b, q); });
        opts.appendChild(b);
      });
      modal.querySelector("[data-qteam]").textContent = teams[active].name + " answering";
      modal.querySelector("[data-qpoints]").textContent = "+15 correct · −5 wrong";
      modal.classList.add("is-open");
      document.body.classList.add("is-locked");
      sound.blip(620);
    }

    function answer(btn, q) {
      var right = btn.dataset.correct === "1";
      modal.querySelectorAll(".opt").forEach(function (o) {
        o.disabled = true;
        if (o.dataset.correct === "1") o.classList.add("is-right");
      });
      if (!right) btn.classList.add("is-wrong");
      var delta = right ? 15 : -5;
      teams[active].score += delta;
      scoreEls[active].textContent = teams[active].score;
      bump(active, delta);
      if (right) { sound.right(); confetti(28); } else sound.wrong();
      var why = modal.querySelector("[data-qwhy]");
      why.hidden = false;
      why.innerHTML = "<b>" + (right ? "Correct." : "Not quite.") + "</b> " + q.why;
      setTimeout(function () {
        closeModal();
        if (current) { current.classList.add("is-done"); current.disabled = true; }
        active = (active + 1) % teams.length;
        paintTeams();
      }, right ? 1500 : 2200);
    }

    function openGift(tile) {
      tile.disabled = true; tile.classList.add("is-done");
      confetti(60); sound.fanfare();
      toast("Gift round: every team gets +10");
      teams.forEach(function (t) { t.score += 10; });
      paintTeams();
      teamRows.forEach(function (r, i) { bump(i, 10); });
    }

    function openPower(tile) {
      tile.disabled = true; tile.classList.add("is-done");
      sound.blip(880);
      toast("Power-up drawn: " + (tile.dataset.power || "Fifty") + " — tap a power below to play it");
    }

    function closeModal() {
      if (!modal) return;
      modal.classList.remove("is-open");
      document.body.classList.remove("is-locked");
      modal.querySelector("[data-qwhy]").hidden = true;
    }
    if (modal) {
      modal.addEventListener("click", function (e) { if (e.target === modal) closeModal(); });
      var skip = modal.querySelector("[data-skip]");
      if (skip) skip.addEventListener("click", function () { closeModal(); if (current) { current.classList.add("is-done"); current.disabled = true; } });
    }

    // timer ring
    var timerRing = game.querySelector("[data-timer-bar]");
    var timerT = game.querySelector("[data-timer-text]");
    var secs = 30, left = secs, running = false;
    function paintTimer() {
      if (!timerRing) return;
      var c = 2 * Math.PI * 26;
      timerRing.style.strokeDasharray = String(c);
      timerRing.style.strokeDashoffset = String(c * (1 - left / secs));
      if (timerT) timerT.textContent = String(left);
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
      left = left > 0 ? left - 1 : secs;
      paintTimer();
      if (left === 0) { sound.wrong(); }
    }, 1000);

    // power buttons
    game.querySelectorAll(".power").forEach(function (p) {
      p.addEventListener("click", function () { toast(p.dataset.msg || p.textContent.trim()); sound.blip(760); });
    });

    // podium
    var podiumBtn = game.querySelector("[data-podium]");
    if (podiumBtn) podiumBtn.addEventListener("click", function () {
      var sorted = teams.slice().sort(function (a, b) { return b.score - a.score; });
      var box = game.querySelector("[data-podium-box]");
      if (box) {
        box.hidden = false;
        box.innerHTML = sorted.slice(0, 3).map(function (t, i) {
          return '<div class="pod pod--' + (i + 1) + '"><div class="pod__n">' + t.score + '</div><div class="pod__t">' + t.name + "</div></div>";
        }).join("");
        box.scrollIntoView({ behavior: prefs.motion === "off" ? "auto" : "smooth", block: "center" });
      }
      confetti(120); sound.fanfare();
    });
  }

  var QUESTIONS = [
    { stem: "The library opens at eight in the morning. What kind of sentence is this?", options: ["declarative (makes a statement)", "interrogative (asks a question)", "exclamatory (shows strong feeling)", "imperative (gives a command or request)"], correct: 0, why: "It states when the library opens and ends with a period, so it is declarative." },
    { stem: "Which sentence is interrogative?", options: ["The boys left the soccer ball near the school gate.", "Our class visited the science museum last Tuesday morning.", "Where did the boys leave the soccer ball?", "The soccer ball rolled slowly across the wet grass today."], correct: 2, why: "It asks a question and ends with a question mark." },
    { stem: "___ you finished your math homework? Choose the word that completes the interrogative sentence.", options: ["Yesterday", "Because", "The students", "Have"], correct: 3, why: "“Have you finished your math homework?” asks a question." },
    { stem: "Which sentence is NOT declarative?", options: ["The students sit in rows near the wide classroom windows.", "Can the students hear the teacher from the back row?", "The teacher writes the new words on the board every day.", "A large map of the country hangs beside the classroom door."], correct: 1, why: "It asks a question, so it is interrogative, not declarative." },
    { stem: "the desert is very hot in summer. Which revision is a correctly written declarative sentence?", options: ["The desert is very hot in summer?", "The desert is very hot in summer.", "the desert is very hot in summer.", "Is the desert very hot in summer."], correct: 1, why: "It begins with a capital letter, makes a statement and ends with a period." },
    { stem: "What time does the match begin___ Choose the correct end mark.", options: ["a period (.)", "an exclamation point (!)", "a comma (,)", "a question mark (?)"], correct: 3, why: "The sentence asks a question, so it ends with a question mark." },
    { stem: "Which sentence is declarative?", options: ["Where is my notebook?", "Please close the window.", "My notebook is on the desk.", "What a heavy bag that is!"], correct: 2, why: "It makes a statement and ends with a period." },
    { stem: "Choose the sentence that needs a question mark.", options: ["We finished the project early", "Did you finish the project early", "Finish the project early", "The project was finished early"], correct: 1, why: "“Did you finish the project early” asks a question." },
    { stem: "Which end mark completes: “The bus arrives at seven___”", options: ["a question mark (?)", "a period (.)", "a colon (:)", "a comma (,)"], correct: 1, why: "It is a statement, so it takes a period." },
    { stem: "Which sentence is imperative?", options: ["The door is open.", "Is the door open?", "Open the door.", "The door opened loudly!"], correct: 2, why: "It gives a command, which makes it imperative." },
    { stem: "Which sentence is exclamatory?", options: ["What a beautiful morning it is!", "It is a beautiful morning.", "Is it a beautiful morning?", "The morning was beautiful."], correct: 0, why: "It shows strong feeling and ends with an exclamation point." },
    { stem: "Which sentence has the correct end mark?", options: ["Where are you going.", "I am going home?", "I am going home.", "Where are you going!"], correct: 2, why: "A statement takes a period; a question takes a question mark." },
    { stem: "Read: “Have you seen my keys?” What kind of sentence is this?", options: ["declarative", "imperative", "exclamatory", "interrogative"], correct: 3, why: "It asks a question." },
    { stem: "Which pair is correctly matched?", options: ["Statement → question mark", "Question → period", "Statement → period", "Command → question mark"], correct: 2, why: "A statement ends with a period." },
    { stem: "Which sentence is NOT interrogative?", options: ["Is it raining outside?", "Do you like football?", "It is raining outside.", "When does the film start?"], correct: 2, why: "It makes a statement, so it is declarative." }
  ];

  function toast(msg) {
    var el = document.querySelector(".toast");
    if (!el) { el = document.createElement("div"); el.className = "toast"; document.body.appendChild(el); }
    el.textContent = msg;
    el.classList.add("is-in");
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove("is-in"); }, 2600);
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
      p.style.transform = "rotate(" + Math.random() * 360 + "deg)";
      wrap.appendChild(p);
      setTimeout(function (node) { return function () { node.remove(); }; }(p), 3600);
    }
  }

  /* static-snapshot mode: ?snap marks everything visible so a screenshot shows the full page */
  if (/[?&]snap/.test(location.search)) {
    document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("is-in"); });
    document.querySelectorAll("[data-count]").forEach(function (el) {
      el.textContent = parseFloat(el.dataset.count).toLocaleString("en-US");
      delete el.dataset.count;
    });
    document.querySelectorAll(".ring").forEach(function (r) { r.classList.add("is-in"); });
  }

  window.OqabDS = { toast: toast, confetti: confetti, sound: sound, prefs: prefs };
})();
