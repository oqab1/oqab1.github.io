#!/usr/bin/env node
/* Apply the PIN resets a teacher requested from /teacher/.
   The console writes pinResets/<uid> with status "pending" and the new six-digit
   PIN. This script sets that PIN on the student's Firebase Auth account (the UID
   and all progress stay the same), then marks the request applied and clears the
   PIN out of Firestore.

   Setup once: Firebase console -> Project settings -> Service accounts ->
   Generate new private key, save it outside the repo, and `npm i firebase-admin`
   in a scratch folder.

   Usage:
     node scripts/apply-pin-resets.mjs --key ~/oqab-service-account.json
     node scripts/apply-pin-resets.mjs --key ~/oqab-service-account.json --dry-run
*/
import fs from 'node:fs';
import process from 'node:process';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) {
    const k = a.slice(2);
    const v = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : true;
    args[k] = v;
  }
}
if (!args.key) {
  console.error('Usage: node scripts/apply-pin-resets.mjs --key <service-account.json> [--dry-run]');
  process.exit(2);
}

const app = initializeApp({ credential: cert(JSON.parse(fs.readFileSync(args.key, 'utf8'))) });
const auth = getAuth(app);
const db = getFirestore(app);

const snap = await db.collection('pinResets').where('status', '==', 'pending').get();
if (snap.empty) {
  console.log('No pending PIN resets.');
  process.exit(0);
}

let done = 0, failed = 0;
for (const doc of snap.docs) {
  const uid = doc.id;
  const pin = String(doc.get('pin') || '');
  if (!/^\d{6}$/.test(pin)) {
    console.log(`SKIP  ${uid}: the stored PIN is not six digits.`);
    failed++;
    continue;
  }
  if (args['dry-run']) {
    console.log(`DRY   ${uid}: would set a new PIN.`);
    continue;
  }
  try {
    await auth.updateUser(uid, { password: pin });
    await doc.ref.update({ status: 'applied', appliedAt: new Date().toISOString(), pin: '' });
    console.log(`OK    ${uid}: PIN applied.`);
    done++;
  } catch (e) {
    console.log(`FAIL  ${uid}: ${e.message}`);
    failed++;
  }
}
console.log(`\n${done} applied, ${failed} failed, ${snap.size} pending.`);
process.exit(failed ? 1 : 0);
