import type { AiClient, GenerateModelOutput } from './types';

/** Textes de la maquette, réutilisés pour le mode démo et les tests. */
export const MOCK = {
  contextPolished:
    'Pitch de 30 secondes présentant Praktis à un investisseur : ton confiant, français courant, sans jargon technique, en terminant sur une preuve de traction.',
  modelV1:
    "Bonjour, je suis Miguel. Praktis transforme n'importe quel objectif dit à voix haute en séance d'entraînement vocal : l'IA te répond en audio, et tu répètes jusqu'à ce que ce soit naturel. Trois cents personnes testent déjà la bêta.",
  modelV2:
    "Bonjour, je suis Miguel. Avec Praktis, tu dis ton objectif à voix haute et l'IA t'écrit un texte à écouter et à répéter jusqu'à ce qu'il devienne naturel. Trois cents bêta-testeurs, en six semaines.",
  modelEn:
    "Hi, I'm Miguel. Praktis turns any goal you say out loud into a voice workout: the AI answers in audio, and you repeat until it sounds natural. Three hundred people are already testing the beta.",
};

const WORDS_PER_SECOND = 2.5;

export function estimateSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(5, Math.round(words / WORDS_PER_SECOND));
}

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function kindFor(context: string): GenerateModelOutput['kind'] {
  const c = context.toLowerCase();
  if (/pitch|investisseur|investor/.test(c)) return 'pitch';
  if (/entretien|interview|parlez-moi/.test(c)) return 'interview';
  if (/prononc|pronunc|son |\/.+\//.test(c)) return 'pronunciation';
  if (/présent|present|démo|demo/.test(c)) return 'presentation';
  return 'other';
}

const KIND_LABEL: Record<GenerateModelOutput['kind'], string> = {
  pitch: 'Pitch',
  interview: 'Entretien',
  pronunciation: 'Prononciation',
  daily: 'Quotidien',
  presentation: 'Présentation',
  other: 'Oral',
};

/** Client IA simulé : réponses déterministes en < 800 ms, sans réseau. */
export function createMockAiClient(latencyMs = 600): AiClient {
  return {
    async polishContext({ text }) {
      await delay(latencyMs);
      return { context: text.trim().length > 0 ? MOCK.contextPolished : '' };
    },
    async generateModel({ context, targetLanguage }) {
      await delay(latencyMs + 300);
      const kind = kindFor(context);
      const text = targetLanguage.startsWith('fr') ? MOCK.modelV1 : MOCK.modelEn;
      return {
        title: kind === 'pitch' ? 'Pitch investisseurs — 30 s' : 'Nouvel entraînement — 30 s',
        kicker: `${KIND_LABEL[kind]} · ${targetLanguage.slice(0, 2).toUpperCase()}`,
        kind,
        text,
        estimatedSeconds: estimateSeconds(text),
      };
    },
    async modifyModel({ text, instruction, targetLanguage }) {
      await delay(latencyMs + 500);
      const next = targetLanguage.startsWith('fr')
        ? MOCK.modelV2
        : `${text.split('. ').slice(0, 2).join('. ')}.`;
      return { text: next, estimatedSeconds: estimateSeconds(next), changeSummary: instruction };
    },
  };
}
