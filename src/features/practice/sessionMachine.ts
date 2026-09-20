/** Machine d'état pure d'une session de pratique (F-40 → F-48). */
import type { Feeling } from '@/db/schema';

export type Phase = 'idle' | 'listening' | 'recording' | 'rating' | 'done';

export interface TakeInfo {
  durationMs: number;
  audioPath: string | null;
}

/**
 * Une session, c'est un seul enregistrement : on enregistre, on s'écoute, puis on termine
 * si c'est bon — ou on reprend, et l'enregistrement précédent est jeté.
 */
export interface SessionState {
  phase: Phase;
  take: TakeInfo | null;
  feeling: Feeling | null;
}

export type SessionEvent =
  | { type: 'LISTEN_START' }
  | { type: 'LISTEN_END' }
  | { type: 'REC_START' }
  | { type: 'REC_STOP'; durationMs: number; audioPath: string | null }
  | { type: 'INTERRUPT' }
  /** « Reprendre » : l'enregistrement est jeté, on repart de zéro. */
  | { type: 'RETAKE' }
  | { type: 'FINISH' }
  | { type: 'RATE_CANCEL' }
  | { type: 'PICK_FEELING'; feeling: Feeling }
  | { type: 'SAVE' };

export function initialSession(take: TakeInfo | null = null): SessionState {
  return { phase: 'idle', take, feeling: null };
}

/** « Terminer » possible : un enregistrement existe, rien n'est en cours. */
export function canFinish(s: SessionState): boolean {
  return s.take !== null && s.phase !== 'recording' && s.phase !== 'rating' && s.phase !== 'done';
}

export function reduce(s: SessionState, e: SessionEvent): SessionState {
  switch (e.type) {
    case 'LISTEN_START':
      return s.phase === 'recording' || s.phase === 'done' ? s : { ...s, phase: 'listening' };
    case 'LISTEN_END':
      return s.phase === 'listening' ? { ...s, phase: 'idle' } : s;
    case 'REC_START':
      // Un enregistrement existe déjà : il faut passer par « Reprendre ».
      if (s.phase === 'recording' || s.phase === 'done' || s.take) return s;
      return { ...s, phase: 'recording' };
    case 'REC_STOP':
      if (s.phase !== 'recording') return s;
      return { ...s, take: { durationMs: e.durationMs, audioPath: e.audioPath }, phase: 'idle' };
    case 'RETAKE':
      if (s.phase === 'recording' || s.phase === 'done' || !s.take) return s;
      return { ...s, take: null, phase: 'idle' };
    case 'INTERRUPT':
      // L'enregistrement en cours est perdu ; la session reste reprenable.
      return s.phase === 'recording' || s.phase === 'listening' ? { ...s, phase: 'idle' } : s;
    case 'FINISH':
      return canFinish(s) ? { ...s, phase: 'rating' } : s;
    case 'RATE_CANCEL':
      // Feuille de ressenti fermée sans choix : on peut encore s'écouter, reprendre ou terminer.
      return s.phase === 'rating' ? { ...s, phase: 'idle', feeling: null } : s;
    case 'PICK_FEELING':
      return s.phase === 'rating' ? { ...s, feeling: e.feeling } : s;
    case 'SAVE':
      return s.phase === 'rating' && s.feeling ? { ...s, phase: 'done' } : s;
  }
}
