const WORDS_PER_SECOND = 2.5;

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Durée estimée d'un texte à voix haute, en secondes, à une vitesse donnée (2,5 mots/s). */
export function estimateDurationSec(text: string, rate = 1): number {
  return Math.max(1, Math.round(countWords(text) / (WORDS_PER_SECOND * rate)));
}

/** `[début, fin]` d'un mot, en secondes du média. */
export type WordSpan = readonly [number, number];

/** Silence avant le premier mot d'un audio synthétisé, puis après le dernier (secondes). */
const LEAD_IN_SEC = 0.12;
const TAIL_SEC = 0.1;
/** Pauses après une ponctuation, en « syllabes » : virgule courte, fin de phrase longue. */
const SHORT_PAUSE = 1;
const LONG_PAUSE = 2.2;
/** Coût fixe d'un mot (attaque, enchaînement), en syllabes. */
const WORD_ONSET = 0.3;

/** Nombre de syllabes approché : groupes de voyelles ; un chiffre se dit en ~1,3 syllabe. */
function syllables(word: string): number {
  const plain = word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const digits = plain.replace(/\D/g, '').length;
  const vowelGroups = plain.match(/[aeiouy]+/g)?.length ?? 0;
  const letters = plain.replace(/[^\p{L}]/gu, '').length;
  if (!letters && !digits) return 0;
  // Écritures sans voyelles latines : une syllabe pour ~3 lettres.
  const fromLetters = letters ? Math.max(1, vowelGroups || Math.round(letters / 3)) : 0;
  return fromLetters + digits * 1.3;
}

/** Pause après un mot, d'après sa ponctuation finale (guillemets et parenthèses ignorés). */
function pauseAfter(word: string): number {
  const tail = word.replace(/["'’”»)\]]+$/u, '');
  if (/[.!?…]$/u.test(tail)) return LONG_PAUSE;
  if (/[,;:]$/u.test(tail) || /^[—–-]+$/u.test(tail)) return SHORT_PAUSE;
  return 0;
}

/**
 * Temps estimés de chaque mot, sans alignement : chaque mot pèse selon sa longueur (syllabes
 * approchées) et la pause qui suit sa ponctuation, après un court silence d'attaque ; le tout
 * ramené à la durée réelle de l'audio. Repli quand l'alignement exact n'est pas disponible.
 */
export function estimateWordSpans(text: string, durationSec: number): WordSpan[] {
  const words = text.match(/\S+/g) ?? [];
  if (!words.length || !(durationSec > 0)) return [];
  const lead = Math.min(LEAD_IN_SEC, durationSec * 0.1);
  const tail = Math.min(TAIL_SEC, durationSec * 0.1);
  const units = words.map((w, i) => {
    const s = syllables(w);
    const speak = s > 0 ? s + WORD_ONSET : 0;
    return { speak, pause: i < words.length - 1 ? pauseAfter(w) : 0 };
  });
  const total = units.reduce((sum, u) => sum + u.speak + u.pause, 0) || 1;
  const perUnit = (durationSec - lead - tail) / total;
  let t = lead;
  return units.map((u) => {
    const start = t;
    const end = start + u.speak * perUnit;
    t = end + u.pause * perUnit;
    return [start, end] as const;
  });
}

/** Index du dernier mot commencé à `timeSec` (recherche dichotomique) ; -1 avant le premier. */
export function wordIndexAtSpans(spans: readonly WordSpan[], timeSec: number): number {
  let lo = 0;
  let hi = spans.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (spans[mid]![0] <= timeSec) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/**
 * Index du mot en cours pour une position temporelle, par estimation (longueur des mots, pauses
 * de ponctuation, silence d'attaque) : repli quand les temps exacts de l'audio manquent.
 */
export function wordIndexAtTime(text: string, positionSec: number, durationSec: number): number {
  const n = countWords(text);
  if (n === 0 || durationSec <= 0) return -1;
  if (positionSec <= 0) return -1;
  if (positionSec >= durationSec) return n - 1;
  return wordIndexAtSpans(estimateWordSpans(text, durationSec), positionSec);
}
