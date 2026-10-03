import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useMemo, useRef, useState } from 'react';

import { AiError, getTimingsClient, getTtsClient, type TtsInput } from '@/ai';
import {
  ensureTtsAudio,
  ensureTtsTimings,
  estimateDurationSec,
  estimateWordSpans,
  fileFor,
  preparePlayback,
  wordIndexAtSpans,
  wordIndexAtTime,
  type WordSpan,
} from '@/audio';
import type { Settings } from '@/db';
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
 * Mot courant relu sur le lecteur toutes les 50 ms : le statut d'expo-audio n'arrive que toutes
 * les 500 ms, trop peu pour suivre ~3 mots/s. Seul un changement de mot fait un rendu.
 */
const WORD_TICK_MS = 50;
/** Avance du surlignage sur le son (délai d'affichage), en secondes. */
const WORD_LOOKAHEAD_SEC = 0.05;

/**
 * Lecture d'un modèle avec la voix OpenAI (via le proxy) : l'audio est synthétisé au premier
 * play, mis en cache sur disque, puis lu avec expo-audio. Le mot courant suit les temps exacts
 * des mots (alignement demandé au proxy en parallèle de la lecture, puis gardé à côté du MP3) ;
 * en attendant, ou sans eux, une estimation (longueur des mots, pauses de ponctuation). Sans
 * audio (mode démo ou erreur), la lecture est simulée par estimation temporelle.
 */
/**
 * Entrée de synthèse d'un texte modèle — la même pour la lecture et la préparation en arrière-plan,
 * sinon la clé de cache diffère et la voix préparée ne servirait pas.
 */
export function modelTtsInput(
  text: string,
  settings: Pick<Settings, 'voice' | 'voiceCustom' | 'accent' | 'targetLanguage'>,
  accent: string = settings.accent,
  language: string = settings.targetLanguage,
): TtsInput {
  return {
    text,
    language: languageByCode(language).label.toLowerCase(),
    accent,
    voice: settings.voice,
    voiceHint: settings.voice === 'custom' ? (settings.voiceCustom ?? undefined) : undefined,
  };
}

/**
 * Prépare la voix d'un entraînement qui vient d'être créé, en arrière-plan : la synthèse peut
 * prendre plusieurs secondes (jusqu'à 9 s observées), et le premier « Écouter » de la séance
 * attendait tout ce temps. Même coût qu'une première écoute : la synthèse est faite une fois et
 * mise en cache, ses temps de mots aussi. Un échec est silencieux : la séance resynthétisera.
 */
export async function prefetchModelVoice(
  input: TtsInput,
  ctx: { deviceId: string },
): Promise<void> {
  try {
    const meta = { deviceId: ctx.deviceId, appVersion: appVersion() };
    const rel = await ensureTtsAudio(getTtsClient(meta), input);
    if (rel) await ensureTtsTimings(getTimingsClient(meta), input, rel);
  } catch (e) {
    log.handled(e, { where: 'tts.prefetch' });
  }
}

