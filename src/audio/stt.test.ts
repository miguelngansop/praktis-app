import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import React from 'react';

import { act, renderHook } from '@/test/render';

import { useStt } from './stt';

type Listener = (ev: never) => void;

/** Le module natif diffuse chaque événement à tous les écouteurs montés, comme en vrai. */
const listeners = new Map<string, Set<Listener>>();
function emit(name: string, ev: unknown = {}) {
  listeners.get(name)?.forEach((l) => l(ev as never));
}

beforeEach(() => {
  listeners.clear();
  jest.clearAllMocks();
  (useSpeechRecognitionEvent as jest.Mock).mockImplementation((name: string, l: Listener) => {
    // Comme useEventListener : un abonnement par hook monté, qui appelle le dernier rendu.
    const latest = React.useRef(l);
    latest.current = l;
    React.useEffect(() => {
      const set = listeners.get(name) ?? new Set<Listener>();
      listeners.set(name, set);
      const fn: Listener = (ev) => latest.current(ev);
      set.add(fn);
      return () => {
        set.delete(fn);
      };
    }, [name]);
  });
});

describe('useStt', () => {
  it('complète le texte de départ au lieu de l’écraser', async () => {
    const { result } = renderHook(() => useStt('fr-FR'));
    await act(async () => {
      await result.current.start('Déjà écrit.');
    });
    act(() => {
      emit('start');
      emit('result', { isFinal: true, results: [{ transcript: 'Et dicté.' }] });
    });
    expect(result.current.transcript).toBe('Déjà écrit. Et dicté.');
  });

  it('seul l’écran qui dicte reçoit la dictée, et elle s’interrompt s’il disparaît', async () => {
    const below = renderHook(() => useStt('fr-FR'));
    const sheet = renderHook(() => useStt('fr-FR'));
    await act(async () => {
      await sheet.result.current.start();
    });
    act(() => {
      emit('start');
      emit('result', { isFinal: true, results: [{ transcript: 'Plus court' }] });
    });
    expect(sheet.result.current.transcript).toBe('Plus court');
    expect(sheet.result.current.isListening).toBe(true);
    expect(below.result.current.transcript).toBe('');
    expect(below.result.current.isListening).toBe(false);

    // L'écran du dessous ne peut pas arrêter la dictée d'un autre.
    below.result.current.stop();
    expect(ExpoSpeechRecognitionModule.stop).not.toHaveBeenCalled();

    sheet.unmount();
    expect(ExpoSpeechRecognitionModule.abort).toHaveBeenCalledTimes(1);
    below.unmount();
    expect(ExpoSpeechRecognitionModule.abort).toHaveBeenCalledTimes(1);
  });
});
