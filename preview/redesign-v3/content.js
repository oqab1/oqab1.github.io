/* ==========================================================================
   Oqab English — content for the prototypes.
   The words, the quiz and the home question come from content-data.js, which
   is generated verbatim from the site's own v1.30 sources. Nothing here
   re-types an original item, so there is only ever one version of each.
   ========================================================================== */
(function () {
  var D = window.OQAB_DATA || { words: [], quiz: { questions: [] }, homeQuestion: null };

  window.OQAB_CONTENT = {
    version: "2.0-p2",

    /* ---- from the originals ------------------------------------------- */
    words: D.words,
    quiz: D.quiz,
    homeQuestion: D.homeQuestion,

    wordOfTheDay: function () {
      if (!this.words.length) return null;
      var day = Math.floor(Date.now() / 86400000) % this.words.length;
      return this.words[day];
    },

    /* ---- new, written for the animation, and checked word by word ------ */
    grammar: {
      pairs: [
        {
          id: "library",
          label: "Statement → question",
          from: {
            sentence: "The library opens at eight in the morning.",
            note: "A statement. The subject comes first, the verb follows it, and it ends with a period.",
            tokens: [
              { t: "The", role: "determiner" },
              { t: "library", role: "subject" },
              { t: "opens", role: "verb" },
              { t: "at", role: "preposition" },
              { t: "eight", role: "noun" },
              { t: "in", role: "preposition" },
              { t: "the", role: "determiner" },
              { t: "morning", role: "noun" },
              { t: ".", role: "end", end: "period" }
            ]
          },
          to: {
            sentence: "When does the library open?",
            note: "The question word goes to the front and the auxiliary does moves in front of the subject. The main verb drops its -s: open, not opens.",
            tokens: [
              { t: "When", role: "question" },
              { t: "does", role: "auxiliary" },
              { t: "the", role: "determiner" },
              { t: "library", role: "subject" },
              { t: "open", role: "verb" },
              { t: "?", role: "end", end: "question mark" }
            ]
          }
        },
        {
          id: "boys",
          label: "Past simple → question",
          from: {
            sentence: "The boys brought their notebooks to class.",
            note: "A statement in the past simple: the verb brought carries the past tense itself.",
            tokens: [
              { t: "The", role: "determiner" },
              { t: "boys", role: "subject" },
              { t: "brought", role: "verb" },
              { t: "their", role: "determiner" },
              { t: "notebooks", role: "object" },
              { t: "to", role: "preposition" },
              { t: "class", role: "noun" },
              { t: ".", role: "end", end: "period" }
            ]
          },
          to: {
            sentence: "Did the boys bring their notebooks to class?",
            note: "Now the auxiliary did carries the past tense, so the main verb goes back to its base form: bring, not brought.",
            tokens: [
              { t: "Did", role: "auxiliary" },
              { t: "the", role: "determiner" },
              { t: "boys", role: "subject" },
              { t: "bring", role: "verb" },
              { t: "their", role: "determiner" },
              { t: "notebooks", role: "object" },
              { t: "to", role: "preposition" },
              { t: "class", role: "noun" },
              { t: "?", role: "end", end: "question mark" }
            ]
          }
        }
      ],
      roles: {
        subject: "Subject — who or what the sentence is about",
        verb: "Verb — the action or state",
        auxiliary: "Auxiliary — carries the tense or the question",
        question: "Question word — asks when, where, who, what, why or how",
        object: "Object — receives the action",
        preposition: "Preposition — links a noun to the rest",
        determiner: "Determiner — the, a, their, this",
        noun: "Noun",
        end: "End mark — a period for a statement, a question mark for a question"
      }
    },

    /* ---- the site's own sections, for search and the resource grid ----- */
    sections: [
      { t: "Oqab Practice", s: "Question sets, or the same sets as a team quiz", u: "/preview/oqab-games/", cat: "practice" },
      { t: "Oqab Vocabulary", s: "300 words in 15 units, flashcards that come back", u: "/preview/english-vocabulary/", cat: "vocab" },
      { t: "MAP Training", s: "Reading and Language Usage, Grades 5–8", u: "/preview/map-training/", cat: "reading" },
      { t: "Grammar · Grade 7", s: "49 lessons and 8 unit reviews", u: "/preview/grammar-grade-7/", cat: "grammar" },
      { t: "Skill Practice", s: "48 micro-skills, a lesson then ten questions", u: "/preview/skill-practice/", cat: "reading" },
      { t: "Make your own quiz", s: "Paste, check, play, save for review", u: "/preview/oqab-games/make-your-own-quiz.html", cat: "practice" },
      { t: "Student quizzes", s: "Made by students, checked before they appear", u: "/preview/quizzes/", cat: "practice" },
      { t: "Diagnostic", s: "A level check for parents", u: "/preview/diagnostic/", cat: "reading" },
      { t: "About Mr. Ahmed Oqab", s: "CELTA, ten years, Riyadh", u: "/preview/about/", cat: "other" },
      { t: "Your account", s: "Progress, settings, profile", u: "/preview/account/", cat: "other" }
    ]
  };
})();
