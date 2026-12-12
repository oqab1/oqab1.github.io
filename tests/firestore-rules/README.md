# Firestore rules tests

Runs the real `firestore.rules` against the official Firestore emulator.

```bash
cd tests/firestore-rules
npm install
npm test
```

The suite seeds two classes, two students and a join code with rules disabled,
then checks 29 cases: unauthenticated denial, self-only user docs, immutable
role/code/classId, progress schema limits (known sections only, masteryPct 0-100,
summary keys fixed), teacher read limited to their own class, no teacher writes
to student progress, join codes readable by exact id only, and default deny on
every other collection.

Needs Java 21 or newer for the emulator. The repo pins firebase-tools 13.x,
which still runs on Java 11; newer CLIs require Java 21+.
