import { createHash } from 'node:crypto';
import OpenAI, { toFile } from 'openai';

import { openAiClient } from './openaiClient.js';
import { UpstreamError } from './textAi.js';

/**
 * Alignement mot à mot d'un audio synthétisé sur son texte (surlignage « karaoké » dans l'app).
 *
 * L'audio est transcrit par Whisper avec l'horodatage de chaque mot, puis les mots transcrits
 * sont alignés sur les mots du texte source (programmation dynamique) : un mot du texte reçu
 * tel quel prend les temps de son homologue, les autres sont interpolés entre leurs voisins.
 * Le résultat a exactement une entrée par mot du texte (découpé comme l'app : `/\S+/g`).
 */

export const ALIGN_MODEL = 'whisper-1';
/** À incrémenter quand l'algorithme change : les alignements en cache sont recalculés. */
export const ALIGN_VERSION = 1;

export interface TranscribedWord {
  word: string;
  start: number;
  end: number;
}

export interface Transcript {
  words: TranscribedWord[];
  /** Durée de l'audio, en secondes. */
  duration: number;
}

export interface Alignment {
  /** `[début, fin]` en secondes (temps du média), un couple par mot du texte source. */
  words: Array<[number, number]>;
  duration: number;
  /** Mots du texte retrouvés dans la transcription (le reste est interpolé). */
  matched: number;
}

/** Mots du texte, découpés exactement comme l'app les affiche. */
export function sourceWords(text: string): string[] {
  return text.match(/\S+/g) ?? [];
}

/**
 * Forme de comparaison d'un mot : minuscules, sans accents ni ponctuation ; les apostrophes
 * typographiques (’) et droites (') disparaissent pareil (« I’d » = « I'd » = « id »).
 */
export function normalizeToken(word: string): string {
  return word
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/** Scores d'appariement : un mot identique l'emporte toujours sur deux approximations. */
const SCORE_EXACT = 5;
const SCORE_NEAR = 2;
const SCORE_PREFIX = 1;

/** Distance d'édition bornée (les mots comparés sont courts). */
function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
    }
    prev = cur;
  }
  return prev[b.length]!;
}

/**
 * Ressemblance de deux mots normalisés : identiques, orthographe voisine (« colour » / « color »),
 * ou l'un commence l'autre (« I'd » transcrit « I would » : « id » / « i »).
 */
export function matchScore(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return SCORE_EXACT;
  const long = Math.max(a.length, b.length);
  const short = Math.min(a.length, b.length);
  if (long >= 4 && long - short <= 2 && editDistance(a, b) <= (long >= 8 ? 2 : 1))
    return SCORE_NEAR;
  if ((short >= 2 || long <= 3) && (a.startsWith(b) || b.startsWith(a))) return SCORE_PREFIX;
  return 0;
}

/** Durée prêtée à un mot absent de la transcription en bord d'audio (secondes). */
const EDGE_WORD_SEC = 0.3;

const round = (x: number) => Math.round(x * 1000) / 1000;

/**
 * Aligne la transcription horodatée sur les mots du texte source.
 *
 * 1. Plus longue sous-suite commune pondérée (exact > voisin > préfixe) : l'appariement est
 *    monotone, un mot répété ne peut pas sauter par-dessus les autres.
 * 2. Chaque suite de mots source non appariés reçoit l'intervalle des mots transcrits restés
 *    entre ses deux voisins appariés (ou, à défaut, le silence entre eux), réparti selon la
 *    longueur des mots.
 * 3. Les temps sont rendus monotones et bornés à [0, durée].
 */
