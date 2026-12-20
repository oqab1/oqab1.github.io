/* One validator for every quiz, on every path.
 *
 * Ahmed's format, exactly:
 *
 *   1. Ahmed ____ to school yesterday.
 *   A. goes
 *   B. went (correct)
 *   C. going
 *   D. go
 *
 * Rules: every question numbered; four options A-D, or exactly two for a
 * True/False question (True and False, one correct); A. and A) both accepted;
 * exactly one (correct); explanation optional; extra spaces and trivial
 * formatting differences ignored.
 *
 * Two questions are the same question only when the stem AND the options are
 * the same: "Which sentence is correct?" appears many times in one quiz with
 * different sentences, and that is not a duplicate. Options are compared
 * exactly as written, so a capitalisation pair ("The desert is very hot in
 * summer." / "the desert is very hot in summer.") is two different answers. Anything else is an error, and an error stops
 * the quiz being created, saved, published, played in Solo, Teams or Live, and
 * stops it opening from a shared link or an import.
 *
 * Every error carries the question number and a sentence he can act on, and the
 * text that was typed is never touched - the caller keeps it in its box.
 *
 *   OQV.parse(text)        -> { questions, errors, ok }
 *   OQV.check(questions)   -> { errors, ok }   (questions in the internal shape)
 *   OQV.validate(text)     -> { questions, errors, ok, summary }
 */
