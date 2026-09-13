import { useCallback, useEffect, useState } from 'react';

import { estimateDurationSec, pickVoice, useTts } from '@/audio';
import { useSettings } from '@/features/settings/useSettings';
import { t } from '@/i18n';
import { accentLabel } from '@/lib/languages';

export const SPEEDS = [0.75, 1, 1.25] as const;
export type Speed = (typeof SPEEDS)[number];

export interface ModelPlayback {
  playing: boolean;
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
}

/** Lecture TTS d'un modèle avec mot courant, vitesse et voix issues des réglages. */
export function useModelPlayback(text: string, accentOverride?: string): ModelPlayback {
  const { settings } = useSettings();
  const tts = useTts();
  const [speed, setSpeed] = useState<Speed>(1);
  const [voiceId, setVoiceId] = useState<string | undefined>(undefined);
  const accent = accentOverride ?? settings.accent;

  useEffect(() => {
    let alive = true;
    void pickVoice(accent, settings.voice).then((id) => {
      if (alive) setVoiceId(id);
    });
    return () => {
      alive = false;
    };
  }, [accent, settings.voice]);

  const durationSec = estimateDurationSec(text, speed);

  const play = useCallback(
    () => tts.speak(text, { language: accent, voiceId, rate: speed }),
    [accent, speed, text, tts, voiceId],
  );
  const toggle = useCallback(() => (tts.speaking ? tts.stop() : play()), [play, tts]);
  const restart = useCallback(() => {
    tts.stop();
    play();
  }, [play, tts]);
  const cycleSpeed = useCallback(() => {
    tts.stop();
    setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length]!);
  }, [tts]);

  const voiceName =
    settings.voice === 'custom'
      ? settings.voiceCustom?.trim()
        ? 'voix perso'
        : t('settings.voiceCustomDefault').toLowerCase()
      : `voix ${t(`settings.voices.${settings.voice}`).toLowerCase()}`;

  return {
    playing: tts.speaking,
    wordIndex: tts.wordIndex,
    progress: tts.progress,
    positionSec: Math.round(tts.progress * durationSec),
    durationSec,
    speed,
    voiceLabel: `${voiceName} · ${accentLabel(settings.targetLanguage, accent)}`,
    toggle,
    stop: tts.stop,
    restart,
    cycleSpeed,
  };
}
