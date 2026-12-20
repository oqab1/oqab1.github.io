/* Oqab Vocabulary · Set team game — runs the Oqab Practice engine itself */
(function(){
  if (window.__oqSetGame) return; window.__oqSetGame = 1;

  var GAMES_URL = '/preview/oqab-games/';
  var ITEMS = window.OQ_SET_ITEMS || {};

  var css = document.createElement('style');
  css.textContent = [
    '#oq-sg{position:fixed;inset:0;z-index:9500;display:none;background:#0d2438}',
    '#oq-sg.on{display:block}',
    '#oq-sg .sg-bar{display:flex;align-items:center;gap:10px;padding:8px 12px;background:#12395c;color:#fff;font:600 15px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
    '#oq-sg .sg-bar .sg-t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '#oq-sg .sg-bar button{border:0;border-radius:9px;padding:9px 14px;font:700 15px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#e9eef4;color:#12395c;cursor:pointer}',
    '#oq-sg iframe{display:block;width:100%;height:calc(100% - 52px);border:0;background:#fff}',
    '#oq-sg .sg-load{position:absolute;inset:52px 0 0 0;display:flex;align-items:center;justify-content:center;color:#fff;font:600 16px system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0d2438}',
    '#oq-sg.ready .sg-load{display:none}',
  ].join('\n');
  document.head.appendChild(css);

  var root = document.createElement('div');
  root.id = 'oq-sg';
  root.setAttribute('role','dialog');
  root.setAttribute('aria-modal','true');
  root.setAttribute('aria-label','Set team game');
  document.body.appendChild(root);

  function shuffle(a){ for (var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i]; a[i]=a[j]; a[j]=t; } return a; }

  function defOf(word){
    try { var w = byWord.get(word); return w ? String(w.def).replace(/[.\s]+$/, '') : ''; } catch(e){ return ''; }
  }
  function buildGame(unit, set){
    var list = (ITEMS[unit + '-' + set] || []).slice();
    shuffle(list);
    var qs = list.map(function(it){
      var opts = shuffle(it.o.slice());
      var def = defOf(it.w);
      var why = def ? ('It means \u201c' + def + '\u201d, which fits this sentence.') : '';
      var e = opts.map(function(o){
        if (o === it.a) return '';
        var dd = defOf(o);
        if (dd) return '\u201c' + dd + '\u201d is what ' + o + ' means, which is not right in this sentence.';
        if (it.q.indexOf('______') >= 0) return '\u201c' + it.q.replace('______', o) + '\u201d does not work: ' + o + ' does not mean \u201c' + def + '\u201d.';
        return o + ' is not right here: the answer needs a word meaning \u201c' + def + '\u201d.';
      });
      return { q: it.q, c: opts, a: opts.indexOf(it.a), p: 15, w: why, e: e };
    });
    return { title: 'Unit ' + unit + ' · Set ' + set, desc: 'Vocabulary in context', qs: qs };
  }

  function close(){
    root.className = '';
    var f = root.querySelector('iframe');
    if (f) f.src = 'about:blank';
    root.innerHTML = '';
  }

  function open(unit, set){
    root.innerHTML = '';
    var bar = document.createElement('div');
    bar.className = 'sg-bar';
    var t = document.createElement('div');
    t.className = 'sg-t';
    t.textContent = 'Unit ' + unit + ' · Set ' + set;
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Close';
    b.addEventListener('click', close);
    bar.appendChild(t); bar.appendChild(b);
    var load = document.createElement('div');
    load.className = 'sg-load';
    load.textContent = 'Loading the board…';
    var f = document.createElement('iframe');
    f.setAttribute('title','Set team game');
    f.setAttribute('allow','autoplay');
    f.src = GAMES_URL;
    root.appendChild(bar); root.appendChild(load); root.appendChild(f);
    root.className = 'on';
    var game = buildGame(unit, set);
    f.addEventListener('load', function(){ drive(f, game); });
  }

  function drive(frame, game){
    var w;
    try { w = frame.contentWindow; } catch(e){ return; }
    var tries = 0;
    (function step(){
      if (++tries > 120) return;
      var d;
      try { d = w.document; } catch(e){ return setTimeout(step, 100); }
      if (!d || !d.getElementById('app') || typeof w.doImport !== 'function' || typeof w.go !== 'function') return setTimeout(step, 100);
      try {
        var storeKey = 'oqg.games.v1', orig = null, had = false;
        try { orig = w.localStorage.getItem(storeKey); had = (orig !== null); } catch(e){}
        w.go('io');
        var ta = d.getElementById('iotext');
        if (!ta) return setTimeout(step, 100);
        ta.value = JSON.stringify(game);
        w.doImport();
        try { if (had) w.localStorage.setItem(storeKey, orig); else w.localStorage.removeItem(storeKey); } catch(e){}
        var btns = d.querySelectorAll('[data-act="setup"]');
        var id = btns.length ? btns[btns.length - 1].getAttribute('data-id') : null;
        if (id) w.go('setup', { gid: id });
        var nav = d.getElementById('nav');
        if (nav) nav.style.display = 'none';
        try {
          if (!d.getElementById('oq-sg-in')) {
            var st = d.createElement('style'); st.id = 'oq-sg-in';
            st.textContent = '.top{position:sticky;top:0;z-index:60;background:#0d2438;padding:.4rem 0 .45rem;margin:0 0 .5rem}';
            (d.head || d.documentElement).appendChild(st);
          }
        } catch(e){}
        root.className = 'on ready';
      } catch(e){ return setTimeout(step, 100); }
    })();
  }

  function appUnit(){
    try{
      if(window.oqGetUnit){var cu=Number(window.oqGetUnit());if(cu>=1&&cu<=15)return cu;}
      var b=document.getElementById('current-unit-badge');
      if(b){var m=/(\d+)/.exec(b.textContent||'');if(m)return parseInt(m[1],10);}
      var k=null;
      try{var rem=JSON.parse(localStorage.getItem('ov5_active_profile')||'null');if(rem&&rem.key)k=rem.key;}catch(e){}
      if(!k){try{k=sessionStorage.getItem('active-oqab');}catch(e){}}
      if(k){var rec=JSON.parse(localStorage.getItem(k)||'null');if(rec&&rec.unit)return parseInt(rec.unit,10);}
    }catch(e){}
    return 1;
  }
  function unitSetFromDom(){
    var u = 1, s = 1;
    var su = document.getElementById('oq-sg-unit') || document.querySelector('[data-oq-unit]');
    if (su && su.value) u = parseInt(su.value, 10) || 1;
    var ss = document.getElementById('oq-sg-set') || document.querySelector('[data-oq-set]');
    if (ss && ss.value) s = parseInt(ss.value, 10) || 1;
    return [u, s];
  }

  function askUnitSet(){
    // small picker using the app's own look
    root.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:18px';
    var card = document.createElement('div');
    card.style.cssText = 'background:#fff;border-radius:16px;padding:20px;max-width:420px;width:100%;box-shadow:0 18px 50px rgba(0,0,0,.35);font:15px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#183047';
    var h = document.createElement('h3');
    h.textContent = 'Team game';
    h.style.cssText = 'margin:0 0 4px;font-size:1.25rem';
    var p = document.createElement('p');
    p.textContent = 'Pick the unit and set, then set up teams on the board.';
    p.style.cssText = 'margin:0 0 14px;color:#5b6b7d';
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px;margin-bottom:16px';
    function sel(id, n, label){
      var l = document.createElement('label');
      l.style.cssText = 'flex:1;font-weight:700;font-size:.85rem';
      l.textContent = label;
      var s2 = document.createElement('select');
      s2.id = id;
      s2.style.cssText = 'width:100%;margin-top:4px;padding:10px;border:1px solid #c9d4e0;border-radius:9px;font-size:1rem;background:#fff;color:#183047';
      for (var i = 1; i <= n; i++){ var o = document.createElement('option'); o.value = i; o.textContent = i; s2.appendChild(o); }
      l.appendChild(s2);
      return l;
    }
    var unitLabel=sel('oq-sg-unit', 15, 'Unit');row.appendChild(unitLabel);
    var cur=appUnit();var unitSel=unitLabel.querySelector('select');if(unitSel&&cur>=1&&cur<=15)unitSel.value=String(cur);
    row.appendChild(sel('oq-sg-set', 2, 'Set'));
    var acts = document.createElement('div');
    acts.style.cssText = 'display:flex;gap:10px;justify-content:flex-end';
    var cancel = document.createElement('button');
    cancel.type = 'button'; cancel.textContent = 'Cancel';
    cancel.style.cssText = 'border:1px solid #c9d4e0;background:#eef2f7;color:#183047;border-radius:10px;padding:11px 18px;font-weight:700;cursor:pointer';
    cancel.addEventListener('click', close);
    var goB = document.createElement('button');
    goB.type = 'button'; goB.textContent = 'Open the board';
    goB.style.cssText = 'border:0;background:#1f6fb2;color:#fff;border-radius:10px;padding:11px 18px;font-weight:700;cursor:pointer';
    goB.addEventListener('click', function(){ var us = unitSetFromDom(); open(us[0], us[1]); });
    acts.appendChild(cancel); acts.appendChild(goB);
    card.appendChild(h); card.appendChild(p); card.appendChild(row); card.appendChild(acts);
    wrap.appendChild(card); root.appendChild(wrap);
    root.className = 'on ready';
  }

  function bindCard(){
    var b = document.getElementById('oq-tg-open');
    if (b && !b.__oqBound) { b.__oqBound = 1; b.addEventListener('click', askUnitSet); }
  }
  function addCard(){
    var grid = document.querySelector('#view-games-hub .games');
    if (!grid) return;
    if (grid.querySelector('#oq-tg-open')) { bindCard(); return; }
    var a = document.createElement('article');
    a.className = 'panel activity';
    a.innerHTML = '<span class="game-badge">TEAMS \u00b7 BOARD</span><h2>Team Game</h2>' +
      '<p>Play the words of this unit on the board in teams, with an explanation under every answer.</p>' +
      '<button type="button" id="oq-tg-open">Open the board</button>';
    grid.insertBefore(a, grid.firstChild);
    bindCard();
  }

  function watchGrid(){
    var grid = document.querySelector('#view-games-hub .games');
    if (!grid) { setTimeout(watchGrid, 300); return; }
    addCard();
    if (grid.__oqWatched) return; grid.__oqWatched = 1;
    var mo = new MutationObserver(function(){ if (!grid.querySelector('#oq-tg-open')) addCard(); });
    mo.observe(grid, { childList: true });
  }
  function boot(){ addCard(); [200,600,1200,2500,4000,8000].forEach(function(t){ setTimeout(addCard, t); });
    watchGrid();
  }
  document.addEventListener('click', function(e){ if (e.target && e.target.closest && e.target.closest('[data-action="games"],#nav-games')) setTimeout(addCard, 80); }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
