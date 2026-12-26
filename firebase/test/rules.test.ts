import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let environment: RulesTestEnvironment;

beforeAll(async () => {
  environment = await initializeTestEnvironment({
    // Its own project, so clearing data here cannot touch other tests.
    projectId: 'demo-brownout-rules',
    firestore: { rules: readFileSync('firebase/firestore.rules', 'utf8') },
  });
});

afterAll(() => environment.cleanup());

beforeEach(async () => {
  await environment.clearFirestore();
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users/ana'), {
      displayName: 'Ana',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    await setDoc(doc(db, 'playerStats/ana'), { zombiesKilled: 1 });
    await setDoc(doc(db, 'campaignProgress/ana'), { highestNightSurvived: 1 });
    await setDoc(doc(db, 'achievements/ana'), { unlocked: {} });
    await setDoc(doc(db, 'matchHistory/m1'), { participantUids: ['ana'], outcome: 'defeat' });
    await setDoc(doc(db, 'reports/r1'), { reporterUid: 'ana', reportedUid: 'ben' });
    await setDoc(doc(db, 'blocks/ana'), { uids: ['ben'] });
  });
});

const as = (uid: string) => environment.authenticatedContext(uid).firestore();
const guest = () => environment.unauthenticatedContext().firestore();

function profile(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    displayName: 'Ben 7',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe('users', () => {
  it('lets a player create, read and rename their own profile', async () => {
    await assertSucceeds(setDoc(doc(as('ben'), 'users/ben'), profile()));
    await assertSucceeds(getDoc(doc(as('ben'), 'users/ben')));
    await assertSucceeds(
      updateDoc(doc(as('ben'), 'users/ben'), {
        displayName: 'Benjie',
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('keeps profiles private', async () => {
    await assertFails(getDoc(doc(as('ben'), 'users/ana')));
    await assertFails(getDoc(doc(guest(), 'users/ana')));
    await assertFails(getDocs(collection(as('ana'), 'users')));
    await assertFails(setDoc(doc(as('ben'), 'users/carla'), profile()));
  });

  it.each([
    ['extra fields', { isAdmin: true }],
    ['a short name', { displayName: 'ab' }],
    ['a long name', { displayName: 'x'.repeat(21) }],
    ['markup in the name', { displayName: '<script>' }],
    ['a name that is not text', { displayName: 42 }],
    ['a made-up creation time', { createdAt: Timestamp.fromMillis(0) }],
  ])('rejects a profile with %s', async (_name, change) => {
    await assertFails(setDoc(doc(as('ben'), 'users/ben'), profile(change)));
  });

  it('protects the creation time and the document itself', async () => {
    await assertFails(
      updateDoc(doc(as('ana'), 'users/ana'), {
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(deleteDoc(doc(as('ana'), 'users/ana')));
  });
});

describe.each(['playerStats', 'campaignProgress', 'achievements'])('%s', (name) => {
  it('can be read by its owner only', async () => {
    await assertSucceeds(getDoc(doc(as('ana'), `${name}/ana`)));
    await assertFails(getDoc(doc(as('ben'), `${name}/ana`)));
    await assertFails(getDoc(doc(guest(), `${name}/ana`)));
  });

  it('cannot be written by anyone, including its owner', async () => {
    await assertFails(setDoc(doc(as('ana'), `${name}/ana`), { zombiesKilled: 9999 }));
    await assertFails(updateDoc(doc(as('ana'), `${name}/ana`), { highestNightSurvived: 7 }));
    await assertFails(setDoc(doc(as('ben'), `${name}/ben`), { unlocked: { undertaker: true } }));
    await assertFails(deleteDoc(doc(as('ana'), `${name}/ana`)));
  });
});

describe('matchHistory', () => {
  it('can be read by participants only', async () => {
    await assertSucceeds(getDoc(doc(as('ana'), 'matchHistory/m1')));
    await assertFails(getDoc(doc(as('ben'), 'matchHistory/m1')));
  });

  it('can be listed only when filtered to the reader', async () => {
    const matches = collection(as('ana'), 'matchHistory');
    await assertSucceeds(
      getDocs(query(matches, where('participantUids', 'array-contains', 'ana'))),
    );
    await assertFails(getDocs(matches));
    await assertFails(getDocs(query(matches, where('participantUids', 'array-contains', 'ben'))));
  });

  it('cannot be written', async () => {
    await assertFails(setDoc(doc(as('ana'), 'matchHistory/m2'), { participantUids: ['ana'] }));
    await assertFails(updateDoc(doc(as('ana'), 'matchHistory/m1'), { outcome: 'victory' }));
  });
});

it('keeps reports and blocks to the server, because they name other accounts', async () => {
  for (const uid of ['ana', 'ben']) {
    await assertFails(getDoc(doc(as(uid), 'reports/r1')));
    await assertFails(getDoc(doc(as(uid), 'blocks/ana')));
    await assertFails(setDoc(doc(as(uid), `blocks/${uid}`), { uids: [] }));
    await assertFails(setDoc(doc(as(uid), 'reports/r2'), { reporterUid: uid }));
  }
});

it('denies collections the rules do not mention', async () => {
  await assertFails(getDoc(doc(as('ana'), 'secrets/one')));
  await assertFails(setDoc(doc(as('ana'), 'secrets/one'), { value: 1 }));
});
