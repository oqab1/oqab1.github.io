/* A legacy game page keeps its own game, and gains the same three ways to play
   through the one engine. The page names its quiz; this links to the chooser,
   so nothing is duplicated and a fix to the engine reaches it too. */
(function () {
  var id = window.OQ_LEGACY_QUIZ;
  if (!id) return;
  function place() {
    if (document.getElementById('oq-legacy-modes')) return;
    var box = document.createElement('div');
    box.id = 'oq-legacy-modes';
    box.setAttribute('data-testid', 'legacy-modes');
    var base = '/preview/oqab-games/?quiz=' + encodeURIComponent(id);
    box.innerHTML =
      '<div style="max-width:960px;margin:0 auto 1rem;padding:.9rem 1rem;border:2px solid #d9d1c0;border-radius:.6rem;background:#fffdf7">' +
      '<b>Also play this set in the new engine</b>' +
      '<p style="margin:.2rem 0 .6rem;font-size:.9rem;color:#5b5347">Same questions, Solo, Team or Live, with the current rules and power-ups.</p>' +
      '<div style="display:flex;gap:.5rem;flex-wrap:wrap">' +
      '<a data-testid="legacy-solo" href="' + base + '" style="text-decoration:none;padding:.5rem .9rem;border-radius:.45rem;background:#123566;color:#fff;font-weight:700">Solo</a>' +
      '<a data-testid="legacy-team" href="' + base + '" style="text-decoration:none;padding:.5rem .9rem;border-radius:.45rem;background:#1a8fd6;color:#fff;font-weight:700">Team</a>' +
      '<a data-testid="legacy-live" href="' + base + '" style="text-decoration:none;padding:.5rem .9rem;border-radius:.45rem;background:#1c7d49;color:#fff;font-weight:700">Live</a>' +
      '</div></div>';
    var host = document.querySelector('main') || document.querySelector('.wrap') || document.body;
    if (host.parentNode) host.parentNode.insertBefore(box, host);
    else document.body.insertBefore(box, document.body.firstChild);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', place);
  else place();
  setTimeout(place, 1200);
})();
