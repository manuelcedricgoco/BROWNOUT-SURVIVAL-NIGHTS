function required(name: keyof ImportMetaEnv): string {
  const value: unknown = import.meta.env[name];
  if (typeof value !== 'string' || value === '') {
    throw new Error(
      `${name} is not set. Add it to client/.env.local, or to your host's environment variables.`,
    );
  }
  return value;
}

export interface ClientConfig {
  readonly serverUrl: string;
  readonly useFirebaseEmulators: boolean;
  readonly firebase: {
    readonly apiKey: string;
    readonly authDomain: string;
    readonly projectId: string;
    readonly appId: string;
  };
}

/**
 * Finds the mistakes that would otherwise only show as "cannot reach the game server". Browsers
 * block unencrypted connections from an HTTPS page.
 */
export function checkServerUrl(url: string, pageProtocol: string): string {
  const scheme = URL.canParse(url) ? new URL(url).protocol : '';
  if (!['ws:', 'wss:', 'http:', 'https:'].includes(scheme)) {
    throw new Error('VITE_SERVER_URL must be a full address, such as wss://game.example.');
  }
  if (pageProtocol === 'https:' && (scheme === 'ws:' || scheme === 'http:')) {
    throw new Error('VITE_SERVER_URL must start with wss:// because this page uses HTTPS.');
  }
  return url;
}

export function loadClientConfig(): ClientConfig {
  return {
    serverUrl: checkServerUrl(required('VITE_SERVER_URL'), location.protocol),
    useFirebaseEmulators: import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true',
    firebase: {
      apiKey: required('VITE_FIREBASE_API_KEY'),
      authDomain: required('VITE_FIREBASE_AUTH_DOMAIN'),
      projectId: required('VITE_FIREBASE_PROJECT_ID'),
      appId: required('VITE_FIREBASE_APP_ID'),
    },
  };
}
