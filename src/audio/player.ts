import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useCallback } from 'react';

import { preparePlayback } from './session';
import { fileFor } from './storage';

export interface Player {
  playing: boolean;
  /** Position et durée en secondes. */
  position: number;
  duration: number;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  seekTo: (seconds: number) => Promise<void>;
  restart: () => void;
}

/** Lecteur d'une prise enregistrée (chemin relatif BD) ou d'une URI. */
export function usePlayer(relativePathOrUri: string | null): Player {
  const uri = relativePathOrUri
    ? relativePathOrUri.includes('://')
      ? relativePathOrUri
      : fileFor(relativePathOrUri).uri
    : null;
  const player = useAudioPlayer(uri ? { uri } : null);
  const status = useAudioPlayerStatus(player);

  const play = useCallback(() => {
    const atEnd =
      status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration - 0.05);
    // Session en lecture d'abord : après un enregistrement ou une dictée, la prise partait
    // sinon au volume réduit du mode « mesure ».
    void preparePlayback().then(async () => {
      if (atEnd) await player.seekTo(0);
      player.play();
    });
  }, [player, status.currentTime, status.didJustFinish, status.duration]);
  const pause = useCallback(() => player.pause(), [player]);
  const toggle = useCallback(
    () => (status.playing ? pause() : play()),
    [pause, play, status.playing],
  );
  const seekTo = useCallback((s: number) => player.seekTo(s), [player]);
  const restart = useCallback(() => {
    void preparePlayback().then(async () => {
      await player.seekTo(0);
      player.play();
    });
  }, [player]);

  return {
    playing: status.playing,
    position: status.currentTime,
    duration: status.duration,
    play,
    pause,
    toggle,
    seekTo,
    restart,
  };
}
