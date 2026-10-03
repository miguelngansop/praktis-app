import { act, renderHook, waitFor } from '@testing-library/react-native';

import { __setTimingsClient, __setTtsClient, type TimingsClient, type WordTimings } from '@/ai';
import { __files } from '@/audio/memoryFs.mock';

import { modelTtsInput, useModelPlayback } from './useModelPlayback';

jest.mock('expo-file-system', () => jest.requireActual('@/audio/memoryFs.mock'));
jest.mock('expo-crypto', () => ({
  ...jest.requireActual('expo-crypto'),
  digest: jest.requireActual('@/audio/memoryFs.mock').sha256Digest,
}));
// Lecteur pilotable : position lue par l'horloge des mots, statut renvoyé au rendu.
jest.mock('expo-audio', () => {
  const player = {
    currentTime: 0,
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(async () => {}),
    setPlaybackRate: jest.fn(),
  };
  const status = { playing: false, currentTime: 0, duration: 0, didJustFinish: false };
  return {
    __player: player,
    __status: status,
    setAudioModeAsync: jest.fn(async () => {}),
    useAudioPlayer: () => player,
    useAudioPlayerStatus: () => ({ ...status, isLoaded: true }),
  };
});

const audio = jest.requireMock('expo-audio') as {
  __player: { currentTime: number; play: jest.Mock };
  __status: { playing: boolean; currentTime: number; duration: number };
};

const TEXT = 'Hello, my name is Sam.';
const TIMINGS: WordTimings = {
  words: [
    [0.12, 0.5],
    [0.8, 0.95],
    [0.95, 1.2],
    [1.2, 1.32],
    [1.32, 1.7],
  ],
  duration: 2.1,
  matched: 5,
};

/** Le lecteur est à `t` secondes du média (le statut suit au prochain rendu). */
function seek(t: number, playing = true) {
  audio.__player.currentTime = t;
  Object.assign(audio.__status, { playing, currentTime: t, duration: 2.1 });
}

const tick = () => act(() => new Promise((r) => setTimeout(r, 80)));

describe('useModelPlayback : mot courant', () => {
  let align: jest.Mock<ReturnType<TimingsClient['align']>, Parameters<TimingsClient['align']>>;
  let release: (t: WordTimings | null) => void;

  beforeEach(() => {
    __files.clear();
    seek(0, false);
    audio.__player.play.mockClear();
    __setTtsClient({ synthesize: async () => new Uint8Array([73, 68, 51, 1]).buffer });
    align = jest.fn(
      (..._args: Parameters<TimingsClient['align']>) =>
        new Promise<WordTimings | null>((resolve) => (release = resolve)),
    );
    __setTimingsClient({ align });
  });
  afterEach(() => {
    __setTtsClient(null);
    __setTimingsClient(null);
  });

  async function startPlaying() {
    const hook = renderHook(() => useModelPlayback(TEXT));
    await act(async () => hook.result.current.toggle());
    await waitFor(() => expect(audio.__player.play).toHaveBeenCalled());
    return hook;
  }

  it('lance la lecture sans attendre l’alignement, puis suit les temps exacts', async () => {
    const { result, rerender } = await startPlaying();
    // La lecture a démarré alors que l'alignement est toujours en attente.
    expect(align).toHaveBeenCalledTimes(1);
    expect(align.mock.calls[0]![1]).toMatch(/^[0-9a-f]{64}$/);

    // En attendant : estimation (pause de virgule, longueur des mots) sur la durée réelle.
    seek(1.25);
    rerender({});
    await tick();
    expect(result.current.wordIndex).toBe(2);

    // Les temps exacts arrivent : « is » commence à 1,2 s.
    await act(async () => release(TIMINGS));
    await tick();
    expect(result.current.wordIndex).toBe(3);

    // Silence d'attaque : aucun mot.
    seek(0.02);
    rerender({});
    await tick();
    expect(result.current.wordIndex).toBe(-1);

    // Le silence après « Hello, » garde le mot surligné.
    seek(0.7);
    rerender({});
    await tick();
    expect(result.current.wordIndex).toBe(0);

    // En pause (pas finie) : plus de surlignage, comme avant.
    seek(1.0, false);
    rerender({});
    await tick();
    expect(result.current.wordIndex).toBe(-1);
  });

  it('sans alignement (proxy pas à jour) : l’estimation reste', async () => {
    const { result, rerender } = await startPlaying();
    await act(async () => release(null));
    seek(1.25);
    rerender({});
    await tick();
    expect(result.current.wordIndex).toBe(2);
    seek(2.05);
    rerender({});
    await tick();
    expect(result.current.wordIndex).toBe(4);
  });

  it('relit les temps gardés à côté du MP3 sans redemander au proxy', async () => {
    const first = await startPlaying();
    await act(async () => release(TIMINGS));
    first.unmount();
    seek(0, false);

    const { result, rerender } = await startPlaying();
    seek(1.25);
    rerender({});
    await tick();
    expect(result.current.wordIndex).toBe(3);
    expect(align).toHaveBeenCalledTimes(1);
  });
});

describe('modelTtsInput', () => {
  const settings = {
    voice: 'female' as const,
    voiceCustom: null,
    accent: 'us',
    targetLanguage: 'en',
  };
  it('donne la même entrée que la lecture, pour que la voix préparée serve en séance', () => {
    expect(modelTtsInput('Hello.', settings, 'gb')).toEqual({
      text: 'Hello.',
      language: 'anglais',
      accent: 'gb',
      voice: 'female',
      voiceHint: undefined,
    });
  });
  it('porte la consigne de voix personnalisée seulement en voix « custom »', () => {
    const custom = { ...settings, voice: 'custom' as const, voiceCustom: 'chaleureuse, posée' };
    expect(modelTtsInput('Hi.', custom).voiceHint).toBe('chaleureuse, posée');
    expect(modelTtsInput('Hi.', { ...settings, voiceCustom: 'x' }).voiceHint).toBeUndefined();
  });
});
