import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where } from 'firebase/firestore';

const rules = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
const env = await initializeTestEnvironment({ projectId: 'demo-oqab', firestore: { rules, host: '127.0.0.1', port: 8181 } });

// One Firestore instance per test context. Calling context.firestore() a second
// time re-initialises the SDK instance and throws "Firestore has already been
// started", which used to fail 24 of the 29 cases in this file.
const anon = env.unauthenticatedContext();
const alice = env.authenticatedContext('alice');
const bob = env.authenticatedContext('bob');
const t1 = env.authenticatedContext('teacher1', { teacher: true });
const t2 = env.authenticatedContext('teacher2', { teacher: true });
const carol = env.authenticatedContext('carol');
// no custom claim: the role must come from the /teachers allowlist
const listed = env.authenticatedContext('allowlisted');
const retired = env.authenticatedContext('retired');
const plain = env.authenticatedContext('plainstudent');
const db = {
  anon: anon.firestore(), alice: alice.firestore(), bob: bob.firestore(),
  t1: t1.firestore(), t2: t2.firestore(), carol: carol.firestore(),
  listed: listed.firestore(), retired: retired.firestore(), plain: plain.firestore()
};

const userDoc = (code, classId) => ({
  code, classId, role: 'student', displayName: 'Omar',
  createdAt: '2026-12-12T10:00:00.000Z', lastSeenAt: '2026-12-12T10:00:00.000Z',
  consent: { version: '2026-12-12', at: '2026-12-12T10:00:00.000Z', by: 'student' }
});
const progressDoc = (xp) => ({
  schemaVersion: 1, updatedAt: '2026-12-12T10:00:00.000Z', deviceId: 'dev-abc',
  data: { profile: { xp } }, summary: { masteryPct: 50, itemsDone: 12, lastActivityAt: '2026-12-12T10:00:00.000Z' }
});

await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, 'classes', 'c1'), { label: '7A', teacherUid: 'teacher1', active: true });
  await setDoc(doc(db, 'classes', 'c2'), { label: '7B', teacherUid: 'teacher2', active: true });
  await setDoc(doc(db, 'users', 'alice'), userDoc('7d-014', 'c1'));
  await setDoc(doc(db, 'users', 'bob'), userDoc('7d-015', 'c2'));
  await setDoc(doc(db, 'classCodes', 'hash1'), { classId: 'c1', active: true });
  await setDoc(doc(db, 'teachers', 'allowlisted'), { email: 't@example.invalid', name: 'Allowlisted Teacher', active: true, createdAt: '2026-12-12T10:00:00.000Z' });
  await setDoc(doc(db, 'teachers', 'retired'), { email: 'r@example.invalid', name: 'Retired Teacher', active: false, createdAt: '2026-12-12T10:00:00.000Z' });
});

