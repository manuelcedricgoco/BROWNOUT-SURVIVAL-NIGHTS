import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { ServerConfig } from '../config.js';

export interface FirebaseServices {
  readonly auth: Auth;
  readonly firestore: Firestore;
}

export function initializeFirebase(config: ServerConfig): FirebaseServices {
  const app = getApps()[0] ?? createApp(config);
  return { auth: getAuth(app), firestore: getFirestore(app) };
}

function createApp(config: ServerConfig): App {
  const projectId = config.firebaseProjectId;
  // The Admin SDK finds the emulators through their environment variables and needs no credential.
  if (config.usingEmulators) return initializeApp({ projectId });

  const credential = config.serviceAccountBase64
    ? cert(decodeServiceAccount(config.serviceAccountBase64))
    : applicationDefault();
  return initializeApp({ projectId, credential });
}

function decodeServiceAccount(encoded: string): ServiceAccount {
  try {
    return JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')) as ServiceAccount;
  } catch {
    // Deliberately drops the original error, which could quote part of the key.
    throw new Error('FIREBASE_SERVICE_ACCOUNT_BASE64 is not a base64-encoded JSON key.');
  }
}
