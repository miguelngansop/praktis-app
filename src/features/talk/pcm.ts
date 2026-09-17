/**
 * Outils PCM 16 bits pour le transport WebSocket : base64 dans les deux sens, rééchantillonnage,
 * et assemblage de fichiers WAV lisibles par expo-audio. Tout est pur et testable.
 */

const CHUNK = 0x8000;

/** Octets → base64 (par tranches : `btoa` refuse les très longues chaînes). */
export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK) as unknown as number[]);
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Rééchantillonnage linéaire d'un flux mono 16 bits (petit écart de fréquence, qualité voix). */
export function resamplePcm16(input: Int16Array, from: number, to: number): Int16Array {
  if (from === to || input.length === 0) return input;
  const ratio = from / to;
  const length = Math.max(1, Math.floor(input.length / ratio));
  const out = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    const pos = i * ratio;
    const j = Math.floor(pos);
    const frac = pos - j;
    const a = input[j] ?? 0;
    const b = input[Math.min(j + 1, input.length - 1)] ?? a;
    out[i] = Math.round(a + (b - a) * frac);
  }
  return out;
}

/** Vue Int16 alignée d'un ArrayBuffer (copie si l'offset n'est pas pair). */
export function toInt16(buffer: ArrayBuffer): Int16Array {
  return new Int16Array(buffer.byteLength % 2 ? buffer.slice(0, buffer.byteLength - 1) : buffer);
}

/** Fichier WAV (PCM 16 bits mono) à partir de morceaux de PCM brut. */
export function wavFromPcm16(chunks: Uint8Array[], sampleRate: number): Uint8Array {
  const dataLength = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(44 + dataLength);
  const view = new DataView(out.buffer);
  const ascii = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) out[offset + i] = s.charCodeAt(i);
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, dataLength, true);
  let offset = 44;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/** Durée en secondes d'un nombre d'octets PCM 16 bits mono. */
export function pcmSeconds(bytes: number, sampleRate: number): number {
  return bytes / 2 / sampleRate;
}

/**
 * Accumule les deltas audio d'une réponse et les libère en segments : un premier court (démarrage
 * rapide), puis des segments plus longs, et le reste à la fin de la réponse.
 */
export class SegmentBuffer {
  private chunks: Uint8Array[] = [];
  private bytes = 0;
  private flushed = 0;

  constructor(
    private readonly sampleRate: number,
    private readonly firstSeconds = 0.8,
    private readonly nextSeconds = 2,
  ) {}

  /** Ajoute un delta ; renvoie un segment WAV si un seuil est atteint. */
  push(delta: Uint8Array): Uint8Array | null {
    this.chunks.push(delta);
    this.bytes += delta.length;
    const threshold = this.flushed === 0 ? this.firstSeconds : this.nextSeconds;
    return pcmSeconds(this.bytes, this.sampleRate) >= threshold ? this.flush() : null;
  }

  /** Libère ce qui reste (fin de réponse) ; `null` si vide. */
  flush(): Uint8Array | null {
    if (this.bytes === 0) return null;
    const wav = wavFromPcm16(this.chunks, this.sampleRate);
    this.chunks = [];
    this.bytes = 0;
    this.flushed++;
    return wav;
  }

  reset(): void {
    this.chunks = [];
    this.bytes = 0;
    this.flushed = 0;
  }
}
