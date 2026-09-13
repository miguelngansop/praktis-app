import { appVersion } from './version';

describe('appVersion', () => {
  it('renvoie une version semver', () => {
    expect(appVersion()).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
