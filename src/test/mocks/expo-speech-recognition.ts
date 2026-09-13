/* Mock Jest d'expo-speech-recognition. */
export const ExpoSpeechRecognitionModule = {
  start: jest.fn(),
  stop: jest.fn(),
  abort: jest.fn(),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  isRecognitionAvailable: () => true,
};
export const useSpeechRecognitionEvent = jest.fn();
