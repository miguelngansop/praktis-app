import {
  createAudioPlayer,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type AudioPlayer,
} from 'expo-audio';
import AudioModule from 'expo-audio/build/AudioModule';
import { File, Paths } from 'expo-file-system';
import type { MediaStream, RTCPeerConnection } from 'react-native-webrtc';

import { AiError, exchangeRealtimeSdp, type TalkSession } from '@/ai';
import { t } from '@/i18n';
import { log } from '@/lib/log';

import { SegmentBuffer, base64ToBytes, bytesToBase64, resamplePcm16, toInt16 } from './pcm';
import type { TalkEvent } from './talkMachine';
import { loadWebRtc } from './webrtc';

/**
 * Transport d'une conversation Realtime. Deux implémentations, même contrat :
 * - WebRTC (build native) : audio dans les deux sens géré nativement, on peut se couper la parole.
 * - WebSocket (Expo Go) : micro PCM en direct via `AudioStream`, voix du partenaire jouée par
 *   segments WAV enchaînés ; l'un après l'autre (micro coupé pendant qu'il parle).
 * Les deux émettent les mêmes événements vers `reduceTalk`.
 */
export interface Transport {
  connect(session: TalkSession): Promise<void>;
  /** Coupe la réponse en cours du partenaire. */
  interrupt(): void;
  /** Demande le retour final (le partenaire parle, puis la machine passe en « ended »). */
  requestFeedback(instructions: string): void;
  setMuted(muted: boolean): void;
  close(): void;
}

export type Dispatch = (e: TalkEvent) => void;

const RATE = 24_000;
const FEEDBACK_CANCEL = { type: 'response.cancel' };

export function pickTransport(dispatch: Dispatch): Transport {
  return loadWebRtc() ? createWebRtcTransport(dispatch) : createWebSocketTransport(dispatch);
}

/* ------------------------------------------------------------------------------------------ */

export function createWebRtcTransport(dispatch: Dispatch): Transport {
  let pc: RTCPeerConnection | null = null;
  let dc: ReturnType<RTCPeerConnection['createDataChannel']> | null = null;
  let stream: MediaStream | null = null;
  let connected = false;

  const send = (event: Record<string, unknown>) => {
    if (dc && dc.readyState === 'open') dc.send(JSON.stringify(event));
  };

  return {
    async connect(session) {
      const rtc = loadWebRtc();
      if (!rtc) throw new AiError('server', t('talk.errorGeneric'));
      const { RTCPeerConnection, RTCSessionDescription, mediaDevices } = rtc;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      const media = await mediaDevices.getUserMedia({ audio: true, video: false });
      stream = media;
      const peer = new RTCPeerConnection({});
      pc = peer;
      media.getTracks().forEach((tr) => peer.addTrack(tr, media));
      const channel = peer.createDataChannel('oai-events');
      dc = channel;
      channel.onmessage = (ev: unknown) => {
        try {
          dispatch(JSON.parse(String((ev as { data?: unknown }).data)));
        } catch {
          // trame non JSON : ignorée
        }
      };
      channel.onopen = () => {
        connected = true;
        dispatch({ type: 'local.connected' });
        channel.send(JSON.stringify({ type: 'response.create' }));
      };
      peer.onconnectionstatechange = () => {
        const st = peer.connectionState;
        if (st === 'failed' || st === 'disconnected' || st === 'closed')
          dispatch(
            connected
              ? { type: 'local.ended' }
              : { type: 'local.failed', message: t('create.aiError_network') },
          );
      };
      const offer = (await peer.createOffer({})) as { type: 'offer'; sdp: string };
      await peer.setLocalDescription(offer);
      const answer = await exchangeRealtimeSdp(session, offer.sdp);
      await peer.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: answer }));
    },
    interrupt() {
      send(FEEDBACK_CANCEL);
      send({ type: 'output_audio_buffer.clear' });
    },
    requestFeedback(instructions) {
      send(FEEDBACK_CANCEL);
      send({ type: 'response.create', response: { instructions } });
    },
    setMuted(muted) {
      stream?.getAudioTracks().forEach((tr) => {
        tr.enabled = !muted;
      });
    },
    close() {
      try {
        dc?.close();
        pc?.close();
        stream?.getTracks().forEach((tr) => tr.stop());
        stream?.release?.();
      } catch (e) {
        log.handled(e, { where: 'talk.webrtc.close' });
      }
      dc = null;
      pc = null;
      stream = null;
      void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    },
  };
}

