import type { GenerateModelInput, ModifyModelInput, PolishContextInput } from '../schemas.js';

const WORDS_PER_SECOND = 2.5;

/** Estimation locale (2,5 mots/s), utilisée pour vérifier et corriger la sortie du modèle. */
export function estimateSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(5, Math.round(words / WORDS_PER_SECOND));
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'anglais',
  fr: 'français',
  es: 'espagnol',
  de: 'allemand',
  it: 'italien',
  pt: 'portugais',
  ja: 'japonais',
  zh: 'mandarin',
};

export function languageName(code: string): string {
  return LANGUAGE_NAMES[code.slice(0, 2).toLowerCase()] ?? code;
}

/** Règles communes (PRD §6) : texte parlable, pas de faits inventés. */
export const SPEAKABLE_RULES = `Le texte produit sera lu à voix haute par une synthèse vocale puis répété par une personne qui apprend la langue. Règles strictes :
- Phrases courtes, rythme naturel à l'oral, ponctuation classique. Aucune liste, aucun markdown, aucun titre, aucune didascalie.
- Longueur ≈ ${WORDS_PER_SECOND} mots par seconde × la durée cible.
- Respecte la langue cible et l'orthographe de l'accent demandé (ex. colour vs color).
- Niveau de langue intermédiaire sauf indication contraire.
- Jamais de trou à remplir : aucun crochet, aucun « [nom] », « [entreprise] », « X », « ... ». Le texte doit être complet et prononçable tel quel, du premier au dernier mot.
- N'invente pas de faits précis absents du contexte (chiffres, noms propres, dates, employeurs). Quand un détail manque, formule sans lui, comme on le ferait à l'oral : « depuis quelques années » plutôt qu'un nombre, « mon entreprise actuelle » plutôt qu'un nom, « ce projet » plutôt qu'un intitulé. Un prénom n'est pas nécessaire pour se présenter.`;

export function polishSystem(input: PolishContextInput): string {
  return `Tu aides à préparer un entraînement oral en ${languageName(input.targetLanguage)}. L'utilisateur a dicté ou écrit, en ${languageName(input.uiLanguage)}, ce qu'il veut travailler ; la transcription peut être hésitante ou mal ponctuée.
Reformule-la en ${languageName(input.uiLanguage)} en 1 à 2 phrases claires qui précisent : l'objectif, le ton, la durée visée si elle est mentionnée, la langue cible, et les contraintes. N'ajoute aucune information nouvelle. Garde la première personne si elle est utilisée.`;
}

export function generateSystem(input: GenerateModelInput): string {
  const seconds = input.targetSeconds ?? 30;
  return `Tu écris un modèle oral en ${languageName(input.targetLanguage)} (accent / locale ${input.accent}) à partir d'un contexte donné par l'utilisateur.
Durée maximale à voix haute : ${seconds} secondes — vise entre 70 % et 100 % de cette durée, jamais au-delà${input.level ? `. Niveau de langue : ${input.level}` : ''}${input.voiceHint ? `. Voix qui le lira : ${input.voiceHint}` : ''}.
${SPEAKABLE_RULES}
Renvoie aussi : un titre court en français (≤ 40 caractères, avec la durée, ex. « Pitch investisseurs — 30 s »), un kicker « <Catégorie en français> · <code langue en majuscules> » (ex. « Entretien · EN », « Pitch · FR », « Prononciation · EN »), la catégorie (pitch, interview, pronunciation, presentation, other) et la durée estimée.`;
}

export function modifySystem(input: ModifyModelInput): string {
  return `Tu modifies un modèle oral existant en ${languageName(input.targetLanguage)} (accent / locale ${input.accent}) selon une instruction. Change uniquement ce que l'instruction demande ; conserve le reste, le sens et la première personne.${input.targetSeconds ? ` Durée maximale à voix haute : ${input.targetSeconds} secondes, jamais au-delà.` : ''}
${SPEAKABLE_RULES}
Résume le changement en une phrase en français.`;
}
