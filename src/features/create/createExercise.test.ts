import { useCreateFlow } from '@/store/createFlow';
import { createTestDb } from '@/test/db';

import { buildExerciseInput, titleForVersion } from './createExercise';

describe('buildExerciseInput', () => {
  beforeEach(() => useCreateFlow.getState().reset());

  it('mappe le flux vers l’entrée du repo et marque la version courante', () => {
    const s = useCreateFlow.getState();
    s.setContext('Un pitch');
    s.setGenerated({
      title: 'Pitch — 30 s',
      kicker: 'Pitch · EN',
      kind: 'pitch',
      text: 'v1',
      estimatedSeconds: 12,
    });
    s.addModified({ text: 'v2', estimatedSeconds: 10, changeSummary: 'x' }, 'Plus court');
    s.selectVersion(0);
    s.setReps(8);
    s.setHour(0, '21:00');
    const input = buildExerciseInput(useCreateFlow.getState(), {
      targetLanguage: 'en',
      accent: 'en-US',
      voice: 'female',
    });
    // Le titre prend la durée de la version gardée (12 s), pas celle annoncée par l'IA.
    expect(input.title).toBe('Pitch — 12 s');
    expect(input.repsPerSession).toBe(8);
    expect(input.targetSeconds).toBe(30);
    expect(input.reminderTimes).toEqual(['18:30', '21:00']);
    expect(input.versions.map((v) => v.current)).toEqual([true, false]);

    const { repos, close } = createTestDb();
    const ex = repos.exercises.create(input);
    expect(ex.currentVersion?.text).toBe('v1');
    expect(repos.modelVersions.listByExercise(ex.id)).toHaveLength(2);
    close();
  });

  it('refuse sans modèle', () => {
    expect(() =>
      buildExerciseInput(useCreateFlow.getState(), {
        targetLanguage: 'en',
        accent: 'en-US',
        voice: 'female',
      }),
    ).toThrow();
  });
});

describe('titleForVersion', () => {
  it('remplace la durée de la V1 par celle de la version gardée', () => {
    expect(titleForVersion('Pitch investisseurs — 30 s', 22)).toBe('Pitch investisseurs — 22 s');
    expect(titleForVersion('Entretien - 45s', 38)).toBe('Entretien — 38 s');
  });
  it('laisse un titre sans durée tel quel', () => {
    expect(titleForVersion('Small talk au café', 20)).toBe('Small talk au café');
  });
});