/* ------------------------------------------------------------------------------------------ */

const REALTIME_WS = 'wss://api.openai.com/v1/realtime';

type MicStream = InstanceType<(typeof AudioModule)['AudioStream']>;

export function createWebSocketTransport(dispatch: Dispatch): Transport {
  let ws: WebSocket | null = null;
  let mic: MicStream | null = null;
  let micSub: { remove(): void } | null = null;
  let micWanted = false;
  let muted = false;
  let closed = false;
  let closing = false;
  let connected = false;

  const segments = new SegmentBuffer(RATE);
  const queue: string[] = [];
  let player: AudioPlayer | null = null;
  let playerSub: { remove(): void } | null = null;
  let speaking = false;
  /** L'audio de la réponse courante est entièrement reçu : la file se videra puis le micro repart. */
  let responseAudioDone = true;
  let segmentSeq = 0;
  /** Bascule de la session audio vers la lecture : la lecture attend qu'elle soit faite. */
  let playbackReady: Promise<void> = Promise.resolve();

  const send = (event: Record<string, unknown>) => {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(event));
  };

  /* ---- micro : PCM 16 bits 24 kHz en direct → input_audio_buffer.append ---- */

  async function startMic() {
    micWanted = true;
    if (closed || muted || speaking || mic?.isStreaming) return;
    if (!mic) {
      mic = new AudioModule.AudioStream({ sampleRate: RATE, channels: 1, encoding: 'int16' });
      micSub = mic.addListener('audioStreamBuffer', (buf) => {
        if (!micWanted || muted) return;
        let pcm = toInt16(buf.data);
        if (buf.sampleRate && buf.sampleRate !== RATE)
          pcm = resamplePcm16(pcm, buf.sampleRate, RATE);
        send({
          type: 'input_audio_buffer.append',
          audio: bytesToBase64(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)),
        });
      });
    }
    try {
      await mic.start();
    } catch (e) {
      log.handled(e, { where: 'talk.mic.start' });
      dispatch({ type: 'local.failed', message: t('create.micDenied') });
    }
  }

  function stopMic() {
    micWanted = false;
    if (mic?.isStreaming) mic.stop();
    // Le flux micro prend la session audio en « enregistrement » : on la rend à la lecture.
    playbackReady = setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(
      (e: unknown) => log.handled(e, { where: 'talk.audioMode' }),
    );
    return playbackReady;
  }

  /* ---- lecture : segments WAV joués à la suite ---- */

  function enqueue(wav: Uint8Array) {
    const file = new File(Paths.cache, `talk-${Date.now()}-${segmentSeq++}.wav`);
    try {
      file.write(wav);
    } catch (e) {
      log.error(e, { where: 'talk.segment.write' });
      return;
    }
    queue.push(file.uri);
    if (!player) void playNext();
  }

  async function playNext() {
    const uri = queue.shift();
    if (!uri) {
      player = null;
      if (responseAudioDone && speaking) {
        speaking = false;
        dispatch({ type: 'output_audio_buffer.stopped' });
        if (!closing && !closed) void startMic();
      }
      return;
    }
    if (!speaking) {
      speaking = true;
      dispatch({ type: 'output_audio_buffer.started' });
    }
    await playbackReady;
    if (closed) return;
    const p = createAudioPlayer({ uri }, { updateInterval: 100 });
    player = p;
    playerSub = p.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish || status.error) {
        playerSub?.remove();
        playerSub = null;
        p.remove();
        try {
          new File(uri).delete();
        } catch {
          // fichier temporaire déjà parti
        }
        if (player === p) void playNext();
      }
    });
    p.play();
  }

  function stopPlayback() {
    queue.length = 0;
    playerSub?.remove();
    playerSub = null;
    try {
      player?.pause();
      player?.remove();
    } catch {
      // lecteur déjà libéré
    }
    player = null;
    segments.reset();
    responseAudioDone = true;
    if (speaking) {
      speaking = false;
      dispatch({ type: 'output_audio_buffer.stopped' });
    }
  }

  /* ---- événements serveur : audio interceptée, le reste passe à la machine ---- */

  function onServerEvent(e: { type: string; delta?: string }) {
    switch (e.type) {
      case 'response.created':
        // Le partenaire va parler : micro coupé (un seul à la fois), tampon prêt.
        responseAudioDone = false;
        segments.reset();
        stopMic();
        break;
      case 'response.output_audio.delta':
      case 'response.audio.delta': {
        if (!e.delta) break;
        const wav = segments.push(base64ToBytes(e.delta));
        if (wav) enqueue(wav);
        return;
      }
      case 'response.output_audio.done':
      case 'response.audio.done': {
        responseAudioDone = true;
        const wav = segments.flush();
        if (wav) enqueue(wav);
        return;
      }
      case 'response.done':
        // Réponse sans audio (annulée, ou texte seul) : rien ne jouera, le micro repart.
        responseAudioDone = true;
        if (!player && queue.length === 0) {
          if (speaking) {
            speaking = false;
            dispatch({ type: 'output_audio_buffer.stopped' });
          } else if (!closing && !closed) void startMic();
        }
        break;
      default:
        break;
    }
    dispatch(e);
  }

  return {
    async connect(session) {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) throw new AiError('invalid', t('create.micDenied'));
      await new Promise<void>((resolve, reject) => {
        // React Native accepte un troisième argument (en-têtes) absent des types DOM.
        const RnWebSocket = WebSocket as unknown as new (
          url: string,
          protocols: null,
          options: { headers: Record<string, string> },
        ) => WebSocket;
        const socket = new RnWebSocket(
          `${REALTIME_WS}?model=${encodeURIComponent(session.model)}`,
          null,
          { headers: { Authorization: `Bearer ${session.clientSecret}` } },
        );
        ws = socket;
        socket.onopen = () => {
          connected = true;
          dispatch({ type: 'local.connected' });
          send({ type: 'response.create' });
          resolve();
        };
        socket.onmessage = (ev) => {
          try {
            onServerEvent(JSON.parse(String(ev.data)));
          } catch {
            // trame non JSON : ignorée
          }
        };
        socket.onerror = () => {
          if (!connected) reject(new AiError('network'));
        };
        socket.onclose = () => {
          if (closed) return;
          if (connected) dispatch({ type: 'local.ended' });
          else reject(new AiError('network'));
        };
      });
    },
    interrupt() {
      send(FEEDBACK_CANCEL);
      stopPlayback();
      if (!closing && !closed) void startMic();
    },
    requestFeedback(instructions) {
      closing = true;
      stopMic();
      send(FEEDBACK_CANCEL);
      send({ type: 'response.create', response: { instructions } });
    },
    setMuted(m) {
      muted = m;
      if (m) {
        if (mic?.isStreaming) mic.stop();
      } else if (micWanted && !speaking) void startMic();
    },
    close() {
      closed = true;
      micWanted = false;
      try {
        micSub?.remove();
        if (mic?.isStreaming) mic.stop();
        mic?.release?.();
      } catch (e) {
        log.handled(e, { where: 'talk.mic.close' });
      }
      mic = null;
      stopPlayback();
      try {
        ws?.close();
      } catch {
        // déjà fermé
      }
      ws = null;
      void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    },
  };
}
