import { createAudioPlayer, requestRecordingPermissionsAsync, type AudioPlayer } from 'expo-audio';
import AudioModule from 'expo-audio/build/AudioModule';
import { File, Paths } from 'expo-file-system';
import type { MediaStream, RTCPeerConnection } from 'react-native-webrtc';

import { AiError, exchangeRealtimeSdp, type TalkSession } from '@/ai';
import { preparePlayback, prepareRecording, routeCallToSpeaker } from '@/audio/session';
import { t } from '@/i18n';
import { log } from '@/lib/log';

import { SegmentBuffer, base64ToBytes, bytesToBase64, resamplePcm16, toInt16 } from './pcm';
import type { TalkEvent } from './talkMachine';
import { loadWebRtc } from './webrtc';

/**
 * Avant le retour final : plus de détection de tour, et l'audio déjà capté est jeté. Sinon la
 * détection de parole d'OpenAI peut encore valider une phrase entamée (ou l'écho du haut-parleur)
 * et lancer un nouveau tour qui coupe le retour à son premier mot.
 */
const FEEDBACK_PRELUDE = [
  {
    type: 'session.update',
    session: { type: 'realtime', audio: { input: { turn_detection: null } } },
  },
  { type: 'input_audio_buffer.clear' },
] as const;

/** Étiquette posée sur la réponse « retour final » : toute autre réponse est un tour parasite. */
const FEEDBACK_TAG = 'praktis_feedback';
/** Au-delà, on accepte la réponse suivante telle quelle (le minuteur de useTalk borne l'attente). */
const FEEDBACK_MAX_RETRIES = 3;
const ACTIVE_RESPONSE = 'conversation_already_has_active_response';

interface ServerEventLike {
  type?: unknown;
  error?: unknown;
  response?: unknown;
  response_id?: unknown;
}

/**
 * Garde du retour final. Entre « Terminer » et le début du retour, la détection de parole peut
 * encore lancer un tour ordinaire (phrase entamée, écho du haut-parleur) : OpenAI refuse alors
 * la demande de retour (« une réponse est déjà en cours ») et ce tour, pris pour le retour,
 * répondait en anglais avant de raccrocher. La demande porte donc une étiquette : une réponse
 * sans elle est annulée et cachée à la machine, et la demande repart dès que la voie est libre.
 */
function createFeedbackGate(
  send: (event: Record<string, unknown>) => void,
  opts: { clearAudio: boolean },
) {
  let instructions: string | null = null;
  let started = false;
  let retry = false;
  let retries = 0;
  const strays = new Set<string>();
  const create = () =>
    send({
      type: 'response.create',
      response: { instructions, metadata: { purpose: FEEDBACK_TAG } },
    });
  const resend = () => {
    retry = false;
    retries += 1;
    create();
  };
  return {
    request(text: string) {
      instructions = text;
      started = false;
      retry = false;
      retries = 0;
      for (const event of FEEDBACK_PRELUDE) send(event);
      create();
    },
    /** `false` : événement d'un tour parasite, à ne pas transmettre à la machine. */
    admit(e: ServerEventLike): boolean {
      if (instructions === null || started) return true;
      const response = e.response as
        { id?: string; metadata?: { purpose?: unknown } | null } | undefined;
      if (e.type === 'response.created') {
        if (response?.metadata?.purpose === FEEDBACK_TAG || retries >= FEEDBACK_MAX_RETRIES) {
          started = true;
          return true;
        }
        if (response?.id) {
          strays.add(response.id);
          send({ type: 'response.cancel', response_id: response.id });
          if (opts.clearAudio) send({ type: 'output_audio_buffer.clear' });
        }
        retry = true;
        return false;
      }
      if (
        e.type === 'error' &&
        (e.error as { code?: unknown } | undefined)?.code === ACTIVE_RESPONSE
      ) {
        retry = true;
        return false;
      }
      const id = typeof e.response_id === 'string' ? e.response_id : response?.id;
      const stray = !!id && strays.has(id);
      if (e.type === 'response.done' && retry) resend();
      return !stray;
    },
  };
}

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

