import { readFile } from 'node:fs/promises';

/** Where a file that the client downloads is on the disk. */
export const pathOf = (url: string): string =>
  `client${url.replace(/^\/client/, '').split('?')[0] ?? ''}`;

/** Reads a model as if it was downloaded. */
export async function fromDisk(url: string): Promise<ArrayBuffer> {
  const { buffer, byteOffset, byteLength } = await readFile(pathOf(url));
  return buffer.slice(byteOffset, byteOffset + byteLength);
}
