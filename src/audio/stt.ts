import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useRef, useState } from 'react';

export interface Stt {
  isListening: boolean;
  /** Transcription cumulée (segments finaux + partiel courant). */
  transcript: string;
  permissionDenied: boolean;
  error: string | null;
  available: boolean;
  start: () => Promise<boolean>;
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

/** Transcription en direct via la reconnaissance vocale native. */
export function useStt(language: string): Stt {
  const [isListening, setListening] = useState(false);
  const [finalText, setFinalText] = useState('');
  const [partial, setPartial] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finalRef = useRef('');

  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('end', () => {
    setListening(false);
    setPartial('');
  });
  useSpeechRecognitionEvent('result', (ev) => {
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
    if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') setPermissionDenied(true);
    if (ev.error !== 'no-speech' && ev.error !== 'aborted') setError(ev.message || ev.error);
    setListening(false);
  });

  const start = useCallback(async () => {
    setError(null);
    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) {
      setPermissionDenied(true);
      return false;
    }
    ExpoSpeechRecognitionModule.start({
      lang: language,
      interimResults: true,
      continuous: true,
      maxAlternatives: 1,
    });
    return true;
  }, [language]);

  const stop = useCallback(() => ExpoSpeechRecognitionModule.stop(), []);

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
    available: ExpoSpeechRecognitionModule.isRecognitionAvailable(),
    start,
    stop,
    reset,
  };
}