const cases = [
  ['anon cannot read a user doc', () => assertFails(getDoc(doc(db.anon, 'users', 'alice')))],
  ['anon cannot write progress', () => assertFails(setDoc(doc(db.anon, 'progress', 'alice', 'sections', 'map'), progressDoc(1)))],
  ['student creates own user doc', () => assertSucceeds(setDoc(doc(db.carol, 'users', 'carol'), userDoc('7d-016', 'c1')))],
  ['student cannot create a teacher role', () => assertFails(setDoc(doc(db.alice, 'users', 'alice3'), { ...userDoc('7d-017', 'c1'), role: 'teacher' }))],
  ['student cannot add an unknown field', () => assertFails(setDoc(doc(db.alice, 'users', 'alice4'), { ...userDoc('7d-018', 'c1'), email: 'x@y.z' }))],
  ['student cannot use a non-lowercase code', () => assertFails(setDoc(doc(db.alice, 'users', 'alice5'), userDoc('7D-019', 'c1')))],
  ['student cannot create a user doc for someone else', () => assertFails(setDoc(doc(db.alice, 'users', 'mallory'), userDoc('7d-020', 'c1')))],
  ['student reads own user doc', () => assertSucceeds(getDoc(doc(db.alice, 'users', 'alice')))],
  ['student cannot read another student', () => assertFails(getDoc(doc(db.bob, 'users', 'alice')))],
  ['student updates own display name', () => assertSucceeds(updateDoc(doc(db.alice, 'users', 'alice'), { displayName: 'Omar A', lastSeenAt: '2026-12-12T11:00:00.000Z' }))],
  ['student cannot change own code', () => assertFails(updateDoc(doc(db.alice, 'users', 'alice'), { code: 'zz-999' }))],
  ['student cannot delete own user doc', () => assertFails(deleteDoc(doc(db.alice, 'users', 'alice')))],
  ['student writes own progress', () => assertSucceeds(setDoc(doc(db.alice, 'progress', 'alice', 'sections', 'map'), progressDoc(120)))],
  ['student writes the diagnostic section', () => assertSucceeds(setDoc(doc(db.alice, 'progress', 'alice', 'sections', 'diagnostic'), progressDoc(3)))],
  ['student writes an unknown section', () => assertFails(setDoc(doc(db.alice, 'progress', 'alice', 'sections', 'secret'), progressDoc(120)))],
  ['student writes masteryPct over 100', () => assertFails(setDoc(doc(db.alice, 'progress', 'alice', 'sections', 'grammar'), { ...progressDoc(1), summary: { masteryPct: 101, itemsDone: 1, lastActivityAt: null } }))],
  ['student writes progress with an extra summary field', () => assertFails(setDoc(doc(db.alice, 'progress', 'alice', 'sections', 'vocabulary'), { ...progressDoc(1), summary: { masteryPct: 10, itemsDone: 1, lastActivityAt: null, extra: 1 } }))],
  ['student cannot write another student progress', () => assertFails(setDoc(doc(db.bob, 'progress', 'alice', 'sections', 'map'), progressDoc(999)))],
  ['teacher reads a student in own class', () => assertSucceeds(getDoc(doc(db.t1, 'users', 'alice')))],
  // The accounts admin lists every registered student, so a teacher reads any user
  // doc. Student *progress* stays class-scoped, which the next case checks.
  ['teacher reads a student outside their class (accounts admin roster)', () => assertSucceeds(getDoc(doc(db.t1, 'users', 'bob')))],
  ['teacher cannot read progress of a student outside their class', () => assertFails(getDoc(doc(db.t1, 'progress', 'bob', 'sections', 'map')))],
  ['teacher cannot write student progress', () => assertFails(setDoc(doc(db.t1, 'progress', 'alice', 'sections', 'map'), progressDoc(5)))],
  ['student reads class doc', () => assertSucceeds(getDoc(doc(db.alice, 'classes', 'c1')))],
  ['student cannot create a class', () => assertFails(setDoc(doc(db.alice, 'classes', 'c9'), { label: 'x', teacherUid: 'alice', active: true }))],
  ['teacher creates own class', () => assertSucceeds(setDoc(doc(db.t1, 'classes', 'c3'), { label: '8A', teacherUid: 'teacher1', active: true }))],
  ['teacher creates a join code', () => assertSucceeds(setDoc(doc(db.t1, 'classCodes', 'hash2'), { classId: 'c1', active: true }))],
  ['student gets a join code by exact id', () => assertSucceeds(getDoc(doc(db.alice, 'classCodes', 'hash1')))],
  ['student cannot list join codes', () => assertFails(getDocs(query(collection(db.alice, 'classCodes'), where('classId', '==', 'c1'))))],
  // The published rules let anyone holding the exact hash read one join code, because
  // a student proves the code before signing up. Listing stays closed.
  ['anon gets a join code by exact id, as a student must before signing up', () => assertSucceeds(getDoc(doc(db.anon, 'classCodes', 'hash1')))],
  // ---- teacher role: allowlist, not a hidden button ----
  ['allowlisted teacher reads every student without a custom claim', () => assertSucceeds(getDoc(doc(db.listed, 'users', 'alice')))],
  ['allowlisted teacher lists students', () => assertSucceeds(getDocs(collection(db.listed, 'users')))],
  ['retired teacher (active:false) is refused', () => assertFails(getDoc(doc(db.retired, 'users', 'alice')))],
  ['signed-in student with no allowlist doc is refused on the users list', () => assertFails(getDocs(collection(db.plain, 'users')))],
  ['student cannot create a teacher doc', () => assertFails(setDoc(doc(db.alice, 'teachers', 'alice'), { email: 'a@b.c', name: 'x', active: true, createdAt: '2026-12-12T10:00:00.000Z' }))],
  ['guest cannot read the teacher allowlist', () => assertFails(getDocs(collection(db.anon, 'teachers')))],
  ['teacher adds another teacher', () => assertSucceeds(setDoc(doc(db.t1, 'teachers', 'newteacher'), { email: 'n@example.invalid', name: 'New Teacher', active: true, createdAt: '2026-12-12T10:00:00.000Z' }))],
  ['teacher cannot delete a teacher doc', () => assertFails(deleteDoc(doc(db.t1, 'teachers', 'allowlisted')))],
  ['teacher retires a teacher by setting active:false', () => assertSucceeds(updateDoc(doc(db.t1, 'teachers', 'newteacher'), { active: false }))],
  ['teacher disables a student account', () => assertSucceeds(updateDoc(doc(db.listed, 'users', 'alice'), { disabled: true, disabledAt: '2026-12-12T12:00:00.000Z', disabledBy: 'allowlisted' }))],
  ['teacher cannot change a student code while disabling', () => assertFails(updateDoc(doc(db.listed, 'users', 'alice'), { disabled: true, code: 'zz-999' }))],
  ['student cannot disable another student', () => assertFails(updateDoc(doc(db.bob, 'users', 'alice'), { disabled: true }))],
  ['student cannot list students', () => assertFails(getDocs(collection(db.alice, 'users')))],
  // ---- audit log ----
  ['teacher appends an audit entry', () => assertSucceeds(setDoc(doc(db.listed, 'audit', 'e1'), { at: '2026-12-12T12:00:00.000Z', uid: 'allowlisted', email: 't@example.invalid', action: 'disable', target: 'users/alice', detail: 'disabled from the accounts admin' }))],
  ['teacher cannot forge an audit entry for someone else', () => assertFails(setDoc(doc(db.listed, 'audit', 'e2'), { at: '2026-12-12T12:00:00.000Z', uid: 'teacher1', email: 't@example.invalid', action: 'disable', target: 'users/alice', detail: 'forged' }))],
  ['student cannot write an audit entry', () => assertFails(setDoc(doc(db.alice, 'audit', 'e3'), { at: '2026-12-12T12:00:00.000Z', uid: 'alice', email: 'a@b.c', action: 'x', target: 'y', detail: 'z' }))],
  ['teacher reads the audit log', () => assertSucceeds(getDocs(collection(db.listed, 'audit')))],
  ['student cannot read the audit log', () => assertFails(getDocs(collection(db.alice, 'audit')))],
  ['nobody can edit an audit entry', () => assertFails(updateDoc(doc(db.listed, 'audit', 'e1'), { detail: 'rewritten' }))],
  ['nobody can delete an audit entry', () => assertFails(deleteDoc(doc(db.listed, 'audit', 'e1')))],
  // ---- PIN reset requests ----
  ['teacher files a PIN reset request', () => assertSucceeds(setDoc(doc(db.listed, 'pinResets', 'alice'), { status: 'pending', pin: '482913', requestedAt: '2026-12-12T12:00:00.000Z', requestedBy: 'allowlisted', appliedAt: '' }))],
  ['a PIN reset must be six digits', () => assertFails(setDoc(doc(db.listed, 'pinResets', 'bob'), { status: 'pending', pin: '12345', requestedAt: '2026-12-12T12:00:00.000Z', requestedBy: 'allowlisted', appliedAt: '' }))],
  ['a teacher cannot file a reset as another teacher', () => assertFails(setDoc(doc(db.t1, 'pinResets', 'alice'), { status: 'pending', pin: '482913', requestedAt: '2026-12-12T12:00:00.000Z', requestedBy: 'allowlisted', appliedAt: '' }))],
  ['student cannot read a PIN reset', () => assertFails(getDoc(doc(db.alice, 'pinResets', 'alice')))],
  ['student cannot file a PIN reset', () => assertFails(setDoc(doc(db.alice, 'pinResets', 'alice'), { status: 'pending', pin: '482913', requestedAt: '2026-12-12T12:00:00.000Z', requestedBy: 'alice', appliedAt: '' }))],
  ['teacher reads PIN resets', () => assertSucceeds(getDocs(collection(db.listed, 'pinResets')))],
  // ---- classes the teacher owns ----
  ['teacher writes the join code copy for own class', () => assertSucceeds(setDoc(doc(db.t1, 'classInfo', 'c1'), { joinCode: '7d-oqab' }))],
  ['teacher cannot write the join code copy for a class they do not own', () => assertFails(setDoc(doc(db.t1, 'classInfo', 'c2'), { joinCode: '7e-oqab' }))],
  ['a join code copy must be lowercase letters, digits or dashes', () => assertFails(setDoc(doc(db.t1, 'classInfo', 'c1'), { joinCode: 'BAD CODE!' }))],
  ['student cannot read the join code copy', () => assertFails(getDoc(doc(db.alice, 'classInfo', 'c1')))],
  ['teacher deletes own class', () => assertSucceeds(deleteDoc(doc(db.t1, 'classes', 'c1')))],
  ['teacher cannot delete a class they do not own', () => assertFails(deleteDoc(doc(db.t1, 'classes', 'c2')))],
  ['any read of another collection is denied', () => assertFails(getDoc(doc(db.alice, 'secrets', 'x')))],
  ['any write to another collection is denied', () => assertFails(setDoc(doc(db.alice, 'notes', 'x'), { a: 1 }))],
];

let pass = 0, fail = 0;
for (const [name, fn] of cases) {
  try { await fn(); pass++; console.log('PASS  ' + name); }
  catch (e) { fail++; console.log('FAIL  ' + name + '  -> ' + (e && e.message ? e.message.split('\n')[0] : e)); }
}
console.log(`\n${pass} passed, ${fail} failed, ${cases.length} total`);
await env.cleanup();
process.exit(fail ? 1 : 0);
