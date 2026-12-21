/* Oqab live room - the one place that knows the room shape.
 *
 * Every read and every write the host page and the player page make goes
 * through here, so a path, a payload or a permission can never drift between
 * two copies of the same relay. The rules are written against this file; if the
 * two ever disagree, the rules win and this file changes.
 *
 * SHAPE (schema 1)
 *   public/meta                  host write, everyone reads.
 *                                {schema, createdAt, hostUid, phase, qIndex,
 *                                 questionId, revision, runId, openedAt, limit}
 *                                Written WHOLE every time, revision +1 each write.
 *   public/board                 host write, everyone reads. {rows:[{pid,name,score,correct,rank}]}
 *   public/reveal/<questionId>   host write, everyone reads. {correct, explain, at}
 *   public/players/<uid>         that player writes it. {name} - the playing
 *                                name and nothing else. This is the node that
 *                                proves participation, so a player may read it.
 *   presence/<uid>               that player writes it, the HOST reads it.
 *                                {joinedAt, seen} - never under public, because
 *                                a player who may read `public` must not learn
 *                                when a classmate joined or when they were last
 *                                seen.
 *   answers/<questionId>/<uid>   that player writes it, once per question.
 *                                {optionId, at, answeredAt} - answeredAt is a NUMBER.
 *   key                          host only. {questionId, correct, explain}
 *   root                         host only, one stream, everything.
 *
 * READS
 *   host   : one stream on the root.
 *   player : one stream on `public`, one on `answers/<qid>/<uid>`. Never the root.
 *            `public` is only readable once public/players/<uid> exists, so the
 *            player writes its own record BEFORE it subscribes.
 *
 * CONNECTIONS: 2 per player + 1 for the host. 30 players = 61, against a
 * 100-connection ceiling.
 */
(function (w) {
  'use strict';

  var SCHEMA = 1;

  var path = {
    meta: 'public/meta',
    board: 'public/board',
    reveal: function (qid) { return 'public/reveal/' + qid; },
    player: function (uid) { return 'public/players/' + uid; },
    playerSeen: function (uid) { return 'presence/' + uid + '/seen'; },
    presence: function (uid) { return 'presence/' + uid; },
    answer: function (qid, uid) { return 'answers/' + qid + '/' + uid; },
    key: 'key',
    /* One key node per question, so a board can be rebuilt after a resume and a
       late answer can still be scored against the question it belongs to. */
    keyFor: function (qid) { return 'key/' + String(qid || ''); },
    root: ''
  };

  /* The playing name, and nothing else. A stray field refuses the whole write,
     so nothing is ever added here casually. */
  function playerRecord(name) {
    return { name: String(name || '').slice(0, 20) };
  }

  /* Join time and last-seen, written beside the room under presence/, where only
     the host reads. */
  function presenceRecord(joinedAt, seen) {
    return { joinedAt: Number(joinedAt) || Date.now(), seen: Number(seen) || Date.now() };
  }

  /* One answer. optionId is capped at 8 characters and answeredAt is a plain
     number because the rules type-check both. */
  function answer(optionId, at) {
    var now = Date.now();
    return { optionId: String(optionId).slice(0, 8), at: Number(at) || now, answeredAt: now };
  }

  /* meta is written whole, every time. This is the only builder, so a partial
     write cannot be produced by accident. */
  function meta(prev, next) {
    var base = prev || {};
    var out = {
      schema: SCHEMA,
      createdAt: base.createdAt || Date.now(),
      hostUid: next.hostUid || base.hostUid || null,
      title: next.title != null ? next.title : base.title,
      quizId: next.quizId != null ? next.quizId : base.quizId,
      total: next.total != null ? next.total : base.total,
      phase: next.phase || base.phase || 'lobby',
      qIndex: (next.qIndex != null) ? next.qIndex : (base.qIndex != null ? base.qIndex : -1),
      questionId: next.questionId || base.questionId || '',
      openedAt: (next.openedAt != null) ? next.openedAt : base.openedAt,
      limit: (next.limit != null) ? next.limit : base.limit,
      runId: next.runId != null ? next.runId : base.runId,
      rulesVersion: next.rulesVersion != null ? next.rulesVersion : base.rulesVersion,
      revision: (Number(base.revision) || 0) + 1
    };
    /* anything else the page keeps in meta (counts, points, bonus) rides along */
    Object.keys(next).forEach(function (k) { if (!(k in out) && k !== 'revision') out[k] = next[k]; });
    return out;
  }

  /* The ONE place a revision is decided. Given what the room currently holds and
     the object the page wants to write, this returns the object with the schema
     stamped and revision set to exactly one more than the room's own. The page
     never decides a revision; it reads back what this returned. */
  function stamp(prev, obj) {
    /* revision 0 on creation, +1 on every write after it, which is the contract
       in words. No previous meta means this is the first write. */
    var base = (prev && typeof prev.revision === 'number' && isFinite(prev.revision)) ? prev.revision : -1;
    var out = obj || {};
    out.schema = SCHEMA;
    out.revision = base + 1;
    return out;
  }

  function reveal(correct, explain) { return { correct: correct, explain: String(explain || ''), at: Date.now() }; }
  function board(rows) { return { rows: rows || [] }; }
  function key(questionId, correct, explain) { return { questionId: questionId, correct: correct, explain: String(explain || '') }; }

  /* What a player must subscribe to, in the order it must happen: the roster
     record first (a write), then these two reads. */
  function playerPaths(questionId, uid) {
    var out = [path.meta, path.board];
    if (questionId) out.push(path.reveal(questionId), path.answer(questionId, uid));
    return out;
  }

  var API = {
    SCHEMA: SCHEMA,
    path: path,
    playerRecord: playerRecord,
    presenceRecord: presenceRecord,
    answer: answer,
    meta: meta,
    stamp: stamp,
    reveal: reveal,
    board: board,
    key: key,
    playerPaths: playerPaths
  };
  w.OQLiveRoom = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : this);
