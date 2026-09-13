import { createHash } from 'node:crypto';

/** SHA-256 hexadécimal d'une valeur sérialisée de façon stable (clés triées). */
export function stableHash(value: unknown): string {
  return createHash('sha256').update(canonical(value)).digest('hex');
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`)
    .join(',')}}`;
}

/** Texte à synthétiser : espaces normalisés pour qu'une retouche invisible ne coûte pas un audio. */
export function normalizeSpeechText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
