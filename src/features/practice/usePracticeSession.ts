import { useRouter } from 'expo-router';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { AppState } from 'react-native';

import { purgeAudioFiles, storeTake, useRecorder } from '@/audio';
import { repos, useLive, type Feeling } from '@/db';
import { resyncNotifications } from '@/features/notifications';
import { feelingLabel, t } from '@/i18n';
import { log } from '@/lib/log';
import { useToast } from '@/ui';

import { initialSession, reduce } from './sessionMachine';

/** Orchestration d'une session : BD (session/prises), enregistreur, machine d'état, interruptions. */
export function usePracticeSession(exerciseId: string) {
  const router = useRouter();
  const { flash } = useToast();
  const recorder = useRecorder();

  const exercise = useLive(() => repos.exercises.get(exerciseId), [exerciseId]);
  const stats = useLive(() => repos.sessions.statsByExercise(exerciseId), [exerciseId]);

  // La session BD est ouverte (ou reprise) une seule fois par montage : `start` est idempotent.
  const [session] = useState(() =>
    exercise?.currentVersion ? repos.sessions.start(exerciseId) : null,
  );

  const [state, dispatch] = useReducer(reduce, session, (s) =>
    initialSession(
      s?.plannedReps ?? exercise?.repsPerSession ?? 5,
      s?.takes.map((tk) => ({
        n: tk.indexInSession,
        durationMs: tk.durationMs,
        audioPath: tk.audioPath,
      })) ?? [],
    ),
  );

  const startRecording = useCallback(async () => {
    if (!session) return;
    const ok = await recorder.start();
    if (!ok) {
      flash(t('create.micDenied'));
      return;
    }
    dispatch({ type: 'REC_START' });
  }, [flash, recorder, session]);

  const stopRecording = useCallback(async () => {
    if (!session || !exercise) return;
    const result = await recorder.stop();
    if (!result) {
      dispatch({ type: 'INTERRUPT' });
      return;
    }
    const index = state.takes.length + 1;
    let audioPath: string | null = null;
    if (exercise.keepRecordings) {
      try {
        audioPath = await storeTake(result.uri, session.id, index);
      } catch (e) {
        log.error(e, { where: 'storeTake' });
        audioPath = null;
      }
    }
    repos.sessions.addTake(session.id, { durationMs: result.durationMs, audioPath });
    dispatch({ type: 'REC_STOP', durationMs: result.durationMs, audioPath });
  }, [exercise, recorder, session, state.takes.length]);

  /** « Reprendre » : jette la dernière prise (base + fichier) et relance le micro aussitôt. */
  const retake = useCallback(async () => {
    if (!session || state.phase === 'recording' || state.takes.length === 0) return;
    const removed = repos.sessions.removeLastTake(session.id);
    if (removed?.audioPath) await purgeAudioFiles([removed.audioPath]);
    dispatch({ type: 'DROP_LAST_TAKE' });
    await startRecording();
  }, [session, startRecording, state.phase, state.takes.length]);

  const toggleRecording = useCallback(() => {
    if (state.phase === 'recording') void stopRecording();
    else void startRecording();
  }, [startRecording, state.phase, stopRecording]);

  // App en arrière-plan pendant une prise : on jette la prise, la session reste reprenable (F-48).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' && recorder.isRecording) {
        void recorder.cancel();
        dispatch({ type: 'INTERRUPT' });
      }
    });
    return () => sub.remove();
  }, [recorder]);

  const finish = useCallback(() => dispatch({ type: 'FINISH' }), []);
  const cancelRating = useCallback(() => dispatch({ type: 'RATE_CANCEL' }), []);
  const pickFeeling = useCallback(
    (f: Feeling) => dispatch({ type: 'PICK_FEELING', feeling: f }),
    [],
  );

  const save = useCallback(() => {
    if (!session || !state.feeling) return;
    repos.sessions.complete(session.id, state.feeling);
    dispatch({ type: 'SAVE' });
    flash(t('practice.savedToast', { feeling: feelingLabel(state.feeling) }));
    router.replace({ pathname: '/exercise/[exerciseId]', params: { exerciseId } });
  }, [exerciseId, flash, router, session, state.feeling]);

  const archive = useCallback(async () => {
    if (recorder.isRecording) await recorder.cancel();
    repos.exercises.archive(exerciseId);
    await resyncNotifications();
    flash(t('practice.archivedToast'));
    router.dismissAll();
  }, [exerciseId, flash, recorder, router]);

  return {
    exercise,
    stats,
    session,
    state,
    recorder,
    toggleRecording,
    retake,
    finish,
    cancelRating,
    pickFeeling,
    save,
    archive,
    dispatch,
  };
}
