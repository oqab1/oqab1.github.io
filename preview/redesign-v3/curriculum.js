/* Oqab English — content architecture.
   Subject → Book series → Level → Unit → Lesson → Activities → Assessment.
   Everything is data. A new book or level is a new entry here, never a new
   page and never a change to the game or lesson engines.
   Keys are namespaced by series + level + unit, so two levels may both have
   a "Unit 1" without colliding. */
window.OQAB_CURRICULUM = {
  subjects: [
    {
      id: 'english',
      name: 'English Language Arts',
      series: [
        {
          id: 'grammar-g7',
          name: 'Grammar in Motion',
          publisher: 'Oqab English',
          levels: [
            {
              id: 'g7',
              name: 'Grade 7',
              units: [
                { id: 'u1', name: 'Unit 1', lessons: [
                  { id: 'l1', name: 'Kinds of Sentences: Declarative and Interrogative', items: 30, minutes: 5, source: 'grammar-lesson-01' },
                  { id: 'l2', name: 'Kinds of Sentences: Exclamatory and Imperative', items: 30, minutes: 5, source: 'grammar-lesson-02' },
                  { id: 'l3', name: 'Subjects and Predicates', items: 30, minutes: 6, source: 'grammar-lesson-03' },
                  { id: 'l6', name: 'Simple and Compound Sentences', items: 30, minutes: 6, source: 'grammar-lesson-06' }
                ] },
                { id: 'u2', name: 'Unit 2', lessons: [] }
              ]
            },
            {
              id: 'g8',
              name: 'Grade 8',
              units: [
                { id: 'u1', name: 'Unit 1', lessons: [
                  { id: 'l1', name: 'Sentence Structure in Longer Passages', items: 30, minutes: 6, source: 'trial' }
                ] }
              ]
            }
          ]
        },
        {
          id: 'sadlier-b',
          name: 'Sadlier Vocabulary Workshop',
          publisher: 'Sadlier',
          levels: [
            {
              id: 'level-b',
              name: 'Level B',
              units: [
                { id: 'u1', name: 'Unit 1', lessons: [ { id: 'cards', name: 'Word cards', items: 20, minutes: 8, source: 'vocabulary' } ] },
                { id: 'u6', name: 'Unit 6', lessons: [ { id: 'cards', name: 'Word cards', items: 20, minutes: 8, source: 'vocabulary' } ] },
                { id: 'u10', name: 'Unit 10', lessons: [ { id: 'cards', name: 'Word cards', items: 20, minutes: 8, source: 'vocabulary' } ] }
              ]
            },
            {
              id: 'level-c',
              name: 'Level C',
              units: [
                { id: 'u1', name: 'Unit 1', lessons: [ { id: 'cards', name: 'Word cards', items: 20, minutes: 8, source: 'vocabulary' } ] },
                { id: 'u6', name: 'Unit 6', lessons: [ { id: 'cards', name: 'Word cards', items: 20, minutes: 8, source: 'vocabulary' } ] }
              ]
            }
          ]
        }
      ]
    }
  ],

  /* one canonical key for a unit, a lesson, and a progress record */
  unitKey: function (seriesId, levelId, unitId) {
    return 'english/' + seriesId + '/' + levelId + '/' + unitId;
  },
  lessonKey: function (seriesId, levelId, unitId, lessonId) {
    return 'english/' + seriesId + '/' + levelId + '/' + unitId + '/' + lessonId;
  },

  /* every unit in the tree, flattened, with its namespaced key */
  flatUnits: function () {
    var out = [];
    this.subjects.forEach(function (subj) {
      subj.series.forEach(function (ser) {
        ser.levels.forEach(function (lvl) {
          lvl.units.forEach(function (unit) {
            out.push({
              subject: subj.name,
              series: ser.name,
              seriesId: ser.id,
              level: lvl.name,
              levelId: lvl.id,
              unit: unit.name,
              unitId: unit.id,
              lessons: unit.lessons.length,
              items: unit.lessons.reduce(function (n, l) { return n + (l.items || 0); }, 0),
              key: window.OQAB_CURRICULUM.unitKey(ser.id, lvl.id, unit.id)
            });
          });
        });
      });
    });
    return out;
  },

  /* proof that the same unit name in two levels never shares a key or a
     progress record */
  collisionCheck: function () {
    var units = this.flatUnits();
    var byName = {};
    units.forEach(function (u) { (byName[u.unit] = byName[u.unit] || []).push(u); });
    var repeats = Object.keys(byName).filter(function (n) { return byName[n].length > 1; });
    var keys = units.map(function (u) { return u.key; });
    var uniqueKeys = keys.filter(function (k, i) { return keys.indexOf(k) === i; });
    var sample = repeats.map(function (name) {
      return {
        unit: name,
        entries: byName[name].map(function (u) { return { series: u.series, level: u.level, key: u.key, items: u.items }; })
      };
    });
    return {
      units: units.length,
      distinctKeys: uniqueKeys.length,
      repeatedUnitNames: repeats.length,
      noCollision: uniqueKeys.length === keys.length,
      sample: sample
    };
  },

  /* demo progress, stored per namespaced key — never per unit name */
  demoProgress: function () {
    return {
      'english/grammar-g7/g7/u1/l1': { answered: 18, correct: 15, mastery: 83 },
      'english/grammar-g7/g8/u1/l1': { answered: 6, correct: 4, mastery: 67 },
      'english/sadlier-b/level-b/u6/cards': { known: 14, total: 20, mastery: 70 },
      'english/sadlier-b/level-c/u6/cards': { known: 3, total: 20, mastery: 15 }
    };
  }
};

