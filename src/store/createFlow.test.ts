import { useCreateFlow } from './createFlow';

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

  it('borne les heures par le nombre de rappels', () => {
    const s = useCreateFlow.getState();
    s.setPerDay(1);
    expect(useCreateFlow.getState().hours).toEqual(['08:00']);
    s.toggleHour('21:00');
    expect(useCreateFlow.getState().hours).toEqual(['21:00']);
    s.setPerDay(3);
    s.toggleHour('08:00');
    s.toggleHour('12:30');
    expect(useCreateFlow.getState().hours).toEqual(['08:00', '12:30', '21:00']);
    s.toggleHour('12:30');
    expect(useCreateFlow.getState().hours).toEqual(['08:00', '21:00']);
  });
});
