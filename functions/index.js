/* One narrow function: verify a class student's code + class code + PIN and
   return a Firebase custom token. Nothing else lives here.

   Why a function: the PIN and the class code must be checked where the client
   cannot rewrite them. The PIN itself is still the student's Firebase password,
   so the function verifies it through the Identity Toolkit REST endpoint with
   the web API key (server side, never shipped to the browser), and mints a
   custom token for the same UID. No passwords, hashes or codes are stored by
   this function. */
'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const crypto = require('node:crypto');

if (!admin.apps.length) admin.initializeApp();

const REGION = 'europe-west1';
const STUDENT_DOMAIN = 'students.oqab.invalid';
/* The web API key is a public client identifier (it ships in shared/firebase-config.js),
   so it is used as a fallback instead of asking the owner for another manual step.
   Set WEB_API_KEY as an env var only if the project key ever rotates. */
const API_KEY = process.env.WEB_API_KEY || 'AIzaSyCxVMnN_HgZrqgeoSg42JwuRVy2qk8zXaQ';

const norm = (s) => String(s == null ? '' : s).trim().toLowerCase();
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

/* the client hashes class join codes the same way (oqab-join:<code>) */
const classCodeDocId = (joinCode) => sha256('oqab-join:' + String(joinCode || '').trim());

async function verifyPin(email, pin) {
  const url = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + encodeURIComponent(API_KEY);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: pin, returnSecureToken: true })
  });
  if (res.ok) return true;
  const body = await res.json().catch(() => ({}));
  const msg = (body && body.error && body.error.message) || '';
  if (/INVALID_PASSWORD|INVALID_LOGIN_CREDENTIALS|EMAIL_NOT_FOUND/.test(msg)) return false;
  throw new HttpsError('internal', 'pin-check-failed');
}

exports.classSignIn = onCall({ region: REGION, enforceAppCheck: false }, async (req) => {
  const code = norm(req.data && req.data.code);
  const classCode = String((req.data && req.data.classCode) || '').trim();
  const pin = String((req.data && req.data.pin) || '').trim();

  if (!code || !classCode || !/^\d{6}$/.test(pin)) throw new HttpsError('invalid-argument', 'need-code-class-pin');

  const db = admin.firestore();

  /* 1. the class the student says they are in */
  const codeSnap = await db.doc('classCodes/' + classCodeDocId(classCode)).get();
  if (!codeSnap.exists || codeSnap.get('active') === false) throw new HttpsError('permission-denied', 'bad-class');
  const classId = codeSnap.get('classId');
  const classSnap = await db.doc('classes/' + classId).get();
  if (!classSnap.exists || classSnap.get('active') === false) throw new HttpsError('permission-denied', 'bad-class');

  /* 2. the account that owns that code */
  let user;
  try {
    user = await admin.auth().getUserByEmail(code + '@' + STUDENT_DOMAIN);
  } catch (e) {
    throw new HttpsError('permission-denied', 'wrong');
  }

  /* 3. the PIN, verified server side */
  let ok = false;
  try { ok = await verifyPin(code + '@' + STUDENT_DOMAIN, pin); } catch (e) { throw e; }
  if (!ok) throw new HttpsError('permission-denied', 'wrong');

  /* 4. the account must belong to that class */
  const userSnap = await db.doc('users/' + user.uid).get();
  const userClass = userSnap.exists ? userSnap.get('classId') : null;
  if (userClass && userClass !== classId) throw new HttpsError('permission-denied', 'wrong-class');

  /* 5. one token, nothing else */
  const token = await admin.auth().createCustomToken(user.uid, { code, classId, role: 'student' });
  return {
    token,
    uid: user.uid,
    code,
    classId,
    classLabel: classSnap.get('label') || '',
    displayName: (userSnap.exists && userSnap.get('displayName')) || ''
  };
});

/* ---------- public accounts ----------
   The username-to-account lookup never leaves the server: the function does the
   password check itself and returns a custom token, so a stranger who guesses a
   handle learns nothing, not even an email address. */
function idtool(path, body) {
  const url = 'https://identitytoolkit.googleapis.com/v1/' + path + '?key=' + encodeURIComponent(API_KEY);
  return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

exports.publicSignIn = onCall({ region: REGION, enforceAppCheck: false }, async (req) => {
  const username = norm(req.data && req.data.username);
  const password = String((req.data && req.data.password) || '');
  if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(username) || !password) throw new HttpsError('invalid-argument', 'need-username-password');

  const db = admin.firestore();
  const uSnap = await db.doc('usernames/' + username).get();
  if (!uSnap.exists) throw new HttpsError('permission-denied', 'wrong');
  const uid = uSnap.get('uid');

  /* the account's auth email lives only in Firebase Auth, never in a readable document */
  let user;
  try { user = await admin.auth().getUser(uid); } catch (e) { throw new HttpsError('permission-denied', 'wrong'); }

  const res = await idtool('accounts:signInWithPassword', { email: user.email, password, returnSecureToken: true });
  if (!res.ok) throw new HttpsError('permission-denied', 'wrong');

  const token = await admin.auth().createCustomToken(uid, { role: 'student', public: true });
  return { token, uid };
});

/* Sends the reset mail to the address on the account. Returns only that it was sent. */
exports.requestPasswordReset = onCall({ region: REGION, enforceAppCheck: false }, async (req) => {
  const username = norm(req.data && req.data.username);
  if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(username)) throw new HttpsError('invalid-argument', 'need-username');

  const db = admin.firestore();
  const uSnap = await db.doc('usernames/' + username).get();
  if (!uSnap.exists) throw new HttpsError('not-found', 'no-account');
  let user;
  try { user = await admin.auth().getUser(uSnap.get('uid')); } catch (e) { throw new HttpsError('not-found', 'no-account'); }

  const res = await idtool('accounts:sendOobCode', { requestType: 'PASSWORD_RESET', email: user.email });
  if (!res.ok) throw new HttpsError('internal', 'reset-failed');
  return { sent: true };
});
