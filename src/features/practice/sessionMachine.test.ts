import { canFinish, initialSession, reduce, type SessionState } from './sessionMachine';

function run(s: SessionState, ...events: Parameters<typeof reduce>[1][]): SessionState {
  return events.reduce(reduce, s);
}

describe('sessionMachine', () => {
  it('écouter → enregistrer → terminer → ressenti → enregistré', () => {
    let s = initialSession();
    expect(canFinish(s)).toBe(false);
    s = run(s, { type: 'LISTEN_START' });
    expect(s.phase).toBe('listening');
    s = run(s, { type: 'LISTEN_END' }, { type: 'REC_START' });
    expect(s.phase).toBe('recording');
    expect(reduce(s, { type: 'FINISH' }).phase).toBe('recording');
    s = run(s, { type: 'REC_STOP', durationMs: 27_000, audioPath: 'a' });
    // Rien ne s'ouvre tout seul : on peut d'abord s'écouter.
    expect(s.phase).toBe('idle');
    expect(s.take).toEqual({ durationMs: 27_000, audioPath: 'a' });
    expect(canFinish(s)).toBe(true);
    // Un enregistrement existe : le micro ne repart pas sans « Reprendre ».
    expect(reduce(s, { type: 'REC_START' })).toBe(s);
    s = run(s, { type: 'FINISH' });
    expect(s.phase).toBe('rating');
    s = run(s, { type: 'SAVE' });
    expect(s.phase).toBe('rating'); // pas de ressenti → pas de sauvegarde
    s = run(s, { type: 'PICK_FEELING', feeling: 4 }, { type: 'SAVE' });
    expect(s.phase).toBe('done');
    expect(reduce(s, { type: 'REC_START' }).phase).toBe('done');
    expect(reduce(s, { type: 'RETAKE' }).take).not.toBeNull();
  });

  it('terminer sans enregistrement ne fait rien', () => {
    const s = initialSession();
    expect(reduce(s, { type: 'FINISH' })).toBe(s);
  });

  it('interruption : l’enregistrement en cours est abandonné, la session reste reprenable', () => {
    let s = run(initialSession(), { type: 'REC_START' });
    s = reduce(s, { type: 'INTERRUPT' });
    expect(s.phase).toBe('idle');
    expect(s.take).toBeNull();
    expect(reduce(s, { type: 'REC_START' }).phase).toBe('recording');
  });

  it('fermer la feuille de ressenti laisse écouter, reprendre ou terminer', () => {
    const s = run(
      initialSession(),
      { type: 'REC_START' },
      { type: 'REC_STOP', durationMs: 1000, audioPath: null },
      { type: 'FINISH' },
      { type: 'PICK_FEELING', feeling: 4 },
      { type: 'RATE_CANCEL' },
    );
    expect(s.phase).toBe('idle');
    expect(s.feeling).toBeNull();
    expect(canFinish(s)).toBe(true);
    expect(reduce(s, { type: 'RETAKE' }).take).toBeNull();
  });

  it('reprise : une session avec un enregistrement redémarre au repos, prête à être terminée', () => {
    const s = initialSession({ durationMs: 1, audioPath: null });
    expect(s.phase).toBe('idle');
    expect(canFinish(s)).toBe(true);
    expect(reduce(s, { type: 'REC_START' })).toBe(s);
  });
});

describe('Reprendre (RETAKE)', () => {
  it('jette l’enregistrement et laisse le micro repartir', () => {
    let s = run(
      initialSession(),
      { type: 'REC_START' },
      { type: 'REC_STOP', durationMs: 1000, audioPath: 'a' },
    );
    s = reduce(s, { type: 'RETAKE' });
    expect(s.take).toBeNull();
    expect(s.phase).toBe('idle');
    expect(reduce(s, { type: 'REC_START' }).phase).toBe('recording');
  });

  it('ne fait rien pendant un enregistrement, sans enregistrement, ou une fois la session enregistrée', () => {
    const empty = initialSession();
    expect(reduce(empty, { type: 'RETAKE' })).toBe(empty);
    const rec = reduce(empty, { type: 'REC_START' });
    expect(reduce(rec, { type: 'RETAKE' })).toBe(rec);
  });
});
