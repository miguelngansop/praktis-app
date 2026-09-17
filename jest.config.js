/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  setupFiles: ['<rootDir>/jest.setup.js'],
  resolver: 'react-native-worklets/jest/resolver',
  moduleNameMapper: {
    '^@/db$': '<rootDir>/src/test/mocks/db.ts',
    '^expo-router$': '<rootDir>/src/test/mocks/expo-router.tsx',
    '^@/(.*)$': '<rootDir>/src/$1',
    // Modules natifs sans implémentation JS en test.
    '^expo-audio$': '<rootDir>/src/test/mocks/expo-audio.ts',
    '^expo-audio/build/AudioModule$': '<rootDir>/src/test/mocks/expo-audio-module.ts',
    '^expo-crypto$': '<rootDir>/src/test/mocks/expo-crypto.ts',
    '^expo-speech-recognition$': '<rootDir>/src/test/mocks/expo-speech-recognition.ts',
    '^expo-notifications$': '<rootDir>/src/test/mocks/expo-notifications.ts',
    '^expo-file-system$': '<rootDir>/src/test/mocks/expo-file-system.ts',
    '^expo-sqlite$': '<rootDir>/src/test/mocks/expo-sqlite.ts',
    '^react-native-webrtc$': '<rootDir>/src/test/mocks/react-native-webrtc.ts',
  },
  testPathIgnorePatterns: ['/node_modules/', '/proxy/', '/dist/', '/design/'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|expo-router|@sentry/react-native|native-base|react-native-svg|phosphor-react-native|expo-speech-recognition|react-native-worklets|react-native-reanimated)',
  ],
};
