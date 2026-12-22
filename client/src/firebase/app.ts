import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import type { ClientConfig } from '../game/config';

export interface FirebaseClient {
  readonly auth: Auth;
  readonly firestore: Firestore;
}

export function createFirebaseClient(config: ClientConfig): FirebaseClient {
  const app = initializeApp(config.firebase);
  // Keeps players signed in after the browser closes. initializeAuth also leaves out the popup
  // and redirect code that email/password sign-in does not need.
  const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  });
  const firestore = getFirestore(app);

  if (config.useFirebaseEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
  }
  return { auth, firestore };
}
