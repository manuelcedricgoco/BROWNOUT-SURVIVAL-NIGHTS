/** Codes the server uses when it refuses a join, so the client can show a useful message. */
export const JoinErrorCode = {
  Unauthenticated: 4401,
  Forbidden: 4403,
  AlreadyInRoom: 4409,
  InvalidOptions: 4422,
  OutdatedClient: 4426,
  Unavailable: 4503,
} as const;
