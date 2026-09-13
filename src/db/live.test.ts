import { useDbVersion, withLive } from './live';

describe('withLive', () => {
  it('incrémente la version (en microtâche) après une écriture, pas après une lecture', async () => {
    const repo = withLive({
      listAll: () => [1],
      create: () => 'x',
      delete: async () => {},
    });
    const before = useDbVersion.getState().version;
    repo.listAll();
    expect(useDbVersion.getState().version).toBe(before);
    repo.create();
    expect(useDbVersion.getState().version).toBe(before);
    await Promise.resolve();
    expect(useDbVersion.getState().version).toBe(before + 1);
    await repo.delete();
    expect(useDbVersion.getState().version).toBe(before + 2);
  });
});
