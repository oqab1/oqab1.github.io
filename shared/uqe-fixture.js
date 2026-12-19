/* Synthetic student-quiz fixture for the isolated build only.
   Replaces the Firestore data layer so the player can be exercised with no
   network and no student data. Never loaded unless ?fixture= is present. */
(function (w) {
  'use strict';
  var kind = new URLSearchParams(location.search).get('fixture');
  if (!kind) return;

  var approved = {
    id: 'fx-quiz-1', title: 'Past simple practice', subject: 'English', grade: '7', count: 2,
    approvedAt: '2026-12-19T10:00:00.000Z',
    questions: [
      { q: 'What is the past simple of go?', opts: ['goed', 'went', 'gone', 'going'], ans: 1, why: 'Went is the past simple form of go.' },
      { q: 'What is the past simple of see?', opts: ['seed', 'seen', 'saw', 'seeing'], ans: 2, why: 'Saw is the past simple form of see.' }
    ]
  };
  var pending = {
    id: 'fx-sub-1', status: 'pending', title: 'A quiz still waiting for the teacher', subject: 'English', grade: '7', count: 2,
    submittedAt: '2026-12-19T10:05:00.000Z',
    questions: [
      { q: 'Which word means very small?', opts: ['tiny', 'huge', 'wide', 'deep'], ans: 0, why: 'Tiny means very small.' },
      { q: 'Which word means to begin?', opts: ['finish', 'start', 'close', 'end'], ans: 1, why: 'Start means to begin.' }
    ]
  };

  w.OQ_FIXTURE_PENDING_JSON = JSON.stringify(pending);

  /* ?fixture=author exposes the same quiz with an author on record. */
  /* private account display name (must never reach a public view) */
  if (kind === 'author') approved.displayName = 'Fixture Student \u00b7 7D';
  /* an explicitly approved public alias (may be shown) */
  if (kind === 'alias') approved.publicAlias = 'Quiz Whiz';

  w.OQZ = {
    SUBJECTS: ['English'], GRADES: ['7'], MIN_Q: 5, MAX_Q: 30,
    ready: Promise.resolve(),
    error: function () { return ''; },
    approved: function () { return kind === 'pending' ? [] : [approved]; },
    pending: function () { return [pending]; },
    get: function (id) { return kind === 'pending' ? null : (id === approved.id ? approved : null); },
    isTeacher: function () { return kind === 'teacher'; },
    user: function () { return null; },
    refresh: function () { return Promise.resolve(); }
  };
})(window);
