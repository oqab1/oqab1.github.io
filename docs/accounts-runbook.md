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

## 8. Teacher sign-in (one sign-in for the whole site)

The teacher role lives on the server, not in the page. `firestore.rules` treats
an account as a teacher only when it carries the `teacher` custom claim, or when
`/teachers/<uid>` exists with `active: true`. Every teacher read and write
re-checks that, so a student or a guest calling the database directly is refused
even if they open a teacher page.

### 8.1 Create the teacher account (owner, once)

Authentication → Users → Add user → the teacher email and a password he chooses.
Nobody else needs that password and it is never written into the site.

Copy the new user's UID from the same screen.

### 8.2 Allow that account as a teacher (owner, once)

Firestore → Data → start a collection `teachers` → document id = the UID from
8.1 → fields:

```
active:    true              (boolean; set false to retire a teacher)
email:     "…"               (string)
name:      "Mr. Ahmed Oqab"  (string)
createdAt: "2026-12-12T00:00:00.000Z"  (string, ISO)
```

Retiring a teacher means setting `active: false`. A teacher document can never be
deleted from the page; only the console can remove it.

### 8.3 Publish the rules

Publish `firestore.rules` again (step 1). Until it is published, no teacher read
is allowed anywhere.

### 8.4 What a teacher sees

The Teacher button in the shared header on every page opens the sign-in form.
After sign-in the header shows "Teacher tools" and a Sign out button, and
`/teacher/` opens the console: registered students with search, enable/disable,
delete and CSV export; the audit log; and site counts. The session persists
across sections and devices through Firebase Auth, and one hour with no activity
signs it out.

### 8.5 Audit log

Every console action appends a document to `audit` with `at`, `uid`, `email`,
`action`, `target` and `detail`. The rules make the collection append-only: no
one, including a teacher, can edit or delete an entry.

### 8.6 Running the rules tests

```bash
cd tests/firestore-rules
npm install
npm test
```

50 cases, all green as committed. `node_modules` is gitignored: committing it
once broke the Pages build.
