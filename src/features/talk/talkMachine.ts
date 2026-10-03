/**
 * Machine d'état pure d'une conversation en direct : traduit les événements du canal de
 * données Realtime (et quelques événements locaux) en un état d'écran. Les noms d'événements
 * couvrent l'API GA (`response.output_audio_transcript.*`) et l'ancienne bêta
 * (`response.audio_transcript.*`).
 */
import { t } from '@/i18n';

export type TalkStatus = 'connecting' | 'live' | 'closing' | 'ended' | 'error';
/** Ce que fait le partenaire : il écoute, il réfléchit (réponse en cours de calcul), il parle. */
export type PartnerState = 'listening' | 'thinking' | 'speaking';
/**
 * Retour final après « Terminer » : demandé (on attend sa réponse), commencé (réponse créée),
 * dit (réponse terminée, il ne reste que l'audio à finir de jouer).
 */
export type FeedbackPhase = 'none' | 'requested' | 'started' | 'done';

export interface TalkItem {
  id: string;
  role: 'user' | 'partner';
  text: string;
  final: boolean;
}

export interface TalkState {
  status: TalkStatus;
  partner: PartnerState;
  /** La voix de l'utilisateur est détectée (VAD serveur). */
  userSpeaking: boolean;
  items: TalkItem[];
  /** Réponse de feedback demandée à la fin : on attend qu'elle soit dite avant de couper. */
  feedback: FeedbackPhase;
  /** Message déjà traduit, prêt à afficher. */
  error: string | null;
}

export const initialTalk: TalkState = {
  status: 'connecting',
  partner: 'listening',
  userSpeaking: false,
  items: [],
  feedback: 'none',
  error: null,
};

/** Événement du serveur (JSON du canal `oai-events`) ou local. */
export type TalkEvent =
  | { type: 'local.connected' }
  | { type: 'local.closing'; withFeedback: boolean }
  | { type: 'local.ended' }
  | { type: 'local.failed'; message: string }
  | { type: string; [key: string]: unknown };

function upsert(
  items: TalkItem[],
  id: string,
  role: TalkItem['role'],
  patch: (prev: TalkItem) => TalkItem,
): TalkItem[] {
  const i = items.findIndex((it) => it.id === id);
  if (i === -1) return [...items, patch({ id, role, text: '', final: false })];
  return items.map((it, j) => (j === i ? patch(it) : it));
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/**
 * Les erreurs Realtime n'arrêtent pas la session, sauf celles-ci : la plupart signalent une
 * requête ratée (annuler une réponse déjà finie, `response_cancel_not_active`…) et la
 * conversation continue. Si le serveur coupe vraiment, le transport le signale (`local.ended`).
 */
const FATAL_CODES = new Set(['session_expired', 'invalid_api_key', 'insufficient_quota']);
const FATAL_TYPES = new Set(['authentication_error']);

export function isFatalRealtimeError(error: unknown): boolean {
  const err = (error ?? {}) as { type?: unknown; code?: unknown };
  return FATAL_CODES.has(str(err.code)) || FATAL_TYPES.has(str(err.type));
}

const ended = (s: TalkState): TalkState => ({
  ...s,
  status: 'ended',
  partner: 'listening',
  userSpeaking: false,
});

export function reduceTalk(s: TalkState, e: TalkEvent): TalkState {
  if (s.status === 'ended' || s.status === 'error') {
    return e.type === 'local.failed' && s.status !== 'error'
      ? { ...s, status: 'error', error: e.message as string }
      : s;
  }
  switch (e.type) {
    case 'local.connected':
      return { ...s, status: 'live' };
    case 'local.closing':
      return e.withFeedback
        ? { ...s, status: 'closing', feedback: 'requested', partner: 'thinking' }
        : ended(s);
    case 'local.ended':
      return ended(s);
    case 'local.failed':
      return {
        ...s,
        status: 'error',
        error: str(e.message) || t('talk.errorGeneric'),
        userSpeaking: false,
      };
    case 'error': {
      // Jamais le message brut du serveur (anglais, technique) : un message à nous.
      if (!isFatalRealtimeError(e.error)) return s;
      const code = str((e.error as { code?: unknown } | undefined)?.code);
      return {
        ...s,
        status: 'error',
        error: code === 'session_expired' ? t('talk.errorExpired') : t('talk.errorGeneric'),
        partner: 'listening',
        userSpeaking: false,
      };
    }

    case 'input_audio_buffer.speech_started':
      // L'utilisateur prend la parole : s'il coupe le partenaire, ce dernier se tait.
      return { ...s, userSpeaking: true, partner: 'listening' };
    case 'input_audio_buffer.speech_stopped':
      return { ...s, userSpeaking: false };

    case 'conversation.item.input_audio_transcription.delta':
      return {
        ...s,
        items: upsert(s.items, str(e.item_id), 'user', (it) => ({
          ...it,
          text: it.text + str(e.delta),
        })),
      };
    case 'conversation.item.input_audio_transcription.completed':
      return {
        ...s,
        items: upsert(s.items, str(e.item_id), 'user', (it) => ({
          ...it,
          text: str(e.transcript).trim() || it.text,
          final: true,
        })),
      };

    case 'response.created':
      // Après « Terminer », la première réponse créée est le retour demandé.
      if (s.status === 'closing' && s.feedback === 'requested')
        return { ...s, feedback: 'started', partner: 'thinking' };
      return { ...s, partner: 'thinking' };
    case 'response.output_audio_transcript.delta':
    case 'response.audio_transcript.delta':
      return {
        ...s,
        partner: 'speaking',
        items: upsert(s.items, str(e.item_id), 'partner', (it) => ({
          ...it,
          text: it.text + str(e.delta),
        })),
      };
    case 'response.output_audio_transcript.done':
    case 'response.audio_transcript.done':
      return {
        ...s,
        items: upsert(s.items, str(e.item_id), 'partner', (it) => ({
          ...it,
          text: str(e.transcript) || it.text,
          final: true,
        })),
      };
    case 'output_audio_buffer.started':
      return { ...s, partner: 'speaking' };
    case 'output_audio_buffer.stopped':
    case 'output_audio_buffer.cleared':
      if (s.status === 'closing') {
        // Fin du retour dit à voix haute : la conversation se termine. Avant cela, c'est la
        // réplique coupée par « Terminer » qui s'arrête : on attend toujours le retour.
        return s.feedback === 'done' ? ended(s) : { ...s, partner: 'thinking' };
      }
      return { ...s, partner: 'listening' };
    case 'response.done':
      if (s.status === 'closing') {
        // Réponse annulée par « Terminer » : le retour arrive après.
        if (s.feedback !== 'started') return s;
        // Retour sans audio (ou échoué) : rien ne jouera, on termine. Sinon on attend la fin de l'audio.
        return s.partner === 'speaking'
          ? { ...s, feedback: 'done' }
          : ended({ ...s, feedback: 'done' });
      }
      return s.partner === 'thinking' ? { ...s, partner: 'listening' } : s;
    default:
      return s;
  }
}

/** Les lignes visibles : on cache les items vides (transcription pas encore arrivée). */
export function visibleItems(s: TalkState): TalkItem[] {
  return s.items.filter((it) => it.text.trim().length > 0);
}