/* render any [data-curriculum] block from the data above */
window.renderCurriculum = function () {
  var C = window.OQAB_CURRICULUM;
  document.querySelectorAll('[data-curriculum]').forEach(function (host) {
    var mode = host.getAttribute('data-curriculum');
    var units = C.flatUnits();
    if (mode === 'trial') {
      /* the two trial levels: same unit names, different keys */
      units = units.filter(function (u) {
        return (u.seriesId === 'grammar-g7' && (u.levelId === 'g7' || u.levelId === 'g8')) ||
               (u.seriesId === 'sadlier-b' && (u.levelId === 'level-b' || u.levelId === 'level-c'));
      });
    }
    host.innerHTML = units.map(function (u) {
      return '<div class="cur__row"><div><b>' + u.level + ' · ' + u.unit + '</b>' +
        '<div class="cur__meta">' + u.series + ' · ' + u.lessons + ' lesson' + (u.lessons === 1 ? '' : 's') +
        ' · ' + u.items + ' items</div>' +
        '<div class="cur__id">' + u.key + '</div></div>' +
        '<span class="chip chip--line">' + (u.items ? u.items + ' items' : 'empty') + '</span></div>';
    }).join('');
  });

  document.querySelectorAll('[data-collision]').forEach(function (host) {
    var r = C.collisionCheck();
    var lines = r.sample.map(function (s) {
      return '<div class="cur__row"><div><b>“' + s.unit + '” in ' + s.entries.length + ' levels</b>' +
        s.entries.map(function (e) { return '<div class="cur__id">' + e.level + ' → ' + e.key + '</div>'; }).join('') +
        '</div><span class="chip ' + (r.noCollision ? 'chip--gold' : '') + '">separate keys</span></div>';
    }).join('');
    host.innerHTML = '<p class="lead" style="margin:0 0 .6rem">' + r.units + ' units in the tree, ' +
      r.distinctKeys + ' distinct keys, ' + r.repeatedUnitNames + ' unit names used in more than one level. ' +
      (r.noCollision ? 'No two records share a key.' : 'COLLISION FOUND.') + '</p>' + lines;
  });

  document.querySelectorAll('[data-levelprogress]').forEach(function (host) {
    var p = C.demoProgress();
    var C2 = window.OQAB_CURRICULUM;
    var rows = C2.flatUnits().filter(function (u) { return u.lessons > 0; }).slice(0, 4).map(function (u) {
      var rec = p[u.key] || null;
      var pct = rec ? rec.mastery : 0;
      return '<div class="cur__row"><div><b>' + u.level + ' · ' + u.unit + '</b>' +
        '<div class="cur__meta">' + u.series + '</div><div class="cur__id">' + u.key + '</div></div>' +
        '<span class="chip ' + (pct ? 'chip--gold' : 'chip--line') + '">' + (pct ? pct + '% mastery' : 'not started') + '</span></div>';
    }).join('');
    host.innerHTML = rows;
  });
};
