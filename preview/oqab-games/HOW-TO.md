# How to make a new quiz game (Mr. Ahmed Oqab's standard)

This file and STANDARD.md are the class standard. Any new game starts from here.

## The settings, every time
- 30 questions, all Advanced, 15 points each.
- Correct +15, wrong -5.
- Answers mark themselves; the teacher never presses Check.
- Power-ups on about 1 tile in 10: Steal (correct answer, can push a team below zero), Swap (10 marks, no correct answer needed), Freeze (skips a team's turn).
- A few tiles are physical challenges: done = +15 and keep the turn, skip = nothing.
- Dark blue board, big type, footer with the name and both WhatsApp numbers.

## Writing the questions
- 4 options, exactly one right, the other three clearly wrong for the class.
- The correct answer is never the longest option.
- Keep the four options about the same length.
- Spread the right answers over A, B, C and D.

## Two ways to build a game
1. **On the site** (https://oqab-games.oneapp.dev/): Library -> New game, or Edit an existing set. Saves on the device.
2. **With the builder**: open the builder file, paste the questions one per line as
   `question | correct | wrong | wrong | wrong`
   press Check, then Download. It enforces the rules above and gives a standalone game file that plays offline.

## Publishing rules
- Nothing goes to students until Ahmed says "انشر".
- Grades are never published.
- No paid plans, credits or APIs.
- Every page keeps "Created by Mr. Ahmed Oqab" and both WhatsApp links.

## Live copies
- Main: https://oqab-games.oneapp.dev/
- Backup: https://ahmedokap2.github.io/oqab-games/

## Dashboard lock
- The games dashboard lock code is not stored in `index.html`: it is stored as a SHA-256 hash (`LOCK_HASH`, with the fixed salt `LOCK_SALT`). To change the code, run sha256 of `LOCK_SALT + ':' + newcode` and paste the hex into `LOCK_HASH`.
