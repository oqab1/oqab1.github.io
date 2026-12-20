#!/usr/bin/env node
/* Reset a student PIN without losing the account or its progress.
   Firebase Admin SDK: the UID stays the same, only the password changes.

   Setup once:
     1. Firebase console -> Project settings -> Service accounts -> Generate new private key.
     2. Save the JSON somewhere outside the repo, for example ~/oqab-service-account.json
     3. npm i firebase-admin   (in a scratch folder, not in this repo)

   Usage:
     node scripts/reset-pin.mjs --key ~/oqab-service-account.json --code 7d-014 --pin 246810
     node scripts/reset-pin.mjs --key ... --code 7d-014            (prints the UID only)
*/
import fs from 'node:fs';
import process from 'node:process';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const k = process.argv[i].replace(/^--/, '');
  args[k] = process.argv[i + 1];
}
if (!args.key || !args.code) {
  console.error('Usage: node scripts/reset-pin.mjs --key <service-account.json> --code 7d-014 [--pin 246810]');
  process.exit(2);
}
if (args.pin && !/^\d{6}$/.test(args.pin)) {
  console.error('The new PIN must be exactly 6 digits.');
  process.exit(2);
}

const serviceAccount = JSON.parse(fs.readFileSync(args.key, 'utf8'));
const { initializeApp, cert } = await import('firebase-admin/app');
const { getAuth } = await import('firebase-admin/auth');

const app = initializeApp({ credential: cert(serviceAccount) });
const auth = getAuth(app);
const email = String(args.code).trim().toLowerCase() + '@students.oqab.invalid';

try {
  const user = await auth.getUserByEmail(email);
  console.log('Found account:', user.uid, email);
  if (args.pin) {
    await auth.updateUser(user.uid, { password: args.pin });
    console.log('PIN updated. UID and progress are unchanged.');
  } else {
    console.log('No --pin given, so nothing was changed.');
  }
} catch (e) {
  console.error('Reset failed:', e.code || e.message);
  process.exit(1);
}
