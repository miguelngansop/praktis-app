import { CryptoDigestAlgorithm, digest, digestStringAsync } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';

import {
  parseWordTimings,
  timingsFitText,
  type TimingsClient,
  type WordTimings,
} from '@/ai/timings';
import { normalizeSpeechText, type TtsClient, type TtsInput } from '@/ai/tts';

import { countWords } from './text';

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
/** Synthèses en cours, par clé : un « Écouter » pendant la préparation en arrière-plan la rejoint. */
const inFlight = new Map<string, Promise<string | null>>();

export async function ensureTtsAudio(client: TtsClient, input: TtsInput): Promise<string | null> {
  const key = await ttsCacheKey(input);
  const pending = inFlight.get(key);
  if (pending) return pending;
  const job = synthesizeToCache(client, input, key).finally(() => inFlight.delete(key));
  inFlight.set(key, job);
  return job;
}

async function synthesizeToCache(
  client: TtsClient,
  input: TtsInput,
  key: string,
): Promise<string | null> {
  const rel = ttsRelativePath(key);
  const file = new File(Paths.document, rel);
  if (file.exists && (file.size ?? 0) > 0) return rel;
  const buffer = await client.synthesize(input);
  if (buffer.byteLength === 0) return null;
  const dir = new Directory(Paths.document, DIR);
  if (!dir.exists) dir.create({ intermediates: true });
  file.write(new Uint8Array(buffer));
  // Un nouvel audio rend caducs les temps des mots de l'ancien.
  removeTtsTimings(rel);
  return rel;
}

/** Temps des mots d'un audio en cache : même clé que le MP3, extension `.json`. */
export function ttsTimingsPath(audioRel: string): string {
  return audioRel.replace(/\.mp3$/, '.json');
}

function removeTtsTimings(audioRel: string) {
  try {
    const f = new File(Paths.document, ttsTimingsPath(audioRel));
    if (f.exists) f.delete();
  } catch {
    // déjà absent
  }
}

/** Empreinte SHA-256 (hexadécimale) d'un audio en cache : le proxy vérifie qu'il aligne le même. */
export async function audioFileSha256(audioRel: string): Promise<string> {
  const bytes = await new File(Paths.document, audioRel).bytes();
  const hash = new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, bytes));
  return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Temps des mots enregistrés à côté de l'audio ; `null` s'il n'y en a pas (ou illisibles). */
export async function readTtsTimings(audioRel: string): Promise<WordTimings | null> {
  const file = new File(Paths.document, ttsTimingsPath(audioRel));
  if (!file.exists) return null;
  try {
    return parseWordTimings(JSON.parse(await file.text()));
  } catch {
    return null;
  }
}

/**
 * Temps des mots de l'audio `audioRel` (synthèse de `input`) : relus à côté du MP3, sinon
 * demandés une fois au proxy puis enregistrés — les écoutes suivantes s'en passent, hors ligne
 * compris. `null` si indisponibles ou inadaptés au texte : l'appelant garde son estimation.
 */
export async function ensureTtsTimings(
  client: TimingsClient,
  input: TtsInput,
  audioRel: string,
): Promise<WordTimings | null> {
  const wordCount = countWords(input.text);
  const local = await readTtsTimings(audioRel);
  if (local) return timingsFitText(local, wordCount) ? local : null;
  const remote = await client.align(input, await audioFileSha256(audioRel));
  // Pas un couple par mot affiché : rien à en tirer (on redemandera après une mise à jour).
  if (!remote || remote.words.length !== wordCount) return null;
  try {
    new File(Paths.document, ttsTimingsPath(audioRel)).write(JSON.stringify(remote));
  } catch {
    // Disque plein ou dossier disparu : servira quand même pour cette écoute.
  }
  return timingsFitText(remote, wordCount) ? remote : null;
}
