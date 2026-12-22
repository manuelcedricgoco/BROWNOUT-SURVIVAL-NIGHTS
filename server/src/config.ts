import 'dotenv/config';
import { z } from 'zod';

const optionalString = z
  .string()
  .trim()
  .transform((value) => value || undefined)
  .optional();

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(0).max(65535).default(2567),
  ALLOWED_ORIGINS: z.string().default(''),
  FIREBASE_PROJECT_ID: z.string().min(1),
  FIREBASE_AUTH_EMULATOR_HOST: optionalString,
  FIRESTORE_EMULATOR_HOST: optionalString,
  FIREBASE_SERVICE_ACCOUNT_BASE64: optionalString,
  // Read by the Admin SDK itself. Listed here only to notice when it is missing.
  GOOGLE_APPLICATION_CREDENTIALS: optionalString,
  GAME_TIME_SCALE: z.coerce.number().min(1).max(100).default(1),
});

export interface ServerConfig {
  readonly isProduction: boolean;
  readonly port: number;
  readonly allowedOrigins: readonly string[];
  readonly firebaseProjectId: string;
  readonly serviceAccountBase64: string | undefined;
  readonly usingEmulators: boolean;
  readonly timeScale: number;
}

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): ServerConfig {
  const parsed = environmentSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error(`Invalid server environment:\n${z.prettifyError(parsed.error)}`);
  }
  const values = parsed.data;
  const isProduction = values.NODE_ENV === 'production';
  const authEmulator = values.FIREBASE_AUTH_EMULATOR_HOST !== undefined;
  const firestoreEmulator = values.FIRESTORE_EMULATOR_HOST !== undefined;
  const allowedOrigins = values.ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);

  if (isProduction && (authEmulator || firestoreEmulator)) {
    // The Auth emulator accepts unsigned tokens, so this would let anyone be any player.
    throw new Error('Firebase emulator variables must not be set in production.');
  }
  if (authEmulator !== firestoreEmulator) {
    throw new Error('Set both Firebase emulator variables or neither.');
  }
  if (isProduction && allowedOrigins.length === 0) {
    throw new Error('ALLOWED_ORIGINS is required in production.');
  }
  const malformed = allowedOrigins.find((origin) => !isOrigin(origin));
  if (malformed !== undefined) {
    // Browsers always send the scheme and never a path, so this entry could not match anyone.
    throw new Error(
      `ALLOWED_ORIGINS has "${malformed}". Write origins like https://play.example, without a path.`,
    );
  }
  if (
    isProduction &&
    values.FIREBASE_SERVICE_ACCOUNT_BASE64 === undefined &&
    values.GOOGLE_APPLICATION_CREDENTIALS === undefined
  ) {
    // Without this check the server would look healthy and then refuse every player.
    throw new Error(
      'Set FIREBASE_SERVICE_ACCOUNT_BASE64 or GOOGLE_APPLICATION_CREDENTIALS in production.',
    );
  }

  return {
    isProduction,
    port: values.PORT,
    allowedOrigins,
    firebaseProjectId: values.FIREBASE_PROJECT_ID,
    serviceAccountBase64: values.FIREBASE_SERVICE_ACCOUNT_BASE64,
    usingEmulators: authEmulator,
    timeScale: isProduction ? 1 : values.GAME_TIME_SCALE,
  };
}

function isOrigin(value: string): boolean {
  return URL.canParse(value) && new URL(value).origin === value;
}
