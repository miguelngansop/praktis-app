import { useCallback, useEffect, useRef, useState } from 'react';

import { preparePlayback } from './session';

type SpeechRecognition = typeof import('expo-speech-recognition');

/**
 * Module natif chargé de façon optionnelle : absent d'Expo Go, il n'existe que dans un
 * development build. Sans lui, `available` est faux et l'écran propose la saisie clavier.
 */
const native: SpeechRecognition | null = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-speech-recognition') as SpeechRecognition;
  } catch {
    return null;
  }
})();

const useSpeechRecognitionEvent: SpeechRecognition['useSpeechRecognitionEvent'] = native
  ? native.useSpeechRecognitionEvent
  : () => {};

export interface Stt {
  isListening: boolean;
  /** Transcription cumulée (texte de départ + segments finaux + partiel courant). */
  transcript: string;
  permissionDenied: boolean;
  error: string | null;
  available: boolean;
  /**
   * Démarre une dictée. `seed` : texte déjà présent, que la dictée complète au lieu de
   * l'écraser (« Reprendre la dictée » après une saisie ou une reformulation).
   */
  start: (seed?: string) => Promise<boolean>;
  stop: () => void;
  reset: () => void;
}

/** Fusionne un texte final déjà acquis et un fragment partiel. */
export function mergeTranscript(finalText: string, partial: string): string {
  const a = finalText.trim();
  const b = partial.trim();
  if (!a) return b;
  if (!b) return a;
  return `${a} ${b}`;
}

/**
 * Dictée en cours : le module natif est global et diffuse ses événements à tous les écouteurs.
 * Sans propriétaire, l'écran Contexte (resté monté sous le Texte) recevait la dictée de la
 * feuille « Demander une modification » et remplaçait le contexte par la demande.
 */
interface Owner {
  /** Libère l'ancien propriétaire quand un autre écran prend la main. */
  release: () => void;
}
let activeOwner: Owner | null = null;

/** Transcription en direct via la reconnaissance vocale native. */
export function useStt(language: string): Stt {
  const [isListening, setListening] = useState(false);
  const [finalText, setFinalText] = useState('');
  const [partial, setPartial] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finalRef = useRef('');
  /** Une session native a été lancée par ce hook et n'a pas encore signalé sa fin. */
  const sessionRef = useRef(false);
  const ownerRef = useRef<Owner>({
    release: () => {
      sessionRef.current = false;
      setListening(false);
      setPartial('');
    },
  });

  const mine = () => activeOwner === ownerRef.current;

  useSpeechRecognitionEvent('start', () => {
    if (mine()) setListening(true);
  });
  useSpeechRecognitionEvent('end', () => {
    if (!mine()) return;
    sessionRef.current = false;
    setListening(false);
    setPartial('');
    // La reconnaissance laisse la session en mode « mesure », au volume de sortie très bas :
    // la prochaine écoute du modèle doit repartir à plein volume.
    void preparePlayback();
  });
  useSpeechRecognitionEvent('result', (ev) => {
    if (!mine()) return;
    const text = ev.results[0]?.transcript ?? '';
    if (ev.isFinal) {
      finalRef.current = mergeTranscript(finalRef.current, text);
      setFinalText(finalRef.current);
      setPartial('');
    } else {
      setPartial(text);
    }
  });
  useSpeechRecognitionEvent('error', (ev) => {
    if (!mine()) return;
    if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') setPermissionDenied(true);
    if (ev.error !== 'no-speech' && ev.error !== 'aborted') setError(ev.message || ev.error);
    sessionRef.current = false;
    setListening(false);
  });

  // Écran quitté en pleine dictée : le micro natif ne doit pas continuer à écouter dans le vide.
  useEffect(() => {
    const owner = ownerRef.current;
    return () => {
      if (activeOwner !== owner) return;
      activeOwner = null;
      if (!sessionRef.current) return;
      sessionRef.current = false;
      try {
        native?.ExpoSpeechRecognitionModule.abort();
      } catch {
        // Session déjà close côté natif : rien à interrompre.
      }
      void preparePlayback();
    };
  }, []);

  const start = useCallback(
    async (seed = '') => {
      setError(null);
      if (!native) return false;
      const perm = await native.ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        setPermissionDenied(true);
        return false;
      }
      const owner = ownerRef.current;
      if (activeOwner && activeOwner !== owner) activeOwner.release();
      activeOwner = owner;
      // La dictée part du texte existant : les nouveaux segments s'y ajoutent.
      finalRef.current = seed.trim();
      setFinalText(finalRef.current);
      setPartial('');
      sessionRef.current = true;
      native.ExpoSpeechRecognitionModule.start({
        lang: language,
        interimResults: true,
        continuous: true,
        maxAlternatives: 1,
      });
      return true;
    },
    [language],
  );

  const stop = useCallback(() => {
    // Seul l'écran qui a lancé la dictée peut l'arrêter.
    if (activeOwner === ownerRef.current) native?.ExpoSpeechRecognitionModule.stop();
  }, []);

  const reset = useCallback(() => {
    finalRef.current = '';
    setFinalText('');
    setPartial('');
    setError(null);
  }, []);

  return {
    isListening,
    transcript: mergeTranscript(finalText, partial),
    permissionDenied,
    error,
    available: native?.ExpoSpeechRecognitionModule.isRecognitionAvailable() ?? false,
    start,
    stop,
    reset,
  };
}
