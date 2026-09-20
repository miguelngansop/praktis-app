/** Machine d'état pure d'une session de pratique (F-40 → F-48). */
import type { Feeling } from '@/db/schema';

export type Phase = 'idle' | 'listening' | 'recording' | 'rating' | 'done';

export interface TakeInfo {
  n: number;
  durationMs: number;
  audioPath: string | null;
}

export interface SessionState {
  phase: Phase;
  plannedReps: number;
  takes: TakeInfo[];
  feeling: Feeling | null;
}

export type SessionEvent =
  | { type: 'LISTEN_START' }
  | { type: 'LISTEN_END' }
  | { type: 'REC_START' }
  | { type: 'REC_STOP'; durationMs: number; audioPath: string | null }
  | { type: 'INTERRUPT' }
  /** « Reprendre » : la dernière prise est jetée, la répétition reste à faire. */
  | { type: 'DROP_LAST_TAKE' }
  | { type: 'FINISH' }
  | { type: 'RATE_CANCEL' }
  | { type: 'PICK_FEELING'; feeling: Feeling }
  | { type: 'SAVE' };

export function initialSession(plannedReps: number, takes: TakeInfo[] = []): SessionState {
  return {
    phase: takes.length >= plannedReps ? 'rating' : 'idle',
    plannedReps,
    takes,
    feeling: null,
  };
}

/** Numéro de la prochaine répétition (1..N). */
export function repIndex(s: SessionState): number {
  return Math.min(s.plannedReps, s.takes.length + 1);
}

export function allDone(s: SessionState): boolean {
  return s.takes.length >= s.plannedReps;
}

/** « Répétition i+1 » / « Terminer » visibles : au moins une prise, pas toutes, pas en cours. */
export function showContinue(s: SessionState): boolean {
  return (
    s.phase !== 'recording' &&
    s.takes.length > 0 &&
    !allDone(s) &&
    s.phase !== 'rating' &&
    s.phase !== 'done'
  );
}

/** « Noter la session » visible : toutes les prises faites, feuille de ressenti fermée. */
export function showRate(s: SessionState): boolean {
  return allDone(s) && s.phase === 'idle';
}

export function reduce(s: SessionState, e: SessionEvent): SessionState {
  switch (e.type) {
    case 'LISTEN_START':
      return s.phase === 'recording' || s.phase === 'done' ? s : { ...s, phase: 'listening' };
    case 'LISTEN_END':
      return s.phase === 'listening' ? { ...s, phase: allDone(s) ? 'rating' : 'idle' } : s;
    case 'REC_START':
      if (s.phase === 'recording' || s.phase === 'done' || allDone(s)) return s;
      return { ...s, phase: 'recording' };
    case 'REC_STOP': {
      if (s.phase !== 'recording') return s;
      const takes = [
        ...s.takes,
        { n: s.takes.length + 1, durationMs: e.durationMs, audioPath: e.audioPath },
      ];
      const next = { ...s, takes };
      return { ...next, phase: allDone(next) ? 'rating' : 'idle' };
    }
    case 'DROP_LAST_TAKE':
      if (s.phase === 'recording' || s.phase === 'done' || s.takes.length === 0) return s;
      return { ...s, takes: s.takes.slice(0, -1), phase: 'idle' };
    case 'INTERRUPT':
      // La prise en cours est perdue ; la session reste reprenable.
      return s.phase === 'recording' || s.phase === 'listening' ? { ...s, phase: 'idle' } : s;
    case 'FINISH':
      return s.phase === 'recording' || s.phase === 'done' ? s : { ...s, phase: 'rating' };
    case 'RATE_CANCEL':
      // Feuille de ressenti fermée sans choix : la session reste reprenable / notable.
      return s.phase === 'rating' ? { ...s, phase: 'idle', feeling: null } : s;
    case 'PICK_FEELING':
      return s.phase === 'rating' ? { ...s, feeling: e.feeling } : s;
    case 'SAVE':
      return s.phase === 'rating' && s.feeling ? { ...s, phase: 'done' } : s;
  }
}
