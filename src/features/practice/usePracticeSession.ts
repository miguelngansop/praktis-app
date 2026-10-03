import { useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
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
  const navigation = useNavigation();
  const { flash } = useToast();
  const recorder = useRecorder();
  const { start: startRecorder, stop: stopRecorder, cancel: cancelRecorder } = recorder;

  const exercise = useLive(() => repos.exercises.get(exerciseId), [exerciseId]);
  const stats = useLive(() => repos.sessions.statsByExercise(exerciseId), [exerciseId]);

  // La session BD est ouverte (ou reprise) une seule fois par montage : `start` est idempotent.
  const [session] = useState(() =>
    exercise?.currentVersion ? repos.sessions.start(exerciseId) : null,
  );

  // Session reprise : son dernier enregistrement est celui qu'on peut écouter, reprendre ou terminer.
  const [state, dispatch] = useReducer(reduce, session, (s) => {
    const last = s?.takes.at(-1);
    return initialSession(last ? { durationMs: last.durationMs, audioPath: last.audioPath } : null);
  });

  // Ouvrir ou couper le micro prend quelques centaines de ms côté natif. Un second appui pendant
  // la bascule verrait un état intermédiaire : le deuxième « stop » trouverait le micro déjà
  // coupé (prise perdue) pendant que le premier ajoute la prise. La ref verrouille tout de suite,
  // sans attendre un rendu ; l'état met l'orbe en attente le temps de la bascule.
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  // Une prise est en cours côté micro. Lu par l'appui sur l'orbe plutôt que `state.phase` :
  // la ref change dans le même tour que l'ouverture du micro, le rendu peut arriver après.
  const recordingRef = useRef(false);

  const exclusive = useCallback(async (task: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await task();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  /**
   * Ouvre le micro et passe en prise ; sinon dit pourquoi (permission, micro pris par un appel
   * ou une autre app). Rien à interrompre dans la machine : elle n'est pas encore en prise.
   */
  const beginTake = useCallback(async () => {
    if (!session) return;
    const started = await startRecorder();
    if (started === 'denied') {
      flash(t('practice.micDenied'));
      return;
    }
    if (started === 'failed') {
      flash(t('practice.micBusy'));
      return;
    }
    // Partie en arrière-plan pendant l'ouverture du micro : on n'enregistre pas dans le vide.
    if (AppState.currentState === 'background') {
      await cancelRecorder();
      return;
    }
    recordingRef.current = true;
    dispatch({ type: 'REC_START' });
  }, [cancelRecorder, flash, session, startRecorder]);

  const keepRecordings = exercise?.keepRecordings ?? false;

  /** Arrête la prise et la garde ; si elle est perdue, on le dit et on revient au repos. */
  const endTake = useCallback(async () => {
    if (!session) return;
    recordingRef.current = false;
    const result = await stopRecorder();
    if (!result) {
      flash(t('practice.takeLost'));
      dispatch({ type: 'INTERRUPT' });
      return;
    }
    try {
      const index = (repos.sessions.get(session.id)?.completedReps ?? 0) + 1;
      let audioPath: string | null = null;
      if (keepRecordings) {
        try {
          audioPath = await storeTake(result.uri, session.id, index);
        } catch (e) {
          // Le fichier n'a pas pu être rangé : la prise compte quand même, sans réécoute.
          log.error(e, { where: 'storeTake' });
          audioPath = null;
        }
      }
      repos.sessions.addTake(session.id, { durationMs: result.durationMs, audioPath });
      dispatch({ type: 'REC_STOP', durationMs: result.durationMs, audioPath });
    } catch (e) {
      log.error(e, { where: 'practice.addTake' });
      flash(t('practice.takeLost'));
      dispatch({ type: 'INTERRUPT' });
    }
  }, [flash, keepRecordings, session, stopRecorder]);

  /** « Reprendre » : jette l'enregistrement (base + fichier) et relance le micro aussitôt. */
  const retake = useCallback(
    () =>
      exclusive(async () => {
        if (!session || state.phase === 'recording' || !state.take) return;
        try {
          const removed = repos.sessions.removeLastTake(session.id);
          if (removed?.audioPath) await purgeAudioFiles([removed.audioPath]);
        } catch (e) {
          log.error(e, { where: 'practice.retake' });
          flash(t('common.actionFailed'));
          return;
        }
        dispatch({ type: 'RETAKE' });
        await beginTake();
      }),
    [beginTake, exclusive, flash, session, state.phase, state.take],
  );

  const toggleRecording = useCallback(() => {
    void exclusive(() => (recordingRef.current ? endTake() : beginTake()));
  }, [beginTake, endTake, exclusive]);

  // App en arrière-plan pendant une prise : on jette la prise, la session reste reprenable (F-48).
  // Au démontage (fermeture en pleine prise), on rend aussi le micro et la session audio.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' && recordingRef.current) {
        recordingRef.current = false;
        void cancelRecorder();
        dispatch({ type: 'INTERRUPT' });
      }
    });
    return () => {
      sub.remove();
      if (recordingRef.current) {
        recordingRef.current = false;
        void cancelRecorder();
      }
    };
  }, [cancelRecorder]);

  const finish = useCallback(() => dispatch({ type: 'FINISH' }), []);
  const cancelRating = useCallback(() => dispatch({ type: 'RATE_CANCEL' }), []);
  const pickFeeling = useCallback(
    (f: Feeling) => dispatch({ type: 'PICK_FEELING', feeling: f }),
    [],
  );

  // Double appui sur « Enregistrer la session » : une seule écriture, un seul toast, une seule navigation.
  const savingRef = useRef(false);
  const save = useCallback(() => {
    if (!session || !state.feeling || state.phase !== 'rating' || savingRef.current) return;
    savingRef.current = true;
    try {
      repos.sessions.complete(session.id, state.feeling);
    } catch (e) {
      savingRef.current = false;
      log.error(e, { where: 'practice.save' });
      flash(t('practice.saveError'));
      return;
    }
    dispatch({ type: 'SAVE' });
    flash(t('practice.savedToast', { feeling: feelingLabel(state.feeling) }));
    // Séance lancée depuis le détail de cet entraînement : on y revient (il se met à jour)
    // au lieu d'empiler un second détail, que « Retour » ramenait sur lui-même.
    const nav = navigation.getState();
    const prev = nav && nav.index > 0 ? nav.routes[nav.index - 1] : undefined;
    const fromDetail =
      prev?.name === 'exercise/[exerciseId]' &&
      (prev.params as { exerciseId?: string } | undefined)?.exerciseId === exerciseId;
    if (fromDetail) router.back();
    else router.replace({ pathname: '/exercise/[exerciseId]', params: { exerciseId } });
  }, [exerciseId, flash, navigation, router, session, state.feeling, state.phase]);

  const archive = useCallback(async () => {
    if (recordingRef.current) {
      recordingRef.current = false;
      await cancelRecorder();
    }
    repos.exercises.archive(exerciseId);
    await resyncNotifications();
    flash(t('practice.archivedToast'));
    router.dismissAll();
  }, [cancelRecorder, exerciseId, flash, router]);

  return {
    exercise,
    stats,
    session,
    state,
    recorder,
    /** Micro en cours d'ouverture ou de fermeture : l'orbe et « Reprendre » attendent. */
    busy,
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
