import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';

import { normalizeSpeechText, type TtsClient, type TtsInput } from '@/ai/tts';

const DIR = 'tts';

/** À incrémenter quand le proxy change de voix ou de modèle : l'audio déjà en cache est resynthétisé. */
const CACHE_VERSION = 2;

/** Clé de cache : empreinte du texte et des paramètres de voix. */
export async function ttsCacheKey(input: TtsInput): Promise<string> {
  const payload = JSON.stringify([
    CACHE_VERSION,
    normalizeSpeechText(input.text),
    input.language,
    input.accent,
    input.voice,
    input.voiceHint ?? '',
    input.tone ?? '',
  ]);
  return digestStringAsync(CryptoDigestAlgorithm.SHA256, payload);
}

export function ttsRelativePath(key: string): string {
  return `${DIR}/${key}.mp3`;
}

/**
 * Renvoie le chemin relatif de l'audio du texte, en le synthétisant au besoin.
 * `null` si le client ne fournit pas d'audio (mode démo).
 */
export async function ensureTtsAudio(client: TtsClient, input: TtsInput): Promise<string | null> {
  const key = await ttsCacheKey(input);
  const rel = ttsRelativePath(key);
  const file = new File(Paths.document, rel);
  if (file.exists && (file.size ?? 0) > 0) return rel;
  const buffer = await client.synthesize(input);
  if (buffer.byteLength === 0) return null;
  const dir = new Directory(Paths.document, DIR);
  if (!dir.exists) dir.create({ intermediates: true });
  file.write(new Uint8Array(buffer));
  return rel;
}
