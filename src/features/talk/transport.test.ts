/* Transport WebRTC : on ne rouvre rien après close(), on n'annule que ce qui tourne,
 * et une coupure passagère ne raccroche pas. */
import type { TalkSession } from '@/ai';

import type { TalkEvent } from './talkMachine';
import { createWebRtcTransport } from './transport';

interface MockPeer {
  connectionState: string;
  channel: {
    readyState: string;
    sent: string[];
    onopen?: () => void;
    onmessage?: (ev: { data: string }) => void;
  };
  onconnectionstatechange?: () => void;
}
interface MockStream {
  getTracks(): { enabled: boolean; stop(): void }[];
}

const mockPeers: MockPeer[] = [];
const mockGetUserMedia = jest.fn();

jest.mock('./webrtc', () => {
  const rtc = jest.requireActual('react-native-webrtc');
  class Peer extends rtc.RTCPeerConnection {
    constructor(...args: unknown[]) {
      super(...args);
      mockPeers.push(this as unknown as MockPeer);
    }
  }
  return {
    hasWebRtc: () => true,
    loadWebRtc: () => ({
      ...rtc,
      RTCPeerConnection: Peer,
      mediaDevices: { getUserMedia: (...a: unknown[]) => mockGetUserMedia(...a) },
    }),
  };
});

const session: TalkSession = {
  clientSecret: 'ek',
  expiresAt: 0,
  model: 'gpt-realtime',
  maxSeconds: 240,
};

function newStream(): MockStream & { stopped: boolean } {
  const { MediaStream } = jest.requireActual('react-native-webrtc');
  const s = new MediaStream() as MockStream & { stopped: boolean };
  s.stopped = false;
  s.getTracks()[0]!.stop = () => {
    s.stopped = true;
  };
  return s;
}

/** Connexion complète, canal ouvert : renvoie le pair et les trames envoyées. */
async function connected(events: TalkEvent[] = []) {
  const tr = createWebRtcTransport((e) => events.push(e));
  await tr.connect(session);
  const peer = mockPeers.at(-1)!;
  peer.channel.readyState = 'open';
  peer.channel.onopen?.();
  const server = (e: Record<string, unknown>) =>
    peer.channel.onmessage?.({ data: JSON.stringify(e) });
  const sent = () => peer.channel.sent.map((d) => (JSON.parse(d) as { type: string }).type);
  return { tr, peer, server, sent, events };
}

beforeEach(() => {
  mockPeers.length = 0;
  mockGetUserMedia.mockReset();
  mockGetUserMedia.mockImplementation(async () => newStream());
  global.fetch = jest.fn(async () => ({
    ok: true,
    text: async () => 'v=0 answer',
  })) as unknown as typeof fetch;
});

describe('transport WebRTC', () => {
  it('écran quitté pendant la demande du micro : le micro est rendu, aucun appel ouvert', async () => {
    let grant: (s: MockStream) => void = () => {};
    mockGetUserMedia.mockImplementation(() => new Promise((r) => (grant = r)));
    const tr = createWebRtcTransport(jest.fn());
    const pending = tr.connect(session);
    for (let i = 0; i < 20 && mockGetUserMedia.mock.calls.length === 0; i++)
      await Promise.resolve();
    expect(mockGetUserMedia).toHaveBeenCalled();
    tr.close();
    const stream = newStream();
    grant(stream);
    await expect(pending).resolves.toBeUndefined();
    expect(stream.stopped).toBe(true);
    expect(mockPeers).toHaveLength(0);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('annule seulement une réponse en cours, et ne vide que l’audio qui joue', async () => {
    const { tr, server, sent } = await connected();
    expect(sent()).toEqual(['response.create']);
    tr.interrupt();
    expect(sent()).toEqual(['response.create']);

    server({ type: 'response.created' });
    server({ type: 'output_audio_buffer.started' });
    tr.interrupt();
    expect(sent()).toEqual(['response.create', 'response.cancel', 'output_audio_buffer.clear']);

    // Réponse finie, audio fini : « Terminer » demande le retour sans rien annuler.
    server({ type: 'response.created' });
    server({ type: 'response.done' });
    server({ type: 'output_audio_buffer.stopped' });
    tr.requestFeedback('retour');
    // Rien à annuler : seulement la détection de tour coupée, l'audio capté jeté, puis le retour.
    expect(sent().slice(3)).toEqual([
      'session.update',
      'input_audio_buffer.clear',
      'response.create',
    ]);
  });

  it('« Terminer » coupe le micro pour qu’aucun tour ne passe avant le retour', async () => {
    const { tr } = await connected();
    const stream = (await mockGetUserMedia.mock.results[0]!.value) as MockStream;
    tr.requestFeedback('retour');
    expect(stream.getTracks()[0]!.enabled).toBe(false);
  });

  it('un tour parasite pendant l’attente du retour est annulé, caché, puis le retour est redemandé', async () => {
    const { tr, peer, server, events } = await connected();
    const payloads = () =>
      peer.channel.sent.map((d) => JSON.parse(d) as Record<string, unknown> & { type: string });
    tr.requestFeedback('retour');
    const before = events.length;
    // La détection de parole a lancé un tour juste avant la coupure : réponse sans étiquette.
    server({ type: 'response.created', response: { id: 'r_stray', metadata: null } });
    server({ type: 'error', error: { code: 'conversation_already_has_active_response' } });
    server({ type: 'response.output_audio_transcript.delta', response_id: 'r_stray', delta: 'Hi' });
    expect(payloads().at(-2)).toEqual({ type: 'response.cancel', response_id: 'r_stray' });
    expect(events.length).toBe(before);
    // Le tour parasite se termine : la demande de retour repart, étiquetée.
    server({ type: 'response.done', response: { id: 'r_stray', status: 'cancelled' } });
    expect(payloads().at(-1)).toMatchObject({
      type: 'response.create',
      response: { instructions: 'retour', metadata: { purpose: 'praktis_feedback' } },
    });
    expect(events.length).toBe(before);
    // Le vrai retour démarre : il passe à la machine.
    server({
      type: 'response.created',
      response: { id: 'r_fb', metadata: { purpose: 'praktis_feedback' } },
    });
    expect(events.at(-1)).toMatchObject({ type: 'response.created' });
  });

  it('« disconnected » passager ne raccroche pas ; au-delà du délai de grâce, si', async () => {
    jest.useFakeTimers();
    try {
      const { peer, events } = await connected();
      peer.connectionState = 'disconnected';
      peer.onconnectionstatechange?.();
      jest.advanceTimersByTime(2_000);
      peer.connectionState = 'connected';
      peer.onconnectionstatechange?.();
      jest.advanceTimersByTime(10_000);
      expect(events.map((e) => e.type)).not.toContain('local.ended');

      peer.connectionState = 'disconnected';
      peer.onconnectionstatechange?.();
      jest.advanceTimersByTime(5_000);
      expect(events.map((e) => e.type)).toContain('local.ended');
    } finally {
      jest.useRealTimers();
    }
  });

  it('micro refusé : une erreur typée, pas le message natif', async () => {
    mockGetUserMedia.mockRejectedValue(
      Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }),
    );
    const tr = createWebRtcTransport(jest.fn());
    await expect(tr.connect(session)).rejects.toMatchObject({
      name: 'TalkMicError',
      reason: 'denied',
    });
  });
});
