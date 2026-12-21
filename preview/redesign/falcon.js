/* ==========================================================================
   Saqr — the Oqab English falcon. One character, drawn once, with moods.
   Usage: <div data-falcon="welcome" data-size="180"></div>
   Moods: welcome · cheer · think · success · hint
   ========================================================================== */
(function () {
  "use strict";

  function svg(mood, size) {
    var id = "f" + Math.random().toString(36).slice(2, 8);
    var cheer = mood === "cheer";
    var success = mood === "success";
    var think = mood === "think";
    var hint = mood === "hint";

    /* eyes: happy arcs when cheering or celebrating, wide otherwise */
    var eyes = (cheer || success)
      ? '<path d="M56 66q9-11 18 0" fill="none" stroke="#12243A" stroke-width="5.4" stroke-linecap="round"/>' +
        '<path d="M92 66q9-11 18 0" fill="none" stroke="#12243A" stroke-width="5.4" stroke-linecap="round"/>'
      : '<ellipse cx="65" cy="68" rx="9.6" ry="10.6" fill="#12243A"/>' +
        '<ellipse cx="101" cy="68" rx="9.6" ry="10.6" fill="#12243A"/>' +
        '<circle cx="68.4" cy="64" r="3.4" fill="#fff" opacity=".95"/>' +
        '<circle cx="104.4" cy="64" r="3.4" fill="#fff" opacity=".95"/>' +
        '<circle cx="62.6" cy="72.6" r="1.7" fill="#fff" opacity=".55"/>' +
        '<circle cx="98.6" cy="72.6" r="1.7" fill="#fff" opacity=".55"/>';

    /* brows carry most of the expression */
    var brows = think
      ? '<path d="M54 54q10-3 19 3" fill="none" stroke="#0B1B2B" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M112 51q-10-2-18 5" fill="none" stroke="#0B1B2B" stroke-width="4" stroke-linecap="round"/>'
      : hint
      ? '<path d="M54 52q10-5 19 0" fill="none" stroke="#0B1B2B" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M110 48q-9-6-17-1" fill="none" stroke="#0B1B2B" stroke-width="4" stroke-linecap="round"/>'
      : '<path d="M55 53q9-4 18 0" fill="none" stroke="#0B1B2B" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M92 53q9-4 18 0" fill="none" stroke="#0B1B2B" stroke-width="4" stroke-linecap="round"/>';

    var beak = cheer || success
      ? '<path d="M78 84q5-4 10 0l-5 13z" fill="url(#bk' + id + ')"/>' +
        '<path d="M80 96q3 7 5 7t5-7q-5 3-10 0z" fill="#C9752B"/>'
      : '<path d="M79 85q4-3 8 0l-4 11z" fill="url(#bk' + id + ')"/>';

    var wingLeft = cheer
      ? '<path d="M30 118q-22-16-16-42 14 6 22 22z" fill="url(#wg' + id + ')"/>'
      : '<path d="M34 124q-16-10-14-30 12 6 18 18z" fill="url(#wg' + id + ')"/>';
    var wingRight = cheer
      ? '<path d="M132 118q22-16 16-42-14 6-22 22z" fill="url(#wg' + id + ')"/>'
      : '<path d="M128 124q16-10 14-30-12 6-18 18z" fill="url(#wg' + id + ')"/>';

    return '' +
      '<svg viewBox="0 0 164 176" width="' + size + '" height="' + Math.round(size * 1.07) + '" class="saqr saqr--' + mood + '" role="img" aria-label="Saqr, the Oqab English falcon">' +
      '<defs>' +
        '<radialGradient id="bd' + id + '" cx="38%" cy="26%" r="82%">' +
          '<stop offset="0" stop-color="#2C5A7A"/><stop offset="52%" stop-color="#17395A"/><stop offset="100%" stop-color="#0A1B2C"/>' +
        '</radialGradient>' +
        '<linearGradient id="hd' + id + '" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="#F0CB79"/><stop offset="45%" stop-color="#D9A441"/><stop offset="100%" stop-color="#A9701F"/>' +
        '</linearGradient>' +
        '<linearGradient id="bk' + id + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#FFD08A"/><stop offset="100%" stop-color="#D9862F"/>' +
        '</linearGradient>' +
        '<linearGradient id="wg' + id + '" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="#24506E"/><stop offset="100%" stop-color="#0C2237"/>' +
        '</linearGradient>' +
        '<radialGradient id="fc' + id + '" cx="42%" cy="34%" r="70%">' +
          '<stop offset="0" stop-color="#FFFDF7"/><stop offset="100%" stop-color="#E8DFC9"/>' +
        '</radialGradient>' +
        '<filter id="sh' + id + '" x="-30%" y="-30%" width="160%" height="160%">' +
          '<feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#0A1B2C" flood-opacity=".28"/>' +
        '</filter>' +
      '</defs>' +

      '<ellipse cx="82" cy="166" rx="40" ry="7" fill="#0A1B2C" opacity=".18"/>' +
      '<g filter="url(#sh' + id + ')">' +
        /* body */
        '<path d="M82 92c30 0 48 22 48 46 0 18-14 30-48 30s-48-12-48-30c0-24 18-46 48-46z" fill="url(#bd' + id + ')"/>' +
        /* chest */
        '<path d="M82 108c15 0 25 12 25 25 0 12-10 20-25 20s-25-8-25-20c0-13 10-25 25-25z" fill="url(#fc' + id + ')" opacity=".92"/>' +
        wingLeft + wingRight +
        /* head */
        '<path d="M82 12c26 0 44 18 44 42 0 15-6 24-14 31-6 6-9 11-9 17H61c0-6-3-11-9-17-8-7-14-16-14-31 0-24 18-42 44-42z" fill="url(#bd' + id + ')"/>' +
        /* hood */
        '<path d="M39 44c10-13 25-20 43-20s33 7 43 20c-4 4-9 6-13 7-9-9-19-13-30-13s-21 4-30 13c-4-1-9-3-13-7z" fill="url(#hd' + id + ')"/>' +
        '<path d="M41 46c9-11 24-17 41-17s32 6 41 17" fill="none" stroke="#8A5A16" stroke-width="1.6" opacity=".5"/>' +
        /* face */
        '<path d="M82 40c19 0 31 15 31 32 0 17-13 29-31 29S51 89 51 72c0-17 12-32 31-32z" fill="url(#fc' + id + ')"/>' +
        brows + eyes +
        /* cheeks */
        '<ellipse cx="54" cy="88" rx="7" ry="4.6" fill="#E8927C" opacity="' + (cheer || success ? '.5' : '.26') + '"/>' +
        '<ellipse cx="110" cy="88" rx="7" ry="4.6" fill="#E8927C" opacity="' + (cheer || success ? '.5' : '.26') + '"/>' +
        beak +
        /* rim light */
        '<path d="M82 13c24 0 42 17 43 40-6-14-20-24-43-24S45 39 39 53c1-23 19-40 43-40z" fill="#7FB6E8" opacity=".18"/>' +
      '</g>' +
      (success
        ? '<g class="saqr__sparks"><path d="M126 30l3.4 8.6 8.6 3.4-8.6 3.4-3.4 8.6-3.4-8.6-8.6-3.4 8.6-3.4z" fill="#E9BA62"/>' +
          '<path d="M32 24l2.4 6 6 2.4-6 2.4-2.4 6-2.4-6-6-2.4 6-2.4z" fill="#57BA8C"/></g>'
        : '') +
      (think
        ? '<g class="saqr__dots"><circle cx="128" cy="26" r="4" fill="#D9A441"/><circle cx="140" cy="16" r="5.4" fill="#D9A441" opacity=".75"/><circle cx="154" cy="6" r="6.8" fill="#D9A441" opacity=".5"/></g>'
        : '') +
      '</svg>';
  }

  function mount() {
    document.querySelectorAll("[data-falcon]").forEach(function (el) {
      if (el.dataset.done) return;
      var mood = el.getAttribute("data-falcon") || "welcome";
      var size = parseInt(el.getAttribute("data-size") || "160", 10);
      el.innerHTML = svg(mood, size);
      el.dataset.done = "1";
    });
  }

  window.OqabFalcon = {
    mount: mount,
    setMood: function (el, mood) {
      if (!el) return;
      var size = parseInt(el.getAttribute("data-size") || "160", 10);
      el.innerHTML = svg(mood, size);
      el.setAttribute("data-falcon", mood);
    }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