export function alignWords(text: string, transcript: Transcript): Alignment {
  const src = sourceWords(text).map(normalizeToken);
  const n = src.length;

  const hyp: Array<{ norm: string; start: number; end: number }> = [];
  for (const w of transcript.words ?? []) {
    if (!Number.isFinite(w.start) || !Number.isFinite(w.end)) continue;
    const prevStart = hyp.length ? hyp[hyp.length - 1]!.start : 0;
    const start = Math.max(0, w.start, prevStart);
    hyp.push({ norm: normalizeToken(w.word ?? ''), start, end: Math.max(start, w.end) });
  }
  const m = hyp.length;
  const lastEnd = m ? hyp[m - 1]!.end : 0;
  const duration =
    Number.isFinite(transcript.duration) && transcript.duration > 0
      ? Math.max(transcript.duration, 0)
      : lastEnd;

  // 1. Programmation dynamique (n × m ≤ ~800 × 800 pour les textes les plus longs). Les scores
  // sont gardés pour la remontée, et calculés une fois par paire de mots distincts.
  const W = m + 1;
  const dp = new Int32Array((n + 1) * W);
  const scores = new Uint8Array(n * m);
  const pairs = new Map<string, number>();
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const a = src[i - 1]!;
      const b = hyp[j - 1]!.norm;
      const pair = `${a}\u0000${b}`;
      let s = a === b ? (a ? SCORE_EXACT : 0) : pairs.get(pair);
      if (s === undefined) {
        s = matchScore(a, b);
        pairs.set(pair, s);
      }
      scores[(i - 1) * m + j - 1] = s;
      let best = Math.max(dp[(i - 1) * W + j]!, dp[i * W + j - 1]!);
      if (s > 0) best = Math.max(best, dp[(i - 1) * W + j - 1]! + s);
      dp[i * W + j] = best;
    }
  }
  const match = new Int32Array(n).fill(-1);
  for (let i = n, j = m; i > 0 && j > 0;) {
    const s = scores[(i - 1) * m + j - 1]!;
    if (s > 0 && dp[i * W + j] === dp[(i - 1) * W + j - 1]! + s) {
      match[i - 1] = j - 1;
      i--;
      j--;
    } else if (dp[(i - 1) * W + j]! >= dp[i * W + j - 1]!) i--;
    else j--;
  }

  // 2. Temps : ceux de l'homologue transcrit, ou interpolés dans le trou.
  const spans: Array<[number, number]> = new Array(n);
  let matched = 0;
  for (let k = 0; k < n;) {
    const j = match[k]!;
    if (j >= 0) {
      spans[k] = [hyp[j]!.start, hyp[j]!.end];
      matched++;
      k++;
      continue;
    }
    let g = k;
    while (g < n && match[g]! < 0) g++;
    const prev = k > 0 ? match[k - 1]! : -1;
    const next = g < n ? match[g]! : m;
    const count = g - k;
    let lo: number;
    let hi: number;
    if (next - prev > 1) {
      // Des mots transcrits sans homologue occupent ce trou (« I would » pour « I'd », « 20 »
      // pour « twenty ») : c'est là que les mots source ont été dits.
      lo = hyp[prev + 1]!.start;
      hi = hyp[next - 1]!.end;
    } else {
      lo =
        prev >= 0
          ? hyp[prev]!.end
          : next < m
            ? Math.max(0, hyp[next]!.start - EDGE_WORD_SEC * count)
            : 0;
      hi =
        next < m
          ? hyp[next]!.start
          : prev >= 0
            ? Math.min(duration, hyp[prev]!.end + EDGE_WORD_SEC * count)
            : duration;
    }
    distribute(spans, src, k, g, lo, Math.max(lo, hi));
    k = g;
  }

  // 3. Monotone et borné.
  let floor = 0;
  const words = spans.map(([s, e]): [number, number] => {
    const start = Math.min(duration, Math.max(floor, s));
    floor = start;
    return [round(start), round(Math.min(duration, Math.max(start, e)))];
  });
  return { words, duration: round(duration), matched };
}

/** Répartit [lo, hi] entre les mots source k…g-1 selon leur longueur. */
function distribute(
  spans: Array<[number, number]>,
  src: string[],
  k: number,
  g: number,
  lo: number,
  hi: number,
) {
  const weights = src.slice(k, g).map((w) => Math.max(0.5, w.length));
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  for (let i = k; i < g; i++) {
    const from = lo + ((hi - lo) * acc) / total;
    acc += weights[i - k]!;
    spans[i] = [from, lo + ((hi - lo) * acc) / total];
  }
}

/** Empreinte d'un audio : l'app la joint pour s'assurer qu'on aligne bien le même fichier. */
export function audioDigest(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Langue de l'accent (« en-US » → « en ») pour Whisper ; indéfinie si inattendue. */
export function whisperLanguage(accent: string): string | undefined {
  const code = accent.slice(0, 2).toLowerCase();
  return /^[a-z]{2}$/.test(code) ? code : undefined;
}

export function createAligner(client: OpenAI = openAiClient('align')) {
  async function transcribe(audio: Uint8Array, language?: string): Promise<Transcript> {
    try {
      const res = await client.audio.transcriptions.create({
        file: await toFile(audio, 'audio.mp3', { type: 'audio/mpeg' }),
        model: ALIGN_MODEL,
        response_format: 'verbose_json',
        timestamp_granularities: ['word'],
        ...(language ? { language } : {}),
      });
      return { words: res.words ?? [], duration: res.duration };
    } catch (e) {
      if (e instanceof OpenAI.RateLimitError)
        throw new UpstreamError(429, 'Service de transcription saturé, réessaie dans un instant');
      if (e instanceof OpenAI.APIConnectionTimeoutError)
        throw new UpstreamError(502, 'Transcription trop lente, réessaie dans un instant');
      if (e instanceof OpenAI.APIError)
        throw new UpstreamError(502, `Transcription indisponible (${e.status})`);
      throw new UpstreamError(502, 'Transcription indisponible');
    }
  }

  return {
    transcribe,
    /** Transcrit l'audio puis l'aligne sur le texte source. */
    async align(audio: Uint8Array, text: string, language?: string): Promise<Alignment> {
      return alignWords(text, await transcribe(audio, language));
    },
  };
}

export type AlignService = ReturnType<typeof createAligner>;

/** Lecture d'un alignement mis en cache ; `null` s'il est illisible. */
export function decodeAlignment(bytes: Uint8Array | null): Alignment | null {
  if (!bytes) return null;
  try {
    const v = JSON.parse(new TextDecoder().decode(bytes)) as Alignment;
    return Array.isArray(v.words) && Number.isFinite(v.duration) ? v : null;
  } catch {
    return null;
  }
}

export function encodeAlignment(a: Alignment): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(a));
}
