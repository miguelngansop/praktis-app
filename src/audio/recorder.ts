import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useCallback, useRef, useState } from 'react';

import { log } from '@/lib/log';

import { preparePlayback, prepareRecording } from './session';

export interface RecorderResult {
  /** URI temporaire du fichier (à déplacer via `storeTake`). */
  uri: string;
  durationMs: number;
}

/**
 * Issue d'un `start` : `denied` (permission refusée), `failed` (micro pris par un appel ou
 * une autre app, session audio refusée par le système…), sinon `started`.
 */
export type RecorderStart = 'started' | 'denied' | 'failed';

export interface Recorder {
  isRecording: boolean;
  /** Durée courante en ms. */
  durationMs: number;
  /** Niveau micro 0–1 (metering), 0 si indisponible. */
  level: number;
  /** `false` si la permission micro a été refusée. */
  permissionDenied: boolean;
  /** Ne lève jamais : un échec natif devient `failed`. */
  start: () => Promise<RecorderStart>;
  /** Ne lève jamais : `null` si la prise est perdue (interrompue, arrêt refusé par le natif). */
  stop: () => Promise<RecorderResult | null>;
  /** Arrêt d'urgence (app en arrière-plan) : jette la prise en cours. */
  cancel: () => Promise<void>;
}

/** dB (≈ −160…0) → 0–1. */
export function meteringToLevel(db: number | undefined): number {
  if (db == null || !Number.isFinite(db)) return 0;
  return Math.max(0, Math.min(1, (db + 50) / 50));
}

/**
 * Rend la session audio à la lecture. Un échec ici ne doit jamais coûter la prise : la
 * session sera reconfigurée au prochain enregistrement ou à la prochaine lecture.
 */
async function releaseAudioMode(): Promise<void> {
  // preparePlayback ne lève jamais : un échec est journalisé, la prise est sauve.
  await preparePlayback();
}

/** Enregistreur de prises : AAC/M4A mono, permission demandée au premier `start`. */
export function useRecorder(): Recorder {
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    numberOfChannels: 1,
    isMeteringEnabled: true,
  });
  const state = useAudioRecorderState(recorder, 100);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const startedAt = useRef<number | null>(null);

  const start = useCallback(async (): Promise<RecorderStart> => {
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setPermissionDenied(true);
        return 'denied';
      }
      // Micro occupé (appel en cours, autre app) : iOS refuse d'activer la session audio et
      // `prepareToRecordAsync` lève ; parfois `record()` ne démarre simplement pas.
      await prepareRecording();
      await recorder.prepareToRecordAsync();
      recorder.record();
      if (!recorder.isRecording) throw new Error('recorder did not start');
      startedAt.current = Date.now();
      return 'started';
    } catch (e) {
      log.handled(e, { where: 'recorder.start' });
      startedAt.current = null;
      await releaseAudioMode();
      return 'failed';
    }
  }, [recorder]);

  const stop = useCallback(async (): Promise<RecorderResult | null> => {
    const started = startedAt.current;
    startedAt.current = null;
    // Déjà arrêté par le système (appel entrant, coupure audio) : la prise est perdue.
    if (!recorder.isRecording) {
      await releaseAudioMode();
      return null;
    }
    try {
      await recorder.stop();
    } catch (e) {
      log.handled(e, { where: 'recorder.stop' });
      await releaseAudioMode();
      return null;
    }
    await releaseAudioMode();
    const durationMs = started ? Date.now() - started : Math.round(recorder.currentTime * 1000);
    const uri = recorder.uri;
    if (!uri) return null;
    return { uri, durationMs };
  }, [recorder]);

  const cancel = useCallback(async () => {
    startedAt.current = null;
    try {
      if (recorder.isRecording) await recorder.stop();
    } catch (e) {
      log.handled(e, { where: 'recorder.cancel' });
    }
    await releaseAudioMode();
  }, [recorder]);

  return {
    isRecording: state.isRecording,
    durationMs: state.durationMillis,
    level: meteringToLevel(state.metering),
    permissionDenied,
    start,
    stop,
    cancel,
  };
}
