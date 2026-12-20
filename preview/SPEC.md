# Oqab site: style and build spec

The single place for every rule Mr. Ahmed Oqab has settled for his three sites. Read this before
building anything new for him. When he adds a rule, add it here in the same pass.

Last updated: 11 Dec 2026 (vocab v1.27, hub/g3 v1.7, Practice engine v1.13)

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

**A power-up is earned, never given.**
- The board looks ordinary. Nothing marks a surprise tile before the question, so no team knows which
  tiles hold a power-up.
- The power-up is revealed in the centre of the screen only after the team answers correctly, with a
  clear line such as "Team A earned Steal!". The power-up is then theirs to use.
- Wrong answer: nothing appears. No power-up, no points from it, and it goes back into the pool for a
  later unanswered question. The team that answered wrong can never take it for that question.
- The same power-up never lands on two questions in a row, so there is always a gap and students wait
  to see whether one arrives.
This holds for every game and for any new game built later.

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
- Every page carries: "Created by Mr. Ahmed Oqab" with the WhatsApp SA link, +966 59 984 0950.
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


## Appendix: game standard (full text, folded in from oqab-games/STANDARD.md)

This is the original settings sheet, kept here so there is one file. Where it and the sections above
disagree, the sections above win (they are newer).

Recorded 2026-12-09 from Ahmed's written "Suggestions" list (photo) plus his earlier voice notes.
Any new quiz game for Ahmed starts from these settings unless he changes one.

## Game shape
- 30 questions per game (was 20).
- Multiple choice only, 4 options, no typed answers from students.
- One difficulty level: **Advanced** for every question (no easy/medium/hard mix).
- Every question is worth **15 points**.

