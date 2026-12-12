# Student accounts: owner runbook (Phase 1)

Everything here is done from the Firebase console or a terminal. No code changes
are needed for day-to-day use.

Project: `oqab-students` · Firestore region: `me-central2` (Dammam) ·
Providers: Email/Password and Google · Authorized domains include `oqab1.github.io`.

## 1. Publish the security rules (once)

Firestore → Rules → replace everything in the editor with the contents of
`firestore.rules` from this repo (keep the `rules_version = '2';` first line) →
Publish. Until this is done the project denies every read and write, so no
student can sign in to a synced account.

Re-publish the same way any time the file changes.

## 2. Create a class

Firestore → Data → start a collection `classes` → add a document:

- Document ID: a short id you choose, for example `g7a`
- Fields: `label` = `7A` (text), `teacherUid` = your own UID (text),
  `active` = `true` (boolean)

Your UID is in Authentication → Users, next to your account.

## 3. Create a join code

A join code is never stored in readable form. Only its hash is stored, so a
student who is given the code can look up the class, and nobody can list the
codes.

1. Pick a code, for example `oqab7a`.
2. Hash it: `printf 'oqab-join:oqab7a' | sha256sum`
3. Firestore → Data → collection `classCodes` → add a document whose ID is the
   hash from step 2, with fields `classId` = `g7a` (text) and `active` = `true`
   (boolean).

To retire a code, set `active` to `false` or delete the document.

## 4. Issue a student account

The student code is the part before the `@`, and the PIN is the password.

Authentication → Users → Add user:

- Email: `<student-code>@students.oqab.invalid` (for example `7d-014@students.oqab.invalid`)
- Password: the 6-digit PIN you give the student

Then Firestore → Data → collection `users` → document with the UID the console
showed after creating the user:

- `code` = `7d-014` (text, lower case, dashes allowed, 3 to 16 characters)
- `classId` = `g7a` (text)
- `role` = `student` (text)
- `displayName` = the student's first name (text, up to 40 characters)
- `createdAt`, `lastSeenAt` = an ISO timestamp
- `consent` = a map with `version` = `2026-12-12`, `at` = an ISO timestamp,
  `by` = `student`

The `@students.oqab.invalid` address is a placeholder. It never receives mail;
Firebase only needs a unique sign-in identifier.

## 5. Reset a PIN

Authentication → Users → the student → Reset password also works, but the script
keeps the same UID so progress is untouched:

```bash
node scripts/reset-pin.mjs --key ~/oqab-service-account.json --code 7d-014 --pin 246810
```

Service account key: Project settings → Service accounts → Generate new private
key. Keep that JSON outside the repo and never commit it.

## 6. Delete a student and their data

Rules deny deletes to everyone, so this is an owner-only action in the console:

1. Firestore → `progress` → delete the document `progress/<uid>` with its
   `sections` subcollection.
2. Firestore → `users` → delete `users/<uid>`.
3. Authentication → Users → delete the user.

Tell the parent first if they asked for deletion, then do it within the week.

## 7. Monthly checks

- Firebase console → Firestore → Usage: reads, writes and storage.
- Authentication → Users: look for codes that should no longer exist.
- Delete test accounts such as `zz-test-01` after any acceptance run.

## What is stored

Per student: their code, class id, first name, consent record and timestamps,
plus one progress document per section (vocabulary, MAP, skill practice,
grammar) holding the same data the device keeps locally. No email, no phone, no
password in plain text (Firebase stores only its own hash), no tracking.
