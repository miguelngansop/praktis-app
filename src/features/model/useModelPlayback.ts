import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';

import { AiError, getTtsClient, type TtsInput } from '@/ai';
import { ensureTtsAudio, estimateDurationSec, fileFor, wordIndexAtTime } from '@/audio';
import { useSettings } from '@/features/settings/useSettings';
import { t } from '@/i18n';
import { accentLabel, languageByCode } from '@/lib/languages';
import { log } from '@/lib/log';
import { appVersion } from '@/lib/version';

export const SPEEDS = [0.75, 1, 1.25] as const;
export type Speed = (typeof SPEEDS)[number];

export interface ModelPlayback {
  playing: boolean;
  /** Audio en cours de synthèse / téléchargement. */
  loading: boolean;
  /** Aucun audio disponible (mode démo ou erreur) : la lecture est simulée, sans son. */
  simulated: boolean;
  error: AiError | Error | null;
  wordIndex: number;
  /** 0–1 */
  progress: number;
  positionSec: number;
  durationSec: number;
  speed: Speed;
  voiceLabel: string;
  toggle: () => void;
  stop: () => void;
  restart: () => void;
  cycleSpeed: () => void;
  retry: () => void;
}

const SIM_TICK_MS = 100;

/**
 * Lecture d'un modèle avec la voix OpenAI (via le proxy) : l'audio est synthétisé au premier
 * play, mis en cache sur disque, puis lu avec expo-audio ; le mot courant est déduit de la
 * position. Sans audio (mode démo ou erreur), la lecture est simulée par estimation temporelle.
 */
export function useModelPlayback(
  text: string,
  accentOverride?: string,
  languageOverride?: string,
): ModelPlayback {
  const { settings } = useSettings();
  const accent = accentOverride ?? settings.accent;
  const language = languageOverride ?? settings.targetLanguage;
  const [speed, setSpeed] = useState<Speed>(1);
  const [audioPath, setAudioPath] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [simulated, setSimulated] = useState(false);
  const [error, setError] = useState<AiError | Error | null>(null);

  const player = useAudioPlayer(audioPath ? { uri: fileFor(audioPath).uri } : null);
  const status = useAudioPlayerStatus(player);
  const pendingPlay = useRef(false);

  // Simulation (mode démo) : position avancée par minuterie.
  const [simPos, setSimPos] = useState(0);
  const [simPlaying, setSimPlaying] = useState(false);
  const simTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const estDuration = estimateDurationSec(text, speed);

  function stopSim() {
    if (simTimer.current) clearInterval(simTimer.current);
    simTimer.current = null;
    setSimPlaying(false);
  }

  function startSim() {
    stopSim();
    setSimPos(0);
    setSimPlaying(true);
    const started = Date.now();
    simTimer.current = setInterval(() => {
      const pos = (Date.now() - started) / 1000;
      if (pos >= estDuration) {
        setSimPos(estDuration);
        stopSim();
      } else setSimPos(pos);
    }, SIM_TICK_MS);
  }

  useEffect(
    () => () => {
      if (simTimer.current) clearInterval(simTimer.current);
    },
    [],
  );

  // Dès que le lecteur de l'audio demandé existe, on lance la lecture : AVPlayer démarre de
  // lui-même quand le fichier est prêt. On n'attend surtout pas `status.isLoaded` — le statut
  // n'est qu'une photo prise à la création, et le natif n'émet rien avant la première lecture.
  useEffect(() => {
    if (pendingPlay.current && audioPath) {
      pendingPlay.current = false;
      void setAudioModeAsync({ playsInSilentMode: true });
      player.setPlaybackRate(speed, 'high');
      player.play();
    }
  }, [audioPath, player, speed]);

  const realPlaying = !!audioPath && status.playing;
  const playing = realPlaying || simPlaying;
  const durationSec = audioPath && status.duration > 0 ? status.duration / speed : estDuration;
  const positionSec = audioPath ? status.currentTime / speed : simPos;
  const progress = durationSec > 0 ? Math.min(1, positionSec / durationSec) : 0;
  const finished = audioPath
    ? status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration - 0.05)
    : simPos >= estDuration;

  async function synthesize(): Promise<string | null> {
    const input: TtsInput = {
      text,
      language: languageByCode(language).label.toLowerCase(),
      accent,
      voice: settings.voice,
      voiceHint: settings.voice === 'custom' ? (settings.voiceCustom ?? undefined) : undefined,
    };
    setLoading(true);
    setError(null);
    try {
      const client = getTtsClient({ deviceId: settings.deviceId, appVersion: appVersion() });
      return await ensureTtsAudio(client, input);
    } catch (e) {
      (e instanceof AiError ? log.handled : log.error)(e, { where: 'tts' });
      setError(e as Error);
      return null;
    } finally {
      setLoading(false);
    }
  }

  function stop() {
    pendingPlay.current = false;
    if (audioPath) player.pause();
    stopSim();
  }

  async function play() {
    if (loading) return;
    if (audioPath) {
      if (finished) await player.seekTo(0);
      player.setPlaybackRate(speed, 'high');
      player.play();
      return;
    }
    if (simulated) {
      startSim();
      return;
    }
    const path = await synthesize();
    if (path) {
      pendingPlay.current = true;
      setAudioPath(path);
    } else {
      setSimulated(true);
      startSim();
    }
  }

  function toggle() {
    if (playing) stop();
    else void play();
  }

  function restart() {
    if (audioPath) {
      void player.seekTo(0).then(() => player.play());
    } else void play();
  }

  function cycleSpeed() {
    stop();
    setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length]!);
  }

  function retry() {
    stop();
    setSimulated(false);
    setAudioPath(null);
    void play();
  }

  const voiceName =
    settings.voice === 'custom'
      ? settings.voiceCustom?.trim()
        ? 'voix perso'
        : t('settings.voiceCustomDefault').toLowerCase()
      : `voix ${t(`settings.voices.${settings.voice}`).toLowerCase()}`;

  return {
    playing,
    loading,
    simulated,
    error,
    wordIndex: playing || finished ? wordIndexAtTime(text, positionSec, durationSec) : -1,
    progress,
    positionSec: Math.round(positionSec),
    durationSec: Math.round(durationSec),
    speed,
    voiceLabel: `${voiceName} · ${accentLabel(settings.targetLanguage, accent)}`,
    toggle,
    stop,
    restart,
    cycleSpeed,
    retry,
  };
}
