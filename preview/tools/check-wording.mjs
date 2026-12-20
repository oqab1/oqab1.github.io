#!/usr/bin/env node
/* Wording check for the Oqab English question banks.
   Catches the defect that produced "the verb is is" and "Is is a verb": a word
   under discussion spliced into a sentence without quotes.

   Usage:
     node tools/check-wording.mjs                    check the site in this folder
     node tools/check-wording.mjs --base https://oqab1.github.io
     node tools/check-wording.mjs --json             machine output
   Exit code 0 when clean, 1 when something is found, 2 on a read error.
   Run it after any content change; it reads the same files the engines read. */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const ROOT = opt('root', '.');
const BASE = opt('base', null);
const JSONOUT = args.includes('--json');

async function text(p) {
  if (BASE) {
    const r = await fetch(BASE.replace(/\/$/, '') + '/' + p.replace(/^\//, ''), { cache: 'no-store' });
    if (!r.ok) throw new Error(p + ' ' + r.status);
    return r.text();
  }
  return readFile(join(ROOT, p), 'utf8');
}
const json = async (p) => JSON.parse(await text(p));

const AUX = '(?:is|are|was|were|has|have|had|do|does|did)';
const RULES = [
  ['doubled verb', new RegExp('(?:^|[.:;]\\s+|Yes:\\s+|["\u201c][^"\u201d]{1,20}["\u201d]:\\s*)(is|are|was|were|has|have|had)\\s+(is|are|was|were)\\b', 'i'),
    'two verbs in a row at the start of a clause, usually an unquoted word: "Is is a verb" should be "\'Is\' is a verb"'],
  ['verb is + verb', new RegExp('\\bverb\\s+is\\s+' + AUX + '\\b', 'i'),
    '"the verb is is": quote the answer, or write "so use \'is\'"'],
  ['answer is + verb', /\banswer\s+is\s+(is|are|was|were)\b/i, 'quote the clause or the word'],
  ['had is', /\bhad\s+(is|are)\b/i, '"had is": quote the word being discussed'],
  ['for for', /\bfor\s+for\b/i, 'one "for" is the word being named, the other is the preposition'],
  ['comma and and', /\bcomma\s+and\s+and\b/i, 'quote the conjunction: a comma and \'and\'']
];

function fieldsOf(item) {
  const out = [];
  const ex = item.explanation;
  if (ex && typeof ex === 'object') for (const [k, v] of Object.entries(ex)) if (typeof v === 'string') out.push(['explanation.' + k, v]);
  (item.option_notes || []).forEach((v, i) => { if (typeof v === 'string') out.push(['option_notes[' + i + ']', v]); });
  return out;
}

const hits = [];
function check(label, item) {
  for (const [field, value] of fieldsOf(item)) {
    for (const [name, rx, hint] of RULES) {
      const m = rx.exec(value);
      if (m) hits.push({ where: label, item: item.id || '', field, rule: name, match: m[0], text: value, hint });
    }
  }
}

async function checkGrammar() {
  const u = await json('grammar-grade-7/data/units.json');
  for (const unit of u.units || []) {
    for (const l of unit.lessons || []) {
      if (!l.ready) continue;
      const d = await json('grammar-grade-7/data/items/' + l.id + '.json').catch(() => ({ items: [] }));
      for (const it of d.items || []) check('grammar/' + l.id, it);
    }
  }
}
async function checkSkill() {
  const s = await json('skill-practice/data/skills.json');
  for (const sk of (s.skills || []).filter((x) => x.ready)) {
    const d = await json('skill-practice/data/items/' + sk.id + '.json').catch(() => ({ items: [] }));
    for (const it of d.items || []) check('skill/' + sk.id, it);
  }
}
async function checkMap() {
  const m = await json('map-training/data/bank.json');
  for (const b of m.batches || []) {
    const d = await json('map-training/' + b.file).catch(() => ({ items: [] }));
    for (const it of d.items || []) check('map/' + b.file, it);
  }
}
/* The practice sets carry their questions inside the page. */
async function checkGames() {
  const html = await text('oqab-games/index.html');
  const at = html.indexOf('const SEED=');
  if (at < 0) return;
  let i = html.indexOf('[', at), depth = 0, end = -1;
  for (let k = i; k < html.length; k++) {
    if (html[k] === '[') depth++;
    else if (html[k] === ']') { depth--; if (!depth) { end = k + 1; break; } }
  }
  const seed = JSON.parse(html.slice(i, end));
  for (const g of seed) {
    (g.qs || []).forEach((q, n) => {
      const label = 'games/' + g.id + ' Q' + (n + 1);
      for (const [field, value] of [['w', q.w], ['n', q.n], ...((q.e || []).map((v, i) => ['e[' + i + ']', v]))]) {
        if (typeof value !== 'string') continue;
        for (const [name, rx, hint] of RULES) {
          const m = rx.exec(value);
          if (m) hits.push({ where: label, item: g.id, field, rule: name, match: m[0], text: value, hint });
        }
      }
    });
  }
}

try {
  await checkGrammar();
  await checkSkill();
  await checkMap();
  await checkGames();
} catch (e) {
  process.stderr.write('could not read the content: ' + e.message + '\n');
  process.exit(2);
}

if (JSONOUT) {
  process.stdout.write(JSON.stringify({ hits: hits.length, found: hits }, null, 2) + '\n');
} else if (!hits.length) {
  process.stdout.write('clean: no unquoted-word wording found in grammar, skill, MAP or the practice sets\n');
} else {
  const byRule = {};
  for (const h of hits) byRule[h.rule] = (byRule[h.rule] || 0) + 1;
  process.stdout.write(hits.length + ' wording hits\n');
  for (const [r, n] of Object.entries(byRule)) process.stdout.write('  ' + r + ': ' + n + '\n');
  for (const h of hits) process.stdout.write('  ' + h.where + '  ' + h.field + '  [' + h.rule + ']  ' + h.text.slice(0, 140) + '\n');
}
process.exit(hits.length ? 1 : 0);
