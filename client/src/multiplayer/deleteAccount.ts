/** The server did not delete the account. */
export class AccountError extends Error {
  constructor(readonly status: number) {
    super(`The server answered ${status}`);
    this.name = 'AccountError';
  }
}

/** WebSocket and HTTP share one address. */
export function httpAddress(serverUrl: string): string {
  return serverUrl.replace(/^ws/, 'http').replace(/\/$/, '');
}

/** Only the server can delete everything, because players may not write most of what is stored about them. */
export async function deleteAccount(serverUrl: string, idToken: string): Promise<void> {
  const response = await fetch(`${httpAddress(serverUrl)}/account/delete`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (response.status !== 204) throw new AccountError(response.status);
}
