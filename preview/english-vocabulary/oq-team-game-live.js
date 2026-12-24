/* Oqab Vocabulary · Practice team game.
   Runs the real Oqab Practice engine (same look and settings as the Practice sets)
   with the unit's own 30-question set, and lets the student choose Solo or Team first. */
(function(){
  if (window.__oqTeamGame) return; window.__oqTeamGame = 1;

  var ENGINE = window.OQ_ENGINE_URL || '/oqab-games/';
  var ITEMS  = window.OQ_TEAM_ITEMS || {};
  var UNITS  = 15, SETS = 2;

  var css = document.createElement('style');
  css.textContent = [
    '#oq-tg{position:fixed;inset:0;z-index:9500;display:none;background:#0b2545}',
    '#oq-tg.on{display:block}',
    '#oq-tg iframe{display:block;width:100%;height:100%;border:0;background:#f6f2ea}',
    '#oq-tg .tg-load{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font:600 16px/1.3 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
    '#oq-tg.ready .tg-load{display:none}',
    '#oq-tg .tg-pick{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:18px;background:#0b2545}',
    '#oq-tg .tg-card{background:#fffdf7;border-radius:14px;padding:22px;max-width:430px;width:100%;box-shadow:0 18px 50px rgba(0,0,0,.35);font:15px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#2b2b2b}',
    '#oq-tg .tg-card h3{margin:0 0 6px;font-size:1.3rem;font-family:"Bree Serif",Georgia,serif}',
    '#oq-tg .tg-card p{margin:0 0 16px;color:#5b6b7d}',
    '#oq-tg .tg-row{display:flex;gap:12px;margin-bottom:16px}',
    '#oq-tg .tg-row label{flex:1;font-weight:700;font-size:.85rem;color:#12395c}',
    '#oq-tg .tg-row select{width:100%;margin-top:5px;padding:11px;border:2px solid #c9d4e0;border-radius:9px;font-size:1rem;background:#fff;color:#2b2b2b}',
    '#oq-tg .tg-acts{display:flex;gap:10px;justify-content:flex-end}',
    '#oq-tg .tg-acts button{border:0;border-radius:10px;padding:12px 18px;font:700 1rem/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;cursor:pointer;min-height:46px}',
    '#oq-tg .tg-acts .cancel{background:#eef2f7;color:#12395c;border:1px solid #c9d4e0}',
    '#oq-tg .tg-acts .go{background:#f5513e;color:#fff}'
  ].join('\n');
  document.head.appendChild(css);

  var root = document.createElement('div');
  root.id = 'oq-tg';
  root.setAttribute('role','dialog');
  root.setAttribute('aria-modal','true');
  root.setAttribute('aria-label','Practice game');
  document.body.appendChild(root);

  /* One shared live launcher for the whole site; loaded on demand so a page
     that never opens a room never pays for it. */
  function withLive(cb){
    if (window.OQLiveModes) { cb(window.OQLiveModes); return; }
    var s = document.getElementById('oq-live-modes-js');
    var called = false;
    function ready(){
      if (called) return;
      called = true;
      cb(window.OQLiveModes || null);
    }
    if (s) { s.addEventListener('load', ready); setTimeout(ready, 1500); return; }
    s = document.createElement('script');
    s.id = 'oq-live-modes-js';
    s.src = '/shared/live-modes.js?v=v1.31';
    s.addEventListener('load', ready);
    s.addEventListener('error', function(){ ready(); });
    document.head.appendChild(s);
    setTimeout(ready, 2000);
  }

  function close(){
    root.className = '';
    root.innerHTML = '';
  }

  function appUnit(){
    try{
      if (window.oqGetUnit){ var u = Number(window.oqGetUnit()); if (u >= 1 && u <= UNITS) return u; }
      var b = document.getElementById('current-unit-badge');
      if (b){ var m = /(\d+)/.exec(b.textContent || ''); if (m) return parseInt(m[1], 10); }
      var k = null;
      try { var rem = JSON.parse(localStorage.getItem('ov5_active_profile') || 'null'); if (rem && rem.key) k = rem.key; } catch(e){}
      if (!k){ try { k = sessionStorage.getItem('active-oqab'); } catch(e){} }
      if (k){ var rec = JSON.parse(localStorage.getItem(k) || 'null'); if (rec && rec.unit) return parseInt(rec.unit, 10); }
    }catch(e){}
    return 8;
  }

  function setFor(unit, set){
    var list = ITEMS[unit + '-' + set];
    if (!list || !list.length) return null;
    return { title: 'Unit ' + unit + ' · Set ' + set, desc: 'Vocabulary in context, synonyms and antonyms', qs: list.slice() };
  }

  function picker(){
    root.innerHTML = '';
    var wrap = document.createElement('div'); wrap.className = 'tg-pick';
    var card = document.createElement('div'); card.className = 'tg-card';
    var h = document.createElement('h3'); h.textContent = 'Practice';
    var p = document.createElement('p'); p.textContent = 'Pick the unit and set. Then choose Solo, Team or Live.';
    var row = document.createElement('div'); row.className = 'tg-row';
    function sel(id, n, label, val){
      var l = document.createElement('label'); l.textContent = label;
      var s = document.createElement('select'); s.id = id;
      for (var i = 1; i <= n; i++){ var o = document.createElement('option'); o.value = i; o.textContent = i; s.appendChild(o); }
      s.value = String(val);
      l.appendChild(s); return l;
    }
    var cur = appUnit();
    row.appendChild(sel('oq-tg-unit', UNITS, 'Unit', cur));
    row.appendChild(sel('oq-tg-set', SETS, 'Set', 1));
    var acts = document.createElement('div'); acts.className = 'tg-acts';
    var cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'cancel'; cancel.textContent = 'Cancel';
    cancel.addEventListener('click', close);
    var go = document.createElement('button'); go.type = 'button'; go.className = 'go'; go.textContent = 'Solo or Team';
    go.addEventListener('click', function(){
      var u = parseInt(document.getElementById('oq-tg-unit').value, 10) || 1;
      var s = parseInt(document.getElementById('oq-tg-set').value, 10) || 1;
      open(u, s);
    });
    /* Live: the same unit and set, in a room every student joins on their own
       phone. It hands the questions to the one shared live launcher, so there
       is no second copy of the rules here. */
    var live = document.createElement('button'); live.type = 'button'; live.className = 'go';
    live.id = 'oq-tg-live'; live.textContent = 'Live Quiz';
    live.style.background = '#1c7d49';
    live.addEventListener('click', function(){
      var u = parseInt(document.getElementById('oq-tg-unit').value, 10) || 1;
      var s = parseInt(document.getElementById('oq-tg-set').value, 10) || 1;
      var game = setFor(u, s);
      if (!game){ return; }
      live.disabled = true; live.textContent = 'Opening\u2026';
      withLive(function (L) {
        if (!L) {
          live.disabled = false; live.textContent = 'Live Quiz';
          var m2 = document.getElementById('oq-tg-say');
          if (!m2) { m2 = document.createElement('p'); m2.id = 'oq-tg-say'; m2.style.cssText = 'color:#a63512;font-weight:700;margin:0 0 10px'; card.insertBefore(m2, acts); }
          m2.textContent = 'The live quiz could not load. Check the connection and try again.';
          return;
        }
        var r = L.host({ id: 'oq-tg-' + u + '-' + s, title: game.title + ' \u00b7 Vocabulary', questions: game.qs });
        if (!r.ok) {
          live.disabled = false; live.textContent = 'Live Quiz';
          var msg = document.getElementById('oq-tg-say');
          if (!msg) { msg = document.createElement('p'); msg.id = 'oq-tg-say'; msg.style.cssText = 'color:#a63512;font-weight:700;margin:0 0 10px'; card.insertBefore(msg, acts); }
          msg.textContent = r.why === 'storage'
            ? 'This browser would not keep the room handoff, so the room was not opened. Allow site storage, then try again.'
            : 'This set has no questions the live room can use, so it was not opened.';
        }
      });
    });
    acts.appendChild(cancel); acts.appendChild(go); acts.appendChild(live);
    card.appendChild(h); card.appendChild(p); card.appendChild(row); card.appendChild(acts);
    wrap.appendChild(card); root.appendChild(wrap);
    root.className = 'on ready';
  }

  function open(unit, set){
    var game = setFor(unit, set);
    if (!game){ picker(); return; }
    var gid = 'oq-tg-' + unit + '-' + set;
    game.id = gid;
    var KEY = 'oqg.games.v1', orig = null, had = false;
    try { orig = localStorage.getItem(KEY); had = (orig !== null); localStorage.setItem(KEY, JSON.stringify([game])); } catch(e){}
    root.innerHTML = '';
    var load = document.createElement('div'); load.className = 'tg-load'; load.textContent = 'Loading\u2026';
    var f = document.createElement('iframe');
    f.setAttribute('title', 'Practice');
    f.setAttribute('allow', 'autoplay');
    f.src = ENGINE + (ENGINE.indexOf('?') >= 0 ? '&' : '?') + 'embed=1';
    root.appendChild(load); root.appendChild(f);
    root.className = 'on';
    f.addEventListener('load', function(){
      // the engine has read the set into memory; put the teacher's own list back
      setTimeout(function(){
        try { if (had) localStorage.setItem(KEY, orig); else localStorage.removeItem(KEY); } catch(e){}
      }, 400);
      var w; try { w = f.contentWindow; } catch(e){ return; }
      var tries = 0;
      (function step(){
        if (++tries > 150) return;
        var d; try { d = w.document; } catch(e){ return setTimeout(step, 100); }
        if (!d || !w.OQEngine || !d.getElementById('app')) return setTimeout(step, 100);
        try {
          w.OQEngine.go('choose', { gid: gid });
          var nav = d.getElementById('nav');
          if (nav) nav.style.display = 'none';
          d.addEventListener('click', function(e){
            var b = e.target && e.target.closest && e.target.closest('[data-act="home"]');
            if (b){ e.preventDefault(); close(); }
          }, true);
          root.className = 'on ready';
        } catch(e){ return setTimeout(step, 100); }
      })();
    });
  }

  function bindCard(){
    var b = document.getElementById('oq-tg-open');
    if (b && !b.__oqBound){ b.__oqBound = 1; b.addEventListener('click', picker); }
  }
  function addCard(){
    var grid = document.querySelector('#view-games-hub .games');
    if (!grid) return;
    if (grid.querySelector('#oq-tg-open')){ bindCard(); return; }
    var a = document.createElement('article');
    a.className = 'panel activity';
    a.innerHTML = '<span class="game-badge">SOLO · TEAMS</span><h2>Team Game</h2>' +
      '<p>Thirty questions on this unit’s own ten words: context clues, synonyms, antonyms and true or false. Play alone, or set up teams on the board.</p>' +
      '<button type="button" id="oq-tg-open">Open the game</button>';
    grid.insertBefore(a, grid.firstChild);
    bindCard();
  }
  function watchGrid(){
    var grid = document.querySelector('#view-games-hub .games');
    if (!grid){ setTimeout(watchGrid, 300); return; }
    addCard();
    if (grid.__oqWatched) return; grid.__oqWatched = 1;
    new MutationObserver(function(){ if (!grid.querySelector('#oq-tg-open')) addCard(); }).observe(grid, { childList: true });
  }
  function boot(){
    addCard();
    [200,600,1200,2500,4000,8000].forEach(function(t){ setTimeout(addCard, t); });
    watchGrid();
  }
  document.addEventListener('click', function(e){
    if (e.target && e.target.closest && e.target.closest('[data-action="games"],#nav-games')) setTimeout(addCard, 80);
  }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
