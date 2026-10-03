/** Contrat IA partagé entre l'app et le proxy (PRD §6). */

export interface PolishContextInput {
  /** Transcription brute ou saisie de l'utilisateur. */
  text: string;
  /** Langue de l'interface (le contexte est reformulé dans cette langue). */
  uiLanguage: string;
  /** Langue cible de l'entraînement (BCP-47 court, ex. « en »). */
  targetLanguage: string;
}
export interface PolishContextOutput {
  context: string;
}

export interface GenerateModelInput {
  context: string;
  targetLanguage: string;
  /** Locale de l'accent (ex. « en-US ») — orthographe et tournures. */
  accent: string;
  /** Niveau estimé (A2 … C1) ; optionnel. */
  level?: string;
  /** Durée visée en secondes ; défaut 30. */
  targetSeconds?: number;
  /** Description libre de la voix (utile au registre). */
  voiceHint?: string;
}
export interface GenerateModelOutput {
  title: string;
  /** « Pitch · EN » */
  kicker: string;
  kind: 'pitch' | 'interview' | 'pronunciation' | 'presentation' | 'other' | 'daily';
  text: string;
  estimatedSeconds: number;
}

export interface ModifyModelInput {
  text: string;
  instruction: string;
  targetLanguage: string;
  accent: string;
  targetSeconds?: number;
}
export interface ModifyModelOutput {
  text: string;
  estimatedSeconds: number;
  changeSummary: string;
}

export type AiErrorCode =
  | 'network'
  | 'timeout'
  | 'quota'
  | 'budget'
  | 'server'
  | 'invalid'
  | 'auth'
  /** Compte de test Clerk (`+clerk_test`) hors liste blanche de revue : l'IA lui est fermée. */
  | 'account';

export class AiError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    message?: string,
    /** Statut HTTP de la réponse du proxy, quand l'erreur en vient (décide du nouvel essai). */
    public readonly status?: number,
  ) {
    super(message ?? code);
    this.name = 'AiError';
  }
}

export interface AiClient {
  polishContext(input: PolishContextInput): Promise<PolishContextOutput>;
  generateModel(input: GenerateModelInput): Promise<GenerateModelOutput>;
  modifyModel(input: ModifyModelInput): Promise<ModifyModelOutput>;
}

/** Chips de modification proposées dans la maquette. */
export const MODIFY_CHIPS = [
  'Plus court',
  'Plus lent',
  'Plus formel',
  'Moins de jargon',
  'Ajouter une accroche',
] as const;
