/* Link helpers for the unified build - isolated branch.

   Ownership after the merge: the Live room module owns room state, the run id,
   question identity, the answer shape and every room transition. This file owns
   only the two links and what can be said about them without a room:

     content link   /oqab-games/?quiz=<id>              opens the chooser
     room invite    /oqab-games/live-play.html?code=    opens the named room,
                    carrying &quiz=<id> so a mismatch can be shown

   A QR encodes the invite, never the content link. Nothing here reads or writes
   room state, and no room field is declared twice: the Live module is the only
   owner of those.
*/
(function (w) {
  'use strict';

  /* The folder this build is served from, so the links work at the root and in a
     subfolder such as /preview/. Derived from this script's own address. */
  var ROOT = (function () {
    try {
      var s = document.currentScript;
      if (!s || !s.src) {
        var all = document.getElementsByTagName('script');
        for (var i = all.length - 1; i >= 0; i--) {
          if (/\/shared\/live-contract\.js(\?|$)/.test(all[i].src)) { s = all[i]; break; }
        }
      }
      if (s && s.src) return s.src.replace(/\/shared\/[^/]+$/, '');
    } catch (e) {}
    return location.origin;
  })();

  function cleanCode(code) {
    return String(code == null ? '' : code).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  }

  function inviteURL(code, quizId, base) {
    var c = cleanCode(code);
    if (!c) return '';
    base = base || (ROOT + '/oqab-games/live-play.html');
    var url = base + '?code=' + encodeURIComponent(c);
    if (quizId) url += '&quiz=' + encodeURIComponent(String(quizId));
    return url;
  }

  function contentURL(quizId, base) {
    base = base || (ROOT + '/oqab-games/');
    return base + '?quiz=' + encodeURIComponent(String(quizId == null ? '' : quizId));
  }

  function codeFrom(search) {
    var p;
    try { p = new URLSearchParams(search || location.search); } catch (e) { return ''; }
    return cleanCode(p.get('code') || p.get('room') || '');
  }

  /* An invite opens the named room directly and skips the chooser. */
  function isInvite(search) { return !!codeFrom(search); }

  function parseInvite(search) {
    var p;
    try { p = new URLSearchParams(search || location.search); } catch (e) { return { code: '', quizId: '' }; }
    return { code: cleanCode(p.get('code') || p.get('room') || ''), quizId: String(p.get('quiz') || '') };
  }

  /* An invite with no quiz id, or a room that does not say, cannot mismatch. */
  function checkInvite(invite, room) {
    var a = invite || {}, b = room || {};
    if (!a.quizId || !b.quizId) return { ok: true, reason: 'unknown' };
    if (String(a.quizId) === String(b.quizId)) return { ok: true, reason: 'same' };
    return { ok: false, reason: 'different quiz' };
  }

  w.OQ_LIVE_CONTRACT = {
    cleanCode: cleanCode,
    inviteURL: inviteURL,
    contentURL: contentURL,
    codeFrom: codeFrom,
    isInvite: isInvite,
    parseInvite: parseInvite,
    checkInvite: checkInvite
  };
})(window);