/**
 * Micro indisponible au démarrage (permission refusée, ou pris par un appel / une autre app).
 * L'écran en tire un message à nous : jamais l'erreur native, en anglais.
 */
export class TalkMicError extends Error {
  constructor(public readonly reason: 'denied' | 'busy') {
    super(`microphone ${reason}`);
    this.name = 'TalkMicError';
  }
}

const RATE = 24_000;
const CANCEL = { type: 'response.cancel' };
/** Coupure WebRTC passagère (ascenseur, bascule wifi/4G) : souvent rétablie seule en quelques secondes. */
const DISCONNECT_GRACE_MS = 4_000;
/** Annuler sans réponse en cours renvoie une erreur : on la reconnaît pour tenir l'état à jour. */
const CANCEL_NOT_ACTIVE = 'response_cancel_not_active';

const isPermissionError = (e: unknown) =>
  /permission|denied|NotAllowed/i.test(`${(e as Error)?.name ?? ''} ${(e as Error)?.message ?? e}`);

export function pickTransport(dispatch: Dispatch): Transport {
  return loadWebRtc() ? createWebRtcTransport(dispatch) : createWebSocketTransport(dispatch);
}

/** Erreur serveur « rien à annuler » : la réponse qu'on croyait en cours est déjà finie. */
function isCancelNotActive(e: { type?: unknown; error?: unknown }): boolean {
  return (
    e.type === 'error' && (e.error as { code?: unknown } | undefined)?.code === CANCEL_NOT_ACTIVE
  );
}

/* ------------------------------------------------------------------------------------------ */

