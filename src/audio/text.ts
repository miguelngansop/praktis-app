const WORDS_PER_SECOND = 2.5;

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Durée estimée d'un texte à voix haute, en secondes, à une vitesse donnée (2,5 mots/s). */
export function estimateDurationSec(text: string, rate = 1): number {
  return Math.max(1, Math.round(countWords(text) / (WORDS_PER_SECOND * rate)));
}

/** Index du mot en cours pour une position temporelle (répartition uniforme des mots). */
export function wordIndexAtTime(text: string, positionSec: number, durationSec: number): number {
  const n = countWords(text);
  if (n === 0 || durationSec <= 0) return -1;
  if (positionSec <= 0) return -1;
  return Math.min(n - 1, Math.floor((positionSec / durationSec) * n));
}
