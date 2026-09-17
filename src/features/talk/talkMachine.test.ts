import { initialTalk, reduceTalk, visibleItems, type TalkState } from './talkMachine';

function run(events: Parameters<typeof reduceTalk>[1][], from: TalkState = initialTalk) {
  return events.reduce(reduceTalk, from);
}

describe('talkMachine', () => {
  it('se connecte, écoute, transcrit les deux voix dans l’ordre', () => {
    const s = run([
      { type: 'local.connected' },
      { type: 'response.created' },
      { type: 'response.output_audio_transcript.delta', item_id: 'a1', delta: 'Hello, ' },
      { type: 'output_audio_buffer.started' },
      { type: 'response.output_audio_transcript.delta', item_id: 'a1', delta: 'tell me more.' },
      {
        type: 'response.output_audio_transcript.done',
        item_id: 'a1',
        transcript: 'Hello, tell me more.',
      },
      { type: 'response.done' },
      { type: 'output_audio_buffer.stopped' },
      { type: 'input_audio_buffer.speech_started' },
      { type: 'conversation.item.input_audio_transcription.delta', item_id: 'u1', delta: 'We ' },
      { type: 'input_audio_buffer.speech_stopped' },
      {
        type: 'conversation.item.input_audio_transcription.completed',
        item_id: 'u1',
        transcript: 'We build apps.',
      },
    ]);
    expect(s.status).toBe('live');
    expect(s.partner).toBe('listening');
    expect(s.userSpeaking).toBe(false);
    expect(visibleItems(s)).toEqual([
      { id: 'a1', role: 'partner', text: 'Hello, tell me more.', final: true },
      { id: 'u1', role: 'user', text: 'We build apps.', final: true },
    ]);
  });

  it('le partenaire se tait quand l’utilisateur le coupe', () => {
    const s = run([
      { type: 'local.connected' },
      { type: 'output_audio_buffer.started' },
      { type: 'input_audio_buffer.speech_started' },
    ]);
    expect(s.partner).toBe('listening');
    expect(s.userSpeaking).toBe(true);
  });

  it('termine après le feedback dit à voix haute', () => {
    const s = run([
      { type: 'local.connected' },
      { type: 'local.closing', withFeedback: true },
      { type: 'response.created' },
      { type: 'response.audio_transcript.delta', item_id: 'f', delta: 'Bravo.' },
      { type: 'output_audio_buffer.started' },
      { type: 'response.done' },
    ]);
    expect(s.status).toBe('closing');
    expect(s.partner).toBe('speaking');
    const done = reduceTalk(s, { type: 'output_audio_buffer.stopped' });
    expect(done.status).toBe('ended');
    // Plus rien ne bouge après la fin.
    expect(reduceTalk(done, { type: 'response.created' })).toBe(done);
  });

  it('termine tout de suite sans feedback, et remonte les erreurs', () => {
    expect(
      run([{ type: 'local.connected' }, { type: 'local.closing', withFeedback: false }]).status,
    ).toBe('ended');
    const err = run([
      { type: 'local.connected' },
      { type: 'error', error: { message: 'Session expired' } },
    ]);
    expect(err).toMatchObject({ status: 'error', error: 'Session expired' });
    expect(run([{ type: 'local.failed', message: 'Micro refusé' }]).error).toBe('Micro refusé');
  });
});