(function (w) {
  'use strict';

  var OPTION_RE = /^\s*(?:([A-Fa-f])[.)]|([A-Fa-f])\s*[-–—]|([-•*]))\s*(.*)$/;
  var Q_RE = /^\s*(?:(\d+)\s*[.)]|Q\s*(\d+)\s*[:.)])\s*(.*)$/;
  var WHY_RE = /^\s*(?:explanation|why|reason)\s*[:.]\s*(.*)$/i;
  var MARK_RE = /\(\s*correct\s*\)/i;
  var MARK_BROKEN_RE = /\(\s*corr?e?c?t?[^)]*\)?/i;

  /* A two-option question is True/False only when the two options are exactly
     True and False, in either order, whatever their capitalisation. */
  function isTrueFalse(opts) {
    if (!opts || opts.length !== 2) return false;
    var a = norm(opts[0]).toLowerCase(), b = norm(opts[1]).toLowerCase();
    return (a === 'true' && b === 'false') || (a === 'false' && b === 'true');
  }

  function norm(s) {
    return String(s == null ? '' : s).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /* Parse the text a teacher pastes. Never throws, never edits the input. */
  function parse(text) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    var questions = [], cur = null, seenNumbers = {};

    function finish() {
      if (cur) questions.push(cur);
      cur = null;
    }

    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i];
      var line = raw.replace(/\u00a0/g, ' ');
      if (!line.trim()) continue;

      var why = WHY_RE.exec(line);
      if (why && cur) { cur.why = norm((cur.why ? cur.why + ' ' : '') + why[1]); continue; }

      var qm = Q_RE.exec(line);
      if (qm) {
        finish();
        var num = parseInt(qm[1] || qm[2], 10);
        cur = { n: num, q: norm(qm[3]), opts: [], correct: -1, why: '', marks: 0,
                line: i + 1, lines: [i + 1], badMarker: false, seenNumbers: 1 };
        if (seenNumbers[num]) cur.duplicateNumber = seenNumbers[num];
        seenNumbers[num] = (seenNumbers[num] || 0) + 1;
        continue;
      }

      var om = OPTION_RE.exec(line);
      if (om) {
        if (!cur) { continue; }                     /* an option with no question: ignored, the question error covers it */
        var body = om[4] || '';
        var marked = MARK_RE.test(body);
        if (!marked && /\(\s*corr/i.test(body)) { cur.badMarker = true; }
        var text2 = norm(body.replace(MARK_RE, ''));
        if (marked) { cur.correct = cur.opts.length; cur.marks++; }
        cur.opts.push(text2);
        cur.lines.push(i + 1);
        continue;
      }

      /* a wrapped option or question line: keep it with what it belongs to */
      if (cur && cur.opts.length) {
        var last = cur.opts.length - 1;
        var marked2 = MARK_RE.test(line);
        if (!marked2 && /\(\s*corr/i.test(line)) { cur.badMarker = true; }
        if (marked2) { cur.correct = last; cur.marks++; }
        cur.opts[last] = norm(cur.opts[last] + ' ' + line.replace(MARK_RE, ''));
        cur.lines.push(i + 1);
      } else if (cur) {
        cur.q = norm(cur.q + ' ' + line);
        cur.lines.push(i + 1);
      }
    }
    finish();
    return questions;
  }

  var LETTERS = 'ABCDEF';

  /* Check already-parsed questions (the shape the engines store: q, c[], a, w). */
  function check(questions, opts) {
    var errors = [], seen = {};
    var wantDup = !(opts && opts.duplicates === false);

    (questions || []).forEach(function (q, i) {
      var n = (q && q.n) || (i + 1);
      var opts = (q && (q.c || q.opts)) || [];
      var text = norm(q && (q.q || q.prompt));
      var correct = (q && (q.a != null ? q.a : q.correct));
      if (typeof correct === 'string' && /^[A-Fa-f]$/.test(correct)) correct = LETTERS.indexOf(correct.toUpperCase());
      if (correct == null) correct = -1;

      if (!text) { errors.push({ n: n, msg: 'Question ' + n + ': Invalid question format.' }); return; }

      if (q && q.badMarker) { errors.push({ n: n, msg: 'Question ' + n + ': Invalid (correct) marker. Write (correct) after the right answer.' }); }

      /* Two options are a True/False question, and only True/False: anything
         else with two options, or any question with three, is refused. */
      if (opts.length === 2) {
        if (!isTrueFalse(opts)) {
          errors.push({ n: n, msg: 'Question ' + n + ': Two options are only allowed for a True/False question. Write A. True and B. False, or add two more options.' });
        }
      } else if (opts.length < 2) {
        errors.push({ n: n, msg: 'Question ' + n + ': Option A, B is missing. A question needs four options, or True and False.' });
      } else if (opts.length === 3) {
        errors.push({ n: n, msg: 'Question ' + n + ': It has three options. Use four (A to D), or two for True/False.' });
      } else if (opts.length > 4) {
        errors.push({ n: n, msg: 'Question ' + n + ': It has ' + opts.length + ' options. Keep four, A to D.' });
      }

      for (var j = 0; j < opts.length; j++) {
        if (!norm(opts[j])) { errors.push({ n: n, msg: 'Question ' + n + ': Option ' + LETTERS[j] + ' is empty.' }); }
      }

      /* Options compared exactly, case included: a grammar quiz may offer the
         same sentence with and without its capital, and those are two answers. */
      var dupOpt = null, seenOpt = {};
      for (var m = 0; m < opts.length; m++) {
        var key = norm(opts[m]);
        if (!key) continue;
        if (seenOpt[key] != null) { dupOpt = LETTERS[m]; break; }
        seenOpt[key] = LETTERS[m];
      }
      if (dupOpt) errors.push({ n: n, msg: 'Question ' + n + ': Duplicate answer options.' });

      var marks = (q && typeof q.marks === 'number') ? q.marks : (correct >= 0 ? 1 : 0);
      if (marks === 0) errors.push({ n: n, msg: 'Question ' + n + ': No correct answer selected.' });
      else if (marks > 1) errors.push({ n: n, msg: 'Question ' + n + ': Two correct answers detected. Mark only one.' });
      else if (correct < 0 || correct >= opts.length) errors.push({ n: n, msg: 'Question ' + n + ': No correct answer selected.' });

      /* The whole question, not just its stem. Many of the site's quizzes ask
         "Which sentence is correct?" four times, each with different sentences;
         only an identical stem with identical options is the same question. */
      /* Question text plus its options, with the options in a settled order so
         the same four answers written in a different order still match, and
         with letter case kept so a capitalisation pair stays two questions. */
      var qkey = text + '\u0001' + opts.map(function (o) { return norm(o); }).sort().join('\u0001');
      if (wantDup && seen[qkey] != null) errors.push({ n: n, msg: 'Question ' + n + ': This question is the same as question ' + seen[qkey] + '.' });
      else if (seen[qkey] == null) seen[qkey] = n;
    });

    if (!(questions || []).length) errors.push({ n: 0, msg: 'No questions found. Paste at least one question in the numbered format.' });

    return { errors: errors, ok: errors.length === 0 };
  }

  function validate(text) {
    var questions = parse(text);
    var r = check(questions);
    var summary = r.ok
      ? 'All ' + questions.length + ' question' + (questions.length === 1 ? ' is' : 's are') + ' valid. Your quiz is ready to create!'
      : (r.errors.length === 1 ? '1 problem to fix' : r.errors.length + ' problems to fix');
    return { questions: questions, errors: r.errors, ok: r.ok, summary: summary };
  }

  /* THE ONE SWITCH for strict-at-play.
     Every path already refuses a quiz with a formatting error. The single rule
     that is relaxed at play time is duplicate-question detection, because old
     quizzes on the site legitimately repeat a question; the audit of those sets
     is what decides when it can go on. To turn it on for every play screen,
     change this line to true. Nothing else has to change anywhere: the engine
     calls OQV.checkForPlay(), which reads this flag. */
  var STRICT_PLAY_DUPLICATES = true;

  function checkForPlay(questions) {
    return check(questions, { duplicates: STRICT_PLAY_DUPLICATES });
  }

  w.OQV = { parse: parse, check: check, checkForPlay: checkForPlay, validate: validate,
            norm: norm, LETTERS: LETTERS, isTrueFalse: isTrueFalse,
            strictPlayDuplicates: function () { return STRICT_PLAY_DUPLICATES; } };
})(window);
