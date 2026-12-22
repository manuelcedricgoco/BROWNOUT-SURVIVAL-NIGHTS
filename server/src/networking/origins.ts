import type { ServerConfig } from '../config.js';

/**
 * Whether a browser origin may use the server. Tools without an Origin header are let through:
 * this stops other websites from using a player's browser, while the ID token check in onAuth is
 * what actually authenticates players.
 */
export function isOriginAllowed(
  origin: string | null,
  config: Pick<ServerConfig, 'allowedOrigins' | 'isProduction'>,
): boolean {
  if (origin === null) return true;
  if (config.allowedOrigins.length === 0) return !config.isProduction;
  return config.allowedOrigins.includes(origin);
}
