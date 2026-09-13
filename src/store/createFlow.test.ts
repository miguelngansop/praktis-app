import { HOUR_OPTIONS, slotOf, useCreateFlow } from './createFlow';

describe('createFlow store', () => {
  beforeEach(() => useCreateFlow.getState().reset());

  it('empile les versions et sélectionne la dernière', () => {
    const s = useCreateFlow.getState();
    s.setGenerated({
      title: 'T',
      kicker: 'Pitch · EN',
      kind: 'pitch',
      text: 'v1',
      estimatedSeconds: 10,
    });
    s.addModified({ text: 'v2', estimatedSeconds: 8, changeSummary: 'court' }, 'Plus court');
    s.addManual('v3', 9);
    const st = useCreateFlow.getState();
    expect(st.versions.map((v) => v.origin)).toEqual(['ai_initial', 'ai_modified', 'manual']);
    expect(st.currentVersion).toBe(2);
    st.selectVersion(0);
    expect(useCreateFlow.getState().currentVersion).toBe(0);
  });

  it('garde exactement une heure par rappel', () => {
    const s = useCreateFlow.getState();
    s.setPerDay(1);
    expect(useCreateFlow.getState().hours).toEqual(['08:00']);
    s.setHour(0, '21:00');
    expect(useCreateFlow.getState().hours).toEqual(['21:00']);
    s.setPerDay(3);
    expect(useCreateFlow.getState().hours).toEqual(['08:00', '18:30', '21:00']);
    // Choisir une heure déjà prise par un autre rappel échange les deux.
    s.setHour(0, '21:00');
    expect(useCreateFlow.getState().hours).toEqual(['08:00', '18:30', '21:00']);
    s.setHour(1, '07:30');
    expect(useCreateFlow.getState().hours).toEqual(['07:30', '08:00', '21:00']);
    s.setPerDay(2);
    expect(useCreateFlow.getState().hours).toEqual(['07:30', '08:00']);
  });

  it('classe les heures par moment de la journée', () => {
    expect(['06:00', '11:00', '12:30', '15:00', '18:30', '21:00'].map(slotOf)).toEqual([
      'morning',
      'morning',
      'noon',
      'afternoon',
      'evening',
      'night',
    ]);
    expect(HOUR_OPTIONS[0]).toBe('06:00');
    expect(HOUR_OPTIONS[HOUR_OPTIONS.length - 1]).toBe('22:30');
  });
});
