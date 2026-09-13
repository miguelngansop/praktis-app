import { matchesQuery } from './search';

const NOW = new Date(2026, 8, 12, 19, 0);
const item = {
  title: 'Pitch investisseurs — 30 s',
  kicker: 'Pitch · EN',
  sessions: [
    { startedAt: new Date(2026, 8, 11, 18, 32).getTime() },
    { startedAt: new Date(2026, 8, 12, 8, 10).getTime() },
  ],
};

describe('matchesQuery', () => {
  it('titre, kicker, jour et heure', () => {
    expect(matchesQuery(item, '', NOW)).toBe(true);
    expect(matchesQuery(item, 'pitch', NOW)).toBe(true);
    expect(matchesQuery(item, 'EN', NOW)).toBe(true);
    expect(matchesQuery(item, 'hier', NOW)).toBe(true);
    expect(matchesQuery(item, '18:32', NOW)).toBe(true);
    expect(matchesQuery(item, "aujourd'hui", NOW)).toBe(true);
    expect(matchesQuery(item, 'entretien', NOW)).toBe(false);
  });
});
