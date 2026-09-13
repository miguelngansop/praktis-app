/* Mock Jest d'expo-file-system (API File/Directory) : système de fichiers en mémoire. */
const files = new Map<string, number>();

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
    return files.get(this.uri) ?? 0;
  }
  create() {
    files.set(this.uri, 0);
  }
  delete() {
    files.delete(this.uri);
  }
  write(content: string | Uint8Array) {
    files.set(this.uri, typeof content === 'string' ? content.length : content.byteLength);
  }
  async move(dest: File) {
    files.set(dest.uri, files.get(this.uri) ?? 0);
    files.delete(this.uri);
    this.uri = dest.uri;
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
    return [...files.keys()]
      .filter((k) => k.startsWith(this.uri))
      .map((k) => Object.assign(new File(k), { size: files.get(k) }));
  }
}

export const __files = files;
