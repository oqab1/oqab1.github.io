# Oqab site: style and build spec

The single place for every rule Mr. Ahmed Oqab has settled for his three sites. Read this before
building anything new for him. When he adds a rule, add it here in the same pass.

Last updated: 11 Dec 2026 (vocab v1.15, hub/games/g3 v1.6)

## 1. The sites

| Site | Repo | Main file |
| --- | --- | --- |
| Hub | oqab1/oqab1.github.io | index.html |
| Oqab Practice (games engine) | oqab1/oqab-games | index.html |
| Grade 3 lesson page | oqab1/oqab-games | g3-earth-and-its-neighbors.html |
| Oqab Vocabulary | oqab1/english-vocabulary | index.html (+ oq-set-items.js, oq-set-game.js) |

All served from GitHub Pages on the main branch.

## 2. Never

- Never touch class 7G: no word list, no quiz content, no roster.
- Never attach a grade level to his name on any page.
- Never show a real S number or a real student name in public content. Examples use S123456.
- Never let a score or a balance go negative without a stated reason (see Swap, section 6).
- Never republish a page without bumping its version stamp (section 10).

## 3. Question writing

- 30 questions per game set, one difficulty: Advanced.
- Multiple choice only, 4 options, exactly one defensible answer.
- The correct answer is never the longest option. Keep all options about the same length.
- Spread correct answers across A, B, C, D. Never let them cluster on B and C.
- Same part of speech for the answer and all three distractors (a noun question gets three nouns).
- Plain-language stems. Short sentences a student reads once. No trick wording, no stacked clauses.
- Science and reading questions ask about a situation, a comparison or a reason, not a definition.
- Vocabulary questions use the word in a new sentence, never the sentence from the study list.
- Word order and question order are shuffled away from the word list order.

## 4. Explanation box

Every question carries an explanation. Two shapes, and the wording is fixed:

- Right answer: `Correct: X` then `Why: ...`
- Wrong answer: `You picked: Y` then `Why it is wrong: ...` then `Correct answer: X` then `Why: ...`

The explanation states the meaning or the rule in plain words. It never just repeats the option.

## 5. Engine look and settings

- Dark blue theme (#0b2545 / #123566), large type, readable on a classroom projector.
- Settings that ship with every game: board mode and quick fire mode, team count, team names,
  timer, sound, dark mode, text size, full screen.
- Scoring is automatic. The teacher never marks anything.
- Correct answer: +15 (the question's own value). Wrong answer: flat -15. Never double either.
- Manual adjustment buttons beside each team: +/-5.
- Verdict line on the card: `Correct +15` or `Wrong -15`. The team counter updates at the moment
  of the answer, not on Next.
- Power-ups appear on about 1 tile in 5, only for a correct answer: Steal, Swap, Freeze.
- Physical challenge tiles on about 7% of the board: done = +15 and keep the turn, skip = nothing.
- After an answer the page does not jump: the question stays on screen and the feedback appears
  below it (scroll only as far as needed, never centre the button).
- The revealed correct answer keeps full contrast: dark text on light green, same weight as the
  review screen. Disabled buttons do not fade the answer colours.

## 6. Power-up arithmetic

- Steal takes the question's points (15) from the team he picks. That team may go below zero.
- Swap moves 10 marks between the answering team and the team he picks. It takes only what that
  team actually has, so a team on 0 is never pushed below zero, and the amount shown on the
  button is the amount that moves.
- Freeze costs nothing. The chosen team loses its next turn.
- Every button shows the arithmetic it will apply (for example `0 -> 0`, `25 -> 15`).

## 7. Contrast and layout

- Body text meets 4.5:1 on its background in both light and dark themes.
- Answers: correct = light green with dark text; wrong = light red with dark text; unselected stay
  readable, never lighter than the correct answer.
- Headers never clip. At 360px wide the top bar stays one row: back link, title (ellipsized), sound.
- The "More" menu opens at every width, not only below 560px.
- Buttons keep a 40px minimum touch height on phones.

## 8. Navigation and back links

- Every page links back to where it came from: lesson pages to Practice, app pages to the hub.
- The vocabulary app header carries Home, the unit picker and Help, reachable at every width.
- No dead ends: every screen has a visible way back.

## 9. Meta and indexing

- Each page has its own `<title>` and its own `<meta name="description">`, written in the page's
  own words. No two pages share either.
- Description: one sentence, what the page holds, no grade level for him.
- sitemap.xml lists every public page and is updated when a page is added or removed.
- robots.txt stays permissive for the public pages.

## 10. Version stamps and credits

- Every page shows a version stamp in its footer: `vX.Y · DD Mon YYYY`.
- Bump the minor version on every republish. Tell him the new string.
- Every page carries: "Created by Mr. Ahmed Oqab" with WhatsApp SA +966 59 984 0950 and
  EG +20 11 5434 8709.
- Cache-bust when testing: append `?cb=<random>` and check the byte size of the file actually
  served, not just that it returns 200.

## 11. Publish checklist

Run this after every publish, before reporting done:

1. Version stamps bumped on every changed page; the new strings recorded.
2. Each live page fetched fresh and its size compared with the local file.
3. Phone width 390px and desktop width 1280px, in the browser, on the live URL.
4. Student flow and teacher flow both walked through.
5. Both themes checked for contrast.
6. Every changed button clicked once and its result seen on screen.
7. Screenshots of the changed screens kept with the report.

## 12. Vocabulary app notes

- Teacher panel opens from the gear in the header, or from "I am the Teacher" on the entry screen.
- Students write progress under their own account, confined to their own document.
- "Another tab saved newer progress" strip is by design, not a bug.
- The team game runs the Practice engine in a frame with the unit's set loaded, so engine fixes
  land in both apps at once.
