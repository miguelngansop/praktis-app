/*
 * expo-file-system en mémoire, contenu compris (le mock global ne garde que les tailles) : pour
 * les tests qui relisent ce qu'ils écrivent (temps des mots, empreinte d'un audio).
 *   jest.mock('expo-file-system', () => jest.requireActual('@/audio/memoryFs.mock'));
 *   jest.mock('expo-crypto', () => ({
 *     ...jest.requireActual('expo-crypto'),
 *     digest: jest.requireActual('@/audio/memoryFs.mock').sha256Digest,
 *   }));
 */
import { createHash } from 'node:crypto';

/** `digest` d'expo-crypto (SHA-256 seulement), absent du mock global. */
export async function sha256Digest(_algorithm: string, data: Uint8Array): Promise<ArrayBuffer> {
  const h = createHash('sha256').update(data).digest();
  return h.buffer.slice(h.byteOffset, h.byteOffset + h.byteLength) as ArrayBuffer;
}

const files = new Map<string, Uint8Array>();

export const Paths = { document: 'file:///doc/', cache: 'file:///cache/' };

function join(...parts: string[]): string {
  return parts.join('/').replace(/\/+/g, '/').replace(':/', '://');
}

export class File {
  uri: string;
  constructor(...parts: string[]) {
    this.uri = join(...parts);
  }
  get exists() {
    return files.has(this.uri);
  }
  get size() {
    return files.get(this.uri)?.byteLength ?? 0;
  }
  create() {
    files.set(this.uri, new Uint8Array());
  }
  delete() {
    files.delete(this.uri);
  }
  write(content: string | Uint8Array) {
    files.set(
      this.uri,
      typeof content === 'string' ? new TextEncoder().encode(content) : content.slice(),
    );
  }
  private read(): Uint8Array {
    const bytes = files.get(this.uri);
    if (!bytes) throw new Error(`fichier absent : ${this.uri}`);
    return bytes;
  }
  async text() {
    return new TextDecoder().decode(this.read());
  }
  async bytes() {
    return this.read().slice();
  }
}

export class Directory {
  uri: string;
  constructor(...parts: string[]) {
    this.uri = join(...parts);
  }
  get exists() {
    return true;
  }
  create() {}
  list() {
    return [];
  }
}

export const __files = files;