export function createWebRtcTransport(dispatch: Dispatch): Transport {
  let pc: RTCPeerConnection | null = null;
  let dc: ReturnType<RTCPeerConnection['createDataChannel']> | null = null;
  let stream: MediaStream | null = null;
  let connected = false;
  /** `close()` est passé : `connect` s'arrête à la prochaine attente et ne rouvre rien. */
  let closed = false;
  /** Une réponse du partenaire est en cours de génération (entre `response.created` et `.done`). */
  let responseActive = false;
  /** Sa voix sort encore du tampon serveur (entre `output_audio_buffer.started` et `.stopped`). */
  let audioPlaying = false;
  /** Haut-parleur réaffirmé à la première réplique du partenaire (voir `track`). */
  let speakerAsserted = false;
  let graceTimer: ReturnType<typeof setTimeout> | null = null;
  let sdpAbort: AbortController | null = null;

  const send = (event: Record<string, unknown>) => {
    if (dc && dc.readyState === 'open') dc.send(JSON.stringify(event));
  };
  const feedback = createFeedbackGate(send, { clearAudio: true });

  const releaseMedia = (media: MediaStream) => {
    try {
      media.getTracks().forEach((tr) => tr.stop());
      media.release?.();
    } catch (e) {
      log.handled(e, { where: 'talk.webrtc.release' });
    }
  };

  const clearGrace = () => {
    if (graceTimer) clearTimeout(graceTimer);
    graceTimer = null;
  };

  const lost = () =>
    dispatch(
      connected
        ? { type: 'local.ended' }
        : { type: 'local.failed', message: t('create.aiError_network') },
    );

  function track(e: { type?: unknown; error?: unknown }) {
    switch (e.type) {
      case 'response.created':
        responseActive = true;
        break;
      case 'response.done':
        responseActive = false;
        break;
      case 'output_audio_buffer.started':
        audioPlaying = true;
        // Le module audio de WebRTC peut reposer sa configuration au démarrage de la lecture :
        // on réaffirme le haut-parleur une fois, à la première réplique.
        if (!speakerAsserted) {
          speakerAsserted = true;
          void routeCallToSpeaker();
        }
        break;
      case 'output_audio_buffer.stopped':
      case 'output_audio_buffer.cleared':
        audioPlaying = false;
        break;
      default:
        if (isCancelNotActive(e)) responseActive = false;
    }
  }

  /** Coupe ce qu'il dit — seulement ce qui tourne : annuler à vide renvoie une erreur serveur. */
  function cutPartner() {
    if (responseActive) send(CANCEL);
    if (audioPlaying) send({ type: 'output_audio_buffer.clear' });
    responseActive = false;
    audioPlaying = false;
  }

  function setTracksEnabled(enabled: boolean) {
    stream?.getAudioTracks().forEach((tr) => {
      tr.enabled = enabled;
    });
  }

  return {
    async connect(session) {
      const rtc = loadWebRtc();
      if (!rtc) throw new AiError('server', t('talk.errorGeneric'));
      const { RTCPeerConnection, RTCSessionDescription, mediaDevices } = rtc;
      // Chaque attente peut voir l'écran se fermer (close()) : on vérifie `closed` après chacune,
      // sinon un appel orphelin resterait ouvert, micro compris, après avoir quitté l'écran.
      try {
        await prepareRecording();
        if (closed) return;
        let media: MediaStream;
        try {
          media = await mediaDevices.getUserMedia({ audio: true, video: false });
        } catch (e) {
          log.handled(e, { where: 'talk.webrtc.getUserMedia' });
          throw new TalkMicError(isPermissionError(e) ? 'denied' : 'busy');
        }
        if (closed) {
          releaseMedia(media);
          return;
        }
        stream = media;
        const peer = new RTCPeerConnection({});
        pc = peer;
        media.getTracks().forEach((tr) => peer.addTrack(tr, media));
        const channel = peer.createDataChannel('oai-events');
        dc = channel;
        channel.onmessage = (ev: unknown) => {
          let event: TalkEvent;
          try {
            event = JSON.parse(String((ev as { data?: unknown }).data)) as TalkEvent;
          } catch {
            return; // trame non JSON : ignorée
          }
          if (closed || typeof event?.type !== 'string') return;
          track(event);
          if (feedback.admit(event)) dispatch(event);
        };
        channel.onopen = () => {
          if (closed) return;
          connected = true;
          // WebRTC vient de poser sa session (voiceChat, écouteur d'appel) : on y ajoute le
          // haut-parleur, sans toucher à l'annulation d'écho.
          void routeCallToSpeaker();
          dispatch({ type: 'local.connected' });
          channel.send(JSON.stringify({ type: 'response.create' }));
        };
        peer.onconnectionstatechange = () => {
          if (closed) return;
          const st = peer.connectionState;
          if (st === 'connected') {
            clearGrace();
          } else if (st === 'disconnected') {
            // « disconnected » n'est pas une fin : on laisse à WebRTC le temps de se rétablir.
            graceTimer ??= setTimeout(() => {
              graceTimer = null;
              if (!closed && peer.connectionState !== 'connected') lost();
            }, DISCONNECT_GRACE_MS);
          } else if (st === 'failed' || st === 'closed') {
            clearGrace();
            lost();
          }
        };
        const offer = (await peer.createOffer({})) as { type: 'offer'; sdp: string };
        if (closed) return;
        await peer.setLocalDescription(offer);
        if (closed) return;
        sdpAbort = new AbortController();
        const answer = await exchangeRealtimeSdp(session, offer.sdp, { signal: sdpAbort.signal });
        sdpAbort = null;
        if (closed) return;
        await peer.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: answer }));
      } catch (e) {
        // Fermé pendant la connexion : les erreurs qui suivent (pair fermé, échange abandonné) sont attendues.
        if (closed) return;
        throw e;
      }
    },
    interrupt() {
      cutPartner();
    },
    requestFeedback(instructions) {
      // Il parle peut-être encore : sa réplique (voix comprise) s'arrête avant le retour.
      cutPartner();
      // L'utilisateur a fini : une phrase captée maintenant relancerait un tour au lieu du retour.
      setTracksEnabled(false);
      feedback.request(instructions);
    },
    setMuted(muted) {
      setTracksEnabled(!muted);
    },
    close() {
      closed = true;
      clearGrace();
      sdpAbort?.abort();
      sdpAbort = null;
      try {
        dc?.close();
        pc?.close();
      } catch (e) {
        log.handled(e, { where: 'talk.webrtc.close' });
      }
      if (stream) releaseMedia(stream);
      dc = null;
      pc = null;
      stream = null;
      void preparePlayback();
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
  /** Une réponse du partenaire est en cours de génération : seule celle-là peut être annulée. */
  let responseActive = false;
  /**
   * Réponse coupée : quelques morceaux d'audio arrivent encore avant que l'annulation prenne
   * effet. On les jette jusqu'à la réponse suivante, sinon sa voix reprendrait un instant.
   */
  let dropAudio = false;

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
  const feedback = createFeedbackGate(send, { clearAudio: false });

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
      dispatch({
        type: 'local.failed',
        message: t(isPermissionError(e) ? 'talk.micDenied' : 'talk.micBusy'),
      });
    }
  }

  function stopMic() {
    micWanted = false;
    if (mic?.isStreaming) mic.stop();
    // Le flux micro prend la session audio en « enregistrement » : on la rend à la lecture.
    playbackReady = preparePlayback();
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

  function onServerEvent(e: { type: string; delta?: string; error?: unknown }) {
    if (isCancelNotActive(e)) responseActive = false;
    // Tour parasite pendant l'attente du retour : ni sa voix ni son texte ne passent.
    if (!feedback.admit(e)) return;
    switch (e.type) {
      case 'response.created':
        // Le partenaire va parler : micro coupé (un seul à la fois), tampon prêt.
        responseActive = true;
        dropAudio = false;
        responseAudioDone = false;
        segments.reset();
        stopMic();
        break;
      case 'response.output_audio.delta':
      case 'response.audio.delta': {
        if (dropAudio) return;
        if (!e.delta) break;
        const wav = segments.push(base64ToBytes(e.delta));
        if (wav) enqueue(wav);
        return;
      }
      case 'response.output_audio.done':
      case 'response.audio.done': {
        if (dropAudio) return;
        responseAudioDone = true;
        const wav = segments.flush();
        if (wav) enqueue(wav);
        return;
      }
      case 'response.done':
        // Réponse sans audio (annulée, ou texte seul) : rien ne jouera, le micro repart.
        responseActive = false;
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

  /** Coupe ce qu'il dit : annuler seulement une réponse en cours (sinon erreur serveur). */
  function cutPartner() {
    if (responseActive) {
      send(CANCEL);
      responseActive = false;
      dropAudio = true;
    }
    stopPlayback();
  }

  return {
    async connect(session) {
      const perm = await requestRecordingPermissionsAsync();
      // Écran quitté pendant la demande : close() est passé, on n'ouvre rien.
      if (closed) return;
      if (!perm.granted) throw new TalkMicError('denied');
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
          if (closed) return;
          connected = true;
          dispatch({ type: 'local.connected' });
          send({ type: 'response.create' });
          resolve();
        };
        socket.onmessage = (ev) => {
          let event: { type: string; delta?: string; error?: unknown };
          try {
            event = JSON.parse(String(ev.data)) as typeof event;
          } catch {
            return; // trame non JSON : ignorée
          }
          if (closed || typeof event?.type !== 'string') return;
          onServerEvent(event);
        };
        socket.onerror = () => {
          if (closed) resolve();
          else if (!connected) reject(new AiError('network'));
        };
        socket.onclose = () => {
          // Fermé par close() pendant la connexion : `connect` se termine sans erreur ni écho.
          if (closed) return resolve();
          if (connected) dispatch({ type: 'local.ended' });
          else reject(new AiError('network'));
        };
      });
    },
    interrupt() {
      cutPartner();
      if (!closing && !closed) void startMic();
    },
    requestFeedback(instructions) {
      closing = true;
      stopMic();
      // Il parle peut-être encore : sa réplique s'arrête, le retour passe tout de suite.
      cutPartner();
      feedback.request(instructions);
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
      void preparePlayback();
    },
  };
}