## Scoring
- Correct answer: **+15** (the question's own value).
- Wrong answer: **flat −15** for the answering team (no doubling).
- Points never depend on how fast the team answers.

## Marking
- **Automatic**: the teacher never presses Check / Okay / Oops. Tapping an option shows it (green if correct, red if wrong, correct option also shown) and the result is applied by itself after about a second.
- The card shows a verdict line: "Correct +15" or "Wrong −15".

## Power-ups (about 1 tile in 5)
Kinds: **Steal**, **Swap**, **Freeze**. Nothing doubles any amount (no Double Points, no Bomb, no bonus).
- Steal: earned by a **correct** answer; takes the question's points (15) from a team the teacher picks; a team can go **below zero**.
- Swap: needs **no** correct answer; moves exactly **10 marks** between the answering team and the team the teacher picks.
- Freeze: earned by a correct answer; the chosen team loses its next turn.

## Physical challenges (occasional tiles, about 7% of the board)
A tile can be a body-weight challenge instead of a question (push-ups, squats, jumping jacks, planks, etc.).
- Done = **+15** and the team keeps its turn.
- Skip = no points, no penalty.

## Gift card (team games)
- It is a **roll chance**, not a share of anybody's points: after a correct answer the card rolls once at **10%**. It never fires twice in a row, at most **3 times in a game of 30**, and never on a question that already carries a power-up or a physical challenge.
- The team takes up to **15 points from one other team**, chosen on a card in the middle of the screen. If the other team has fewer than 15, the card shows the amount that would actually move.
- Only teams that still have points are offered as targets. A team on zero is not an option.
- If no other team has points, the card does not appear at all: no empty card, no fallback, no deduction, and the correct-answer points stay.
- The gift log records the question number, both teams, the amount, and both balances before and after. It is kept after the round ends, on the results screen.
- Scores never go negative. This replaces the older rule that a team could be taken below zero (ruled by Ahmed, 2026-12-20).

## Look
- Dark blue theme (#0b2545 / #123566), dark mode, large type for classroom projection.
- Power-up (gift) card is large: wide card, big icon, big title, big team buttons with points shown.
- Every page carries "Created by Mr. Ahmed Oqab" and the WhatsApp SA link (+966 59 984 0950).

## Question-writing rules (standing)
- Exactly one defensible answer; the other three are clearly wrong to a Grade 7 student.
- The correct answer is **never** the strictly longest option.
- Options roughly equal in length.
- Correct answers spread evenly over A, B, C, D (within 1 per letter across 30 questions).

## Content
Built-in sets: G7 Comparatives & Superlatives (ADVANCED 1, 2), G7 Reality TV and Society (ADVANCED 1, 2), G7 Linking Verbs (ADVANCED 1), G7 Unit 7 Vocabulary (Set 1, Set 2 - both sets cover all 20 Unit 7 words, different questions) and G4 Science - Light, Sound and Energy (ADVANCED 1), 30 questions each, all Advanced, all 15 points.

## Publishing rules
- Nothing is published or shared with students until Ahmed says **"انشر"**.
- Grades are never published.
- No credits, upgrades or paid plans; no paid APIs.
- Teacher-made games save on the device; built-in sets update through a seed version (SEEDV).

## Files
- Live: https://oqab-games.oneapp.dev/ (main) and https://ahmedokap2.github.io/oqab-games/ (backup)
- Source of the current build: index_v4.html in this folder; repo ahmedokap2/oqab-games.

## 13. Conventions settled on 11 December 2026 (second sweep)

- **One version string.** Every page carries `vX.Y · DD Mon YYYY` and nothing else. No separate
  "Edition" or "Studio edition" numbers: the footer, the print report, the teacher panel and the app
  stamp all show the same string.
- **One teacher password.** The home page panel and the vocabulary panel accept the same teacher code.
  The code is checked against a salted hash; the plain code is never written into a page. The vocabulary
  panel opened with the code shows the device view (learners saved on that device); the teacher account
  password loads the cloud class rosters.
- **Guest mode is never blocked.** A guest who returns to the app always gets the newest guest record
  automatically. The multi-tab save lockout only ever applies to a named learner, and any message about a
  stuck record must say why it is stuck.
- **Recent results fill as you go.** A started activity appears in Recent results straight away as
  "In progress", fills in with each answer, and is replaced by the finished result. A skipped or
  abandoned activity is marked unfinished.
- **The board is not predictable.** Board numbers still read 1 to 30 in order, but the questions behind
  them are shuffled, so the next question cannot be guessed. Quick Fire already shuffles.
- **A skipped challenge is not an answer.** Skipping a physical challenge marks the tile played, never
  answered: the end screen reports answered questions and skipped challenges separately.
- **Help is one tap.** Help sits in the header on phones (never behind a More menu), and the Practice
  carries a short How to play.
- **A reading set says so.** A set that tests a textbook text carries a note on its setup screen naming
  the text and summarising it, so a class can play without the book in hand.
- **The Team Game follows the unit.** The board opens on the unit the student has selected in the app.

- **American English is the standard.** New and edited text uses American spelling (behavior,
  color, program, center). A reading text reproduced from a book keeps the book’s own spelling.
  Spelling is the only change applied to existing questions.

## 14. Student PIN in the vocabulary app (11 December 2026)

- **Sign-in order.** Class and S number, then a 4-digit PIN. The app signs the student's own account in
  first, because the class roster is not readable to anonymous visitors, then checks the roster and the
  class, then asks for the PIN. The record opens only after the PIN is accepted.
- **First sign-in.** The student chooses a 4-digit PIN and types it twice. Every later sign-in asks for it.
- **Wrong PIN.** The record does not open. After five wrong tries on one device the app makes the student
  wait, and the wait doubles each further miss (30 seconds, then 60, up to 5 minutes). There is no
  permanent lockout; clearing it is a reload after the wait.
- **Where the PIN lives.** One document per student in the `pins` collection:
  `{sid, pin, version, updatedAt, by, reset}`. Readable by that student and the teacher only, written by
  that student or the teacher, and `version` goes up by one on every change.
- **Teacher side.** The cloud teacher panel has a PIN column and a Change button on each row. Type a new
  4-digit PIN, or leave the box empty to reset it so the student chooses a new one. The student is told at
  their next sign-in that the PIN was changed or reset.
- **Honest limit.** A PIN stops a classmate who only knows an S number. It is not real authentication:
  the student account's email and password are both derived from the S number in the page source.
- **The step names itself.** The heading and the line under it always name the step on screen. After a
  correct PIN the heading reads `Signed in <first name>` and the line under it is the greeting:
  "Welcome." the first time a student sets a PIN, "Welcome back." on later sign-ins. The card below
  carries only the Start and Not me buttons, never a second "Signed in as" line.



## 15. MAP Training section (12 December 2026)

Built as a folder in this repo at `/map-training/`, so it sits under the same Pages site as the hub.

- **Pages:** `/map-training/` (section home), `/what-is-map/` (bilingual parent guide, Arabic default
  with an English toggle), `/diagnostic/` (24 items), `/skills/` (12-skill map and progress),
  `/train/` (10-item session), `/mock/` (next phase, not open).
- **Naming:** "MAP Training" / "MAP-style practice" only. The full unofficial-practice disclaimer
  sits in the footer of every page and on the explainer page. No NWEA logo, no copied items.
- **Language:** questions and explanations are English only. The explainer page and the parent
  block on the section home are bilingual, Arabic first.
- **Data:** `data/bank.json` lists batch files; each batch is 40 items in the spec 8.1 format. The
  MVP bank is 240 items (10 per skill per band, bands B and C). Bands A and D exist in the engine
  and ship empty. See `map-training/data/README.md`.
- **Placeholder:** the build ships one placeholder batch of 24 items so the screens can be seen
  working. `bank.json` sets `placeholder: true` and the app shows a banner until the real batch
  lands.
- **Storage:** progress is on the device (`localStorage`, key `oqab-map-profile-v1`). No accounts,
  no leaderboard, no student data leaves the device.
- **Not touched:** the Grade 3 page, the visit counter and its script, class 7G.
- **Version:** the section starts at v0.1 · 12 Dec 2026. The hub is v1.8 · 12 Dec 2026.

## 16. Visit counter (12 December 2026)

One counter for the whole site: `oqab-hub/visits` on abacus, shown as the site total the hub shows
(hub + practice + vocabulary). The look is the soft cream pill with the eye icon and the number in
navy (variant 2, chosen by Ahmed on 12 Dec 2026).

- The hub keeps its own inline counter script and now uses the same pill look.
- Every section includes **`/shared/visits.js`**. The script adds the visit, reads the same three
  counters and mounts the pill after the section hero (or into `#siteVisits` when the page has one).
  A new section gets the counter with that one script tag; no copy-paste.
- Never create a second counter and never change the counter's settings.