export function useModelPlayback(
  text: string,
  accentOverride?: string,
  languageOverride?: string,
): ModelPlayback {
  const { settings } = useSettings();
  const accent = accentOverride ?? settings.accent;
  const language = languageOverride ?? settings.targetLanguage;
  const voiceHint = settings.voice === 'custom' ? (settings.voiceCustom ?? undefined) : undefined;
  const [speed, setSpeed] = useState<Speed>(1);
  const [audioPath, setAudioPath] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [simulated, setSimulated] = useState(false);
  const [error, setError] = useState<AiError | Error | null>(null);

  const player = useAudioPlayer(audioPath ? { uri: fileFor(audioPath).uri } : null);
  const status = useAudioPlayerStatus(player);
  const pendingPlay = useRef(false);
  /** Entrée TTS de l'audio en cours : le désigne auprès du proxy pour l'alignement des mots. */
  const audioInput = useRef<TtsInput | null>(null);
  /** Temps exacts des mots de l'audio `path`, quand le proxy les a donnés. */
  const [timings, setTimings] = useState<{ path: string; spans: readonly WordSpan[] } | null>(null);
  /** Mot courant pendant la lecture réelle (horloge `WORD_TICK_MS`). */
  const [clockWord, setClockWord] = useState(-1);
  /** Synthèse en cours : bloque un second appui avant que `loading` ne soit rendu. */
  const synthesizing = useRef(false);

  // Ce que l'audio dit et comment : un autre texte, une autre voix, un autre accent ou une
  // autre langue rendent l'audio synthétisé (et le repli simulé) caducs.
  const audioKey = JSON.stringify([text, language, accent, settings.voice, voiceHint ?? null]);
  const audioKeyRef = useRef(audioKey);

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

  // Texte, voix, accent ou langue changés : on repart de zéro. Sans ça, l'ancien audio était
  // rejoué (réglages : l'extrait gardait l'ancienne voix ; texte modifié : l'ancien texte).
  useEffect(() => {
    if (audioKeyRef.current === audioKey) return;
    audioKeyRef.current = audioKey;
    pendingPlay.current = false;
    if (simTimer.current) clearInterval(simTimer.current);
    simTimer.current = null;
    setSimPlaying(false);
    setSimPos(0);
    setAudioPath(null);
    setSimulated(false);
    setError(null);
  }, [audioKey]);

  // Dès que le lecteur de l'audio demandé existe, on lance la lecture : AVPlayer démarre de
  // lui-même quand le fichier est prêt. On n'attend surtout pas `status.isLoaded` — le statut
  // n'est qu'une photo prise à la création, et le natif n'émet rien avant la première lecture.
  useEffect(() => {
    if (pendingPlay.current && audioPath) {
      pendingPlay.current = false;
      void preparePlayback().then(() => {
        player.setPlaybackRate(speed, 'high');
        player.play();
      });
    }
  }, [audioPath, player, speed]);

  // Temps exacts des mots : relus à côté du MP3, sinon demandés au proxy — en parallèle de la
  // lecture, jamais avant elle. Absents (proxy pas à jour, hors ligne, démo) : l'estimation reste.
  const deviceId = settings.deviceId;
  useEffect(() => {
    const input = audioInput.current;
    if (!audioPath || !input) return;
    let cancelled = false;
    const client = getTimingsClient({ deviceId, appVersion: appVersion() });
    ensureTtsTimings(client, input, audioPath)
      .then((found) => {
        if (!cancelled && found) setTimings({ path: audioPath, spans: found.words });
      })
      .catch((e: unknown) => log.handled(e, { where: 'tts.timings' }));
    return () => {
      cancelled = true;
    };
  }, [audioPath, deviceId]);

  const realPlaying = !!audioPath && status.playing;
  const playing = realPlaying || simPlaying;
  const durationSec = audioPath && status.duration > 0 ? status.duration / speed : estDuration;
  const positionSec = audioPath ? status.currentTime / speed : simPos;
  const progress = durationSec > 0 ? Math.min(1, positionSec / durationSec) : 0;
  const finished = audioPath
    ? status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration - 0.05)
    : simPos >= estDuration;

  // Temps des mots en secondes du média (indépendants de la vitesse) : exacts, sinon estimés sur
  // la durée réelle de l'audio.
  const exactSpans = timings && timings.path === audioPath ? timings.spans : null;
  const mediaDuration = audioPath && status.duration > 0 ? status.duration : 0;
  const spans = useMemo(
    () => exactSpans ?? (mediaDuration > 0 ? estimateWordSpans(text, mediaDuration) : null),
    [exactSpans, mediaDuration, text],
  );

  // Pendant la lecture réelle, le mot courant suit la position du lecteur (temps du média).
  useEffect(() => {
    if (!realPlaying || !spans) return;
    const tick = () => {
      const time = typeof player.currentTime === 'number' ? player.currentTime : 0;
      setClockWord(wordIndexAtSpans(spans, time + WORD_LOOKAHEAD_SEC));
    };
    tick();
    const id = setInterval(tick, WORD_TICK_MS);
    return () => {
      clearInterval(id);
      setClockWord(-1);
    };
  }, [realPlaying, spans, player]);

  let wordIndex = -1;
  if (audioPath) {
    if (realPlaying) wordIndex = clockWord;
    else if (finished)
      wordIndex = spans
        ? wordIndexAtSpans(spans, status.currentTime)
        : wordIndexAtTime(text, positionSec, durationSec);
  } else if (playing || finished) wordIndex = wordIndexAtTime(text, positionSec, durationSec);

  function ttsInput(): TtsInput {
    return modelTtsInput(text, settings, accent, language);
  }

  async function synthesize(input: TtsInput): Promise<string | null> {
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

  /** `fresh` : ignore l'audio et le repli déjà en place (Réessayer). */
  async function play(fresh = false) {
    if (loading || synthesizing.current) return;
    if (audioPath && !fresh) {
      // Relecture : la session a pu passer en mode « mesure » entre-temps (dictée d'une
      // modification) — sans ce rappel, la voix repartait presque inaudible.
      await preparePlayback();
      if (finished) await player.seekTo(0);
      player.setPlaybackRate(speed, 'high');
      player.play();
      return;
    }
    // Mode démo (pas d'audio, sans erreur) : la simulation est le bon comportement. Après une
    // erreur, en revanche, chaque nouvelle écoute retente la synthèse au lieu de rester muette.
    if (simulated && !error && !fresh) {
      startSim();
      return;
    }
    const key = audioKey;
    const input = ttsInput();
    synthesizing.current = true;
    const path = await synthesize(input).finally(() => {
      synthesizing.current = false;
    });
    // Texte ou voix changés pendant la synthèse : cet audio n'est plus le bon.
    if (audioKeyRef.current !== key) return;
    if (path) {
      setSimulated(false);
      pendingPlay.current = true;
      audioInput.current = input;
      // Les temps déjà chargés peuvent être ceux d'un ancien fichier au même chemin.
      setTimings(null);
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
      void preparePlayback()
        .then(() => player.seekTo(0))
        .then(() => player.play());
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
    void play(true);
  }

  const voiceName =
    settings.voice === 'custom'
      ? settings.voiceCustom?.trim()
        ? t('create.voiceCustomShort')
        : t('settings.voiceCustomDefault').toLowerCase()
      : t('create.voiceNamed', { name: t(`settings.voices.${settings.voice}`).toLowerCase() });

  return {
    playing,
    loading,
    simulated,
    error,
    wordIndex,
    progress,
    positionSec: Math.round(positionSec),
    durationSec: Math.round(durationSec),
    speed,
    voiceLabel: `${voiceName} · ${accentLabel(language, accent)}`,
    toggle,
    stop,
    restart,
    cycleSpeed,
    retry,
  };
}
