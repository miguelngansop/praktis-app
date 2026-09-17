/* Mock Jest de react-native-webrtc : pas de natif, juste de quoi monter les écrans. */
type Listener = (e: unknown) => void;

class Target {
  private listeners = new Map<string, Set<Listener>>();
  addEventListener(type: string, fn: Listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(fn);
  }
  removeEventListener(type: string, fn: Listener) {
    this.listeners.get(type)?.delete(fn);
  }
  dispatch(type: string, e: unknown) {
    this.listeners.get(type)?.forEach((fn) => fn(e));
  }
}

export class MediaStreamTrack {
  enabled = true;
  kind = 'audio';
  stop() {}
}
export class MediaStream {
  private tracks = [new MediaStreamTrack()];
  getTracks() {
    return this.tracks;
  }
  getAudioTracks() {
    return this.tracks;
  }
  release() {}
}
export class RTCDataChannel extends Target {
  readyState = 'connecting';
  sent: string[] = [];
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 'closed';
  }
}
export class RTCSessionDescription {
  constructor(public init: { type: string; sdp: string }) {}
  get type() {
    return this.init.type;
  }
  get sdp() {
    return this.init.sdp;
  }
}
export class RTCPeerConnection extends Target {
  connectionState = 'new';
  channel = new RTCDataChannel();
  addTrack() {}
  createDataChannel() {
    return this.channel;
  }
  async createOffer() {
    return { type: 'offer', sdp: 'v=0 offer' };
  }
  async setLocalDescription() {}
  async setRemoteDescription() {}
  close() {
    this.connectionState = 'closed';
  }
}
export const mediaDevices = {
  getUserMedia: async () => new MediaStream(),
};
