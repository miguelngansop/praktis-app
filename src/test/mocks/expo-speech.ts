/* Mock Jest d'expo-speech : `speak` appelle onDone immédiatement. */
export const speak = jest.fn((_text: string, opts?: { onDone?: () => void }) => {
  opts?.onDone?.();
});
export const stop = jest.fn(async () => {});
export const getAvailableVoicesAsync = jest.fn(async () => [
  {
    identifier: 'com.apple.voice.compact.en-US.Samantha',
    name: 'Samantha',
    language: 'en-US',
    quality: 'Default',
  },
  {
    identifier: 'com.apple.voice.compact.en-GB.Daniel',
    name: 'Daniel',
    language: 'en-GB',
    quality: 'Default',
  },
  {
    identifier: 'com.apple.voice.compact.fr-FR.Thomas',
    name: 'Thomas',
    language: 'fr-FR',
    quality: 'Default',
  },
]);
export const VoiceQuality = { Default: 'Default', Enhanced: 'Enhanced' };
