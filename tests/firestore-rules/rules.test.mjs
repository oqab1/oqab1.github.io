import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where } from 'firebase/firestore';

const rules = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
const env = await initializeTestEnvironment({ projectId: 'demo-oqab', firestore: { rules, host: '127.0.0.1', port: 8181 } });

const anon = env.unauthenticatedContext();
const alice = env.authenticatedContext('alice');
const bob = env.authenticatedContext('bob');
const t1 = env.authenticatedContext('teacher1', { teacher: true });
const t2 = env.authenticatedContext('teacher2', { teacher: true });
const carol = env.authenticatedContext('carol');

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
});

const cases = [
  ['anon cannot read a user doc', () => assertFails(getDoc(doc(anon.firestore(), 'users', 'alice')))],
  ['anon cannot write progress', () => assertFails(setDoc(doc(anon.firestore(), 'progress', 'alice', 'sections', 'map'), progressDoc(1)))],
  ['student creates own user doc', () => assertSucceeds(setDoc(doc(carol.firestore(), 'users', 'carol'), userDoc('7d-016', 'c1')))],
  ['student cannot create a teacher role', () => assertFails(setDoc(doc(alice.firestore(), 'users', 'alice3'), { ...userDoc('7d-017', 'c1'), role: 'teacher' }))],
  ['student cannot add an unknown field', () => assertFails(setDoc(doc(alice.firestore(), 'users', 'alice4'), { ...userDoc('7d-018', 'c1'), email: 'x@y.z' }))],
  ['student cannot use a non-lowercase code', () => assertFails(setDoc(doc(alice.firestore(), 'users', 'alice5'), userDoc('7D-019', 'c1')))],
  ['student cannot create a user doc for someone else', () => assertFails(setDoc(doc(alice.firestore(), 'users', 'mallory'), userDoc('7d-020', 'c1')))],
  ['student reads own user doc', () => assertSucceeds(getDoc(doc(alice.firestore(), 'users', 'alice')))],
  ['student cannot read another student', () => assertFails(getDoc(doc(bob.firestore(), 'users', 'alice')))],
  ['student updates own display name', () => assertSucceeds(updateDoc(doc(alice.firestore(), 'users', 'alice'), { displayName: 'Omar A', lastSeenAt: '2026-12-12T11:00:00.000Z' }))],
  ['student cannot change own code', () => assertFails(updateDoc(doc(alice.firestore(), 'users', 'alice'), { code: 'zz-999' }))],
  ['student cannot delete own user doc', () => assertFails(deleteDoc(doc(alice.firestore(), 'users', 'alice')))],
  ['student writes own progress', () => assertSucceeds(setDoc(doc(alice.firestore(), 'progress', 'alice', 'sections', 'map'), progressDoc(120)))],
  ['student writes an unknown section', () => assertFails(setDoc(doc(alice.firestore(), 'progress', 'alice', 'sections', 'secret'), progressDoc(120)))],
  ['student writes masteryPct over 100', () => assertFails(setDoc(doc(alice.firestore(), 'progress', 'alice', 'sections', 'grammar'), { ...progressDoc(1), summary: { masteryPct: 101, itemsDone: 1, lastActivityAt: null } }))],
  ['student writes progress with an extra summary field', () => assertFails(setDoc(doc(alice.firestore(), 'progress', 'alice', 'sections', 'vocabulary'), { ...progressDoc(1), summary: { masteryPct: 10, itemsDone: 1, lastActivityAt: null, extra: 1 } }))],
  ['student cannot write another student progress', () => assertFails(setDoc(doc(bob.firestore(), 'progress', 'alice', 'sections', 'map'), progressDoc(999)))],
  ['teacher reads a student in own class', () => assertSucceeds(getDoc(doc(t1.firestore(), 'users', 'alice')))],
  ['teacher cannot read a student in another class', () => assertFails(getDoc(doc(t1.firestore(), 'users', 'bob')))],
  ['teacher cannot write student progress', () => assertFails(setDoc(doc(t1.firestore(), 'progress', 'alice', 'sections', 'map'), progressDoc(5)))],
  ['student reads class doc', () => assertSucceeds(getDoc(doc(alice.firestore(), 'classes', 'c1')))],
  ['student cannot create a class', () => assertFails(setDoc(doc(alice.firestore(), 'classes', 'c9'), { label: 'x', teacherUid: 'alice', active: true }))],
  ['teacher creates own class', () => assertSucceeds(setDoc(doc(t1.firestore(), 'classes', 'c3'), { label: '8A', teacherUid: 'teacher1', active: true }))],
  ['teacher creates a join code', () => assertSucceeds(setDoc(doc(t1.firestore(), 'classCodes', 'hash2'), { classId: 'c1', active: true }))],
  ['student gets a join code by exact id', () => assertSucceeds(getDoc(doc(alice.firestore(), 'classCodes', 'hash1')))],
  ['student cannot list join codes', () => assertFails(getDocs(query(collection(alice.firestore(), 'classCodes'), where('classId', '==', 'c1'))))],
  ['anon cannot read a join code', () => assertFails(getDoc(doc(anon.firestore(), 'classCodes', 'hash1')))],
  ['any read of another collection is denied', () => assertFails(getDoc(doc(alice.firestore(), 'secrets', 'x')))],
  ['any write to another collection is denied', () => assertFails(setDoc(doc(alice.firestore(), 'notes', 'x'), { a: 1 }))],
];

let pass = 0, fail = 0;
for (const [name, fn] of cases) {
  try { await fn(); pass++; console.log('PASS  ' + name); }
  catch (e) { fail++; console.log('FAIL  ' + name + '  -> ' + (e && e.message ? e.message.split('\n')[0] : e)); }
}
console.log(`\n${pass} passed, ${fail} failed, ${cases.length} total`);
await env.cleanup();
process.exit(fail ? 1 : 0);
