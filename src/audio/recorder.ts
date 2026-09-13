import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useCallback, useRef, useState } from 'react';

export interface RecorderResult {
  /** URI temporaire du fichier (à déplacer via `storeTake`). */
  uri: string;
  durationMs: number;
}

export interface Recorder {
  isRecording: boolean;
  /** Durée courante en ms. */
  durationMs: number;
  /** Niveau micro 0–1 (metering), 0 si indisponible. */
  level: number;
  /** `false` si la permission micro a été refusée. */
  permissionDenied: boolean;
  start: () => Promise<boolean>;
  stop: () => Promise<RecorderResult | null>;
  /** Arrêt d'urgence (app en arrière-plan) : jette la prise en cours. */
  cancel: () => Promise<void>;
}

/** dB (≈ −160…0) → 0–1. */
export function meteringToLevel(db: number | undefined): number {
  if (db == null || !Number.isFinite(db)) return 0;
  return Math.max(0, Math.min(1, (db + 50) / 50));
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

  const start = useCallback(async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setPermissionDenied(true);
      return false;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    startedAt.current = Date.now();
    return true;
  }, [recorder]);

  const stop = useCallback(async () => {
    if (!recorder.isRecording) return null;
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    const durationMs = startedAt.current
      ? Date.now() - startedAt.current
      : Math.round(recorder.currentTime * 1000);
    startedAt.current = null;
    const uri = recorder.uri;
    if (!uri) return null;
    return { uri, durationMs };
  }, [recorder]);

  const cancel = useCallback(async () => {
    if (recorder.isRecording) await recorder.stop();
    startedAt.current = null;
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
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
