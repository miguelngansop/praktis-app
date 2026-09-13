import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';

const WORDS_PER_SECOND = 2.5;

export type VoiceGender = 'female' | 'male' | 'custom';

export interface TtsVoice {
  identifier: string;
  name: string;
  language: string;
  quality: string;
}

export interface SpeakOptions {
  language: string;
  voiceId?: string;
  /** 0,75 · 1 · 1,25 */
  rate?: number;
}

export interface Tts {
  speaking: boolean;
  /** Index du mot en cours (−1 avant le début). */
  wordIndex: number;
  /** Progression 0–1. */
  progress: number;
  speak: (text: string, opts: SpeakOptions) => void;
  stop: () => void;
}

/** Durée estimée d'un texte à voix haute, en secondes, à une vitesse donnée. */
export function estimateDurationSec(text: string, rate = 1): number {
  const words = countWords(text);
  return Math.max(1, Math.round(words / (WORDS_PER_SECOND * rate)));
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Index du mot contenant un caractère donné (pour `onBoundary`). */
export function wordIndexAtChar(text: string, charIndex: number): number {
  let idx = -1;
  let inWord = false;
  for (let i = 0; i <= charIndex && i < text.length; i++) {
    const ws = /\s/.test(text[i] ?? '');
    if (!ws && !inWord) idx += 1;
    inWord = !ws;
  }
  return Math.max(0, idx);
}

/** Noms de voix féminines/masculines courants d'iOS/Android, faute d'un champ « genre ». */
const FEMALE_HINTS =
  /samantha|karen|moira|tessa|fiona|ava|allison|susan|zoe|nicky|amélie|audrey|aurelie|marie|thomas(?!.*male)|monica|paulina|anna|petra|alice|federica|luciana|joana|kyoko|o-ren|ting-ting|tian-tian|siri.*female|female|femme|woman|girl/i;
const MALE_HINTS =
  /daniel|alex|fred|tom|aaron|arthur|oliver|rishi|gordon|thomas|nicolas|jorge|juan|diego|yannick|markus|luca|paolo|otoya|hattori|li-mu|male|homme|man\b|boy/i;

export function guessGender(v: TtsVoice): VoiceGender {
  const s = `${v.name} ${v.identifier}`;
  if (MALE_HINTS.test(s) && !/female/i.test(s)) return 'male';
  if (FEMALE_HINTS.test(s)) return 'female';
  return 'custom';
}

/** Voix disponibles pour une locale (« en-US ») ou une langue (« en »), les « Enhanced » d'abord. */
export async function listVoices(language: string): Promise<TtsVoice[]> {
  const all = await Speech.getAvailableVoicesAsync();
  const lang = language.toLowerCase().replace('_', '-');
  const short = lang.slice(0, 2);
  const matches = all.filter((v) => {
    const l = v.language.toLowerCase().replace('_', '-');
    return l === lang || l.startsWith(`${lang}-`);
  });
  const pool = matches.length
    ? matches
    : all.filter((v) => v.language.toLowerCase().startsWith(short));
  return pool
    .map((v) => ({
      identifier: v.identifier,
      name: v.name,
      language: v.language,
      quality: String(v.quality),
    }))
    .sort((a, b) =>
      a.quality === b.quality ? a.name.localeCompare(b.name) : a.quality === 'Enhanced' ? -1 : 1,
    );
}

/** Choisit une voix selon le genre demandé ; renvoie `undefined` pour laisser le système décider. */
export async function pickVoice(
  language: string,
  gender: VoiceGender,
): Promise<string | undefined> {
  const voices = await listVoices(language);
  if (!voices.length) return undefined;
  const byGender = voices.find((v) => guessGender(v) === gender);
  return (byGender ?? voices[0])?.identifier;
}

/** Hook TTS natif : lit un texte, expose le mot courant (onBoundary si dispo, sinon estimation temporelle). */
export function useTts(): Tts {
  const [speaking, setSpeaking] = useState(false);
  const [wordIndex, setWordIndex] = useState(-1);
  const [progress, setProgress] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const boundarySeen = useRef(false);

  const clear = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }, []);

  const stop = useCallback(() => {
    clear();
    void Speech.stop();
    setSpeaking(false);
  }, [clear]);

  const speak = useCallback(
    (text: string, opts: SpeakOptions) => {
      clear();
      void Speech.stop();
      const total = countWords(text);
      const rate = opts.rate ?? 1;
      const estMs = estimateDurationSec(text, rate) * 1000;
      const startedAt = Date.now();
      boundarySeen.current = false;
      setSpeaking(true);
      setWordIndex(-1);
      setProgress(0);

      // Repli temporel : avance le mot courant selon la durée estimée si aucun onBoundary n'arrive.
      timer.current = setInterval(() => {
        const elapsed = Date.now() - startedAt;
        const p = Math.min(1, elapsed / estMs);
        setProgress(p);
        if (!boundarySeen.current) setWordIndex(Math.min(total - 1, Math.floor(p * total)));
      }, 120);

      Speech.speak(text, {
        language: opts.language,
        voice: opts.voiceId,
        rate,
        onBoundary: (ev: { charIndex: number; charLength: number }) => {
          boundarySeen.current = true;
          setWordIndex(wordIndexAtChar(text, ev.charIndex));
        },
        onDone: () => {
          clear();
          setWordIndex(total - 1);
          setProgress(1);
          setSpeaking(false);
        },
        onStopped: () => {
          clear();
          setSpeaking(false);
        },
        onError: () => {
          clear();
          setSpeaking(false);
        },
      });
    },
    [clear],
  );

  useEffect(() => () => stop(), [stop]);

  return { speaking, wordIndex, progress, speak, stop };
}
