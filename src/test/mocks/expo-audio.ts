/* Mock Jest d'expo-audio : recorder/player inertes, permissions accordées. */
export const RecordingPresets = { HIGH_QUALITY: {}, LOW_QUALITY: {} };
export const requestRecordingPermissionsAsync = jest.fn(async () => ({
  granted: true,
  status: 'granted',
}));
export const setAudioModeAsync = jest.fn(async () => {});

const recorder = {
  isRecording: false,
  currentTime: 0,
  uri: 'file:///tmp/take.m4a',
  record: jest.fn(function (this: { isRecording: boolean }) {
    this.isRecording = true;
  }),
  stop: jest.fn(async function (this: { isRecording: boolean }) {
    this.isRecording = false;
  }),
  prepareToRecordAsync: jest.fn(async () => {}),
  getStatus: () => ({
    isRecording: recorder.isRecording,
    durationMillis: 0,
    canRecord: true,
    mediaServicesDidReset: false,
    url: null,
  }),
};
export const useAudioRecorder = () => recorder;
export const useAudioRecorderState = () => ({
  isRecording: recorder.isRecording,
  durationMillis: 0,
  metering: -30,
  canRecord: true,
  mediaServicesDidReset: false,
  url: null,
});

const player = {
  play: jest.fn(),
  pause: jest.fn(),
  seekTo: jest.fn(async () => {}),
  remove: jest.fn(),
  replace: jest.fn(),
};
export const useAudioPlayer = () => player;
export const createAudioPlayer = () => ({
  ...player,
  addListener: () => ({ remove() {} }),
});
export const useAudioPlayerStatus = () => ({
  playing: false,
  currentTime: 0,
  duration: 27,
  didJustFinish: false,
  isLoaded: true,
});
