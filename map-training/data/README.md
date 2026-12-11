# MAP Training — data files

The engine reads `bank.json`, then loads only the batch files a session needs.

## bank.json (manifest)

```json
{
  "bank_version": "0.1-placeholder",
  "placeholder": true,
  "item_format": "spec-8.1",
  "batches": [
    { "file": "data/items/batch-01.json", "items": 40,
      "cells": [ { "subject": "reading", "skill": "vocab-context", "band": "B", "count": 10 } ] }
  ],
  "passages": ["data/passages/pass-b-001.json"]
}
```

- `placeholder: true` shows the temporary-content banner in the app. The real bank sets it to `false`.
- Every batch file is listed with the subject/skill/band cells it fills, so the engine never
  guesses a file name and never loads the whole bank.
- `bank_version` is shown on the section home for support.

## Batch file

One JSON object with an `items` array. 40 items per file in the real bank.

## Item format

Exactly the build spec, section 8.1:

```json
{
  "id": "map-r-vocab-ctx-c-014",
  "subject": "reading | language",
  "skill": "vocab-context",
  "subskill": "shades-of-meaning",
  "band": "A | B | C | D",
  "type": "mcq | evidence | drag-drop | inline-choice",
  "passage_id": "pass-b-001 | null",
  "stem": "...",
  "options": ["...", "...", "...", "..."],
  "correct_index": 0,
  "explanation": {
    "answer": "...",
    "evidence_or_rule": "...",
    "distractor_note": "...",
    "strategy": "..."
  },
  "parallel_group": "vocab-ctx-c-014",
  "cultural_checked": true,
  "version": 1,
  "status": "draft | approved | published"
}
```

Rules the engine relies on:

- `correct_index` points at exactly one option.
- `parallel_group` links items that test the same skill at the same band with new wording; the
  parallel-retry button looks for another item in the same group first.
- `status` is not enforced by the page, but only `approved` or `published` items should ship.
- No Arabic inside items or explanations. Questions and explanations are English only.

## MVP bank size (confirmed)

- 240 items: Reading 120, Language 120.
- 10 items per skill per band, bands **B** and **C** only. Bands A and D exist in the engine and
  ship empty.
- 40 items per batch file.
- Passages: Band B 130–200 words, Band C 180–280 words, 3–5 questions per passage, and a passage
  is never reused across bands.

## Passages

`data/passages/<id>.json`:

```json
{ "id": "pass-b-001", "title": "...", "genre": "literary | informational",
  "band": "B", "word_count": 150, "text": "...", "tier_group": "water-cycle" }
```

## What is loaded in this build

The complete MVP bank: **240 items**, Reading 120 and Language Usage 120, 10 per skill per band,
bands B and C only.

| File | Items | Content |
| --- | --- | --- |
| `batch-01-language-band-b.json` | 40 | Language Usage, Band B, skills 7–10 (v2) |
| `batch-02-language-band-c.json` | 40 | Language Usage, Band C, skills 7–10 (v2) |
| `batch-03-language-writing.json` | 40 | Language Usage, bands B and C, skills 11–12 (v2) |
| `batch-04-reading-band-b.json` | 40 | Reading, Band B, skills 1–6, with passages (v2) |
| `batch-05-reading-band-c.json` | 40 | Reading, Band C, skills 1–6, with passages (v2) |
| `batch-06-reading-completion.json` | 40 | Reading, bands B and C, skills 3–6, all passage-based |

24 passages are stored in `data/passages/`. There are no placeholder items and the app has no
placeholder banner.

`version` in an item is data only: revised items carry `version: 2`, unrevised ones stay at `1`, and
the loader does not branch on it.

## Batch shapes the loader accepts

- A bare JSON array of items.
- An object with `items` (and optionally `passages`, whose passages are written to `data/passages/<id>.json`).

Both are read by `MAP.bank.loadBatch`; item field names stay exactly as spec 8.1.

Known authoring exception in the placeholder set: the two capitalisation/punctuation items
(`map-l-caps-b-001`, `map-l-caps-c-001`) have options that differ only by capital letters or comma
placement, so all four options are the same length. The real bank should vary sentence length so the
correct answer is never the longest option.
