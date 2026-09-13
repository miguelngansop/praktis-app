import {
  allDone,
  initialSession,
  reduce,
  repIndex,
  showContinue,
  type SessionState,
} from './sessionMachine';

function run(s: SessionState, ...events: Parameters<typeof reduce>[1][]): SessionState {
  return events.reduce(reduce, s);
}

describe('sessionMachine', () => {
  it('idle → listening → recording → prises ×N → rating → done', () => {
    let s = initialSession(2);
    expect(repIndex(s)).toBe(1);
    s = run(s, { type: 'LISTEN_START' });
    expect(s.phase).toBe('listening');
    s = run(s, { type: 'LISTEN_END' }, { type: 'REC_START' });
    expect(s.phase).toBe('recording');
    s = run(s, { type: 'REC_STOP', durationMs: 27_000, audioPath: 'a' });
    expect(s.phase).toBe('idle');
    expect(showContinue(s)).toBe(true);
    expect(repIndex(s)).toBe(2);
    s = run(s, { type: 'REC_START' }, { type: 'REC_STOP', durationMs: 25_000, audioPath: null });
    expect(allDone(s)).toBe(true);
    expect(s.phase).toBe('rating');
    expect(showContinue(s)).toBe(false);
    s = run(s, { type: 'SAVE' });
    expect(s.phase).toBe('rating'); // pas de ressenti → pas de sauvegarde
    s = run(s, { type: 'PICK_FEELING', feeling: 4 }, { type: 'SAVE' });
    expect(s.phase).toBe('done');
    expect(reduce(s, { type: 'REC_START' }).phase).toBe('done');
  });

  it('interruption : la prise en cours est abandonnée, la session reste reprenable', () => {
    let s = run(
      initialSession(5),
      { type: 'REC_START' },
      { type: 'REC_STOP', durationMs: 1000, audioPath: null },
      { type: 'REC_START' },
    );
    s = reduce(s, { type: 'INTERRUPT' });
    expect(s.phase).toBe('idle');
    expect(s.takes).toHaveLength(1);
    expect(reduce(s, { type: 'REC_START' }).phase).toBe('recording');
  });

  it('session partielle : Terminer ouvre la notation avec moins de prises', () => {
    const s = run(
      initialSession(5),
      { type: 'REC_START' },
      { type: 'REC_STOP', durationMs: 1000, audioPath: null },
      { type: 'FINISH' },
    );
    expect(s.phase).toBe('rating');
    expect(s.takes).toHaveLength(1);
  });

  it('reprise : une session déjà complète démarre en notation', () => {
    const s = initialSession(1, [{ n: 1, durationMs: 1, audioPath: null }]);
    expect(s.phase).toBe('rating');
    expect(reduce(s, { type: 'REC_START' }).phase).toBe('rating');
  });
});
