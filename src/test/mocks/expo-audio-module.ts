/* Mock Jest du module natif expo-audio (import profond) : flux micro inerte. */
class AudioStream {
  id = 'stream';
  sampleRate = 24_000;
  channels = 1;
  isStreaming = false;
  addListener() {
    return { remove() {} };
  }
  async start() {
    this.isStreaming = true;
  }
  stop() {
    this.isStreaming = false;
  }
  release() {}
}
export default { AudioStream };
