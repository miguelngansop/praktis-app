import {
  dayLabel,
  durationLabel,
  feelingSeries,
  groupSessionsByDay,
  nextReminder,
  plural,
  timeLabel,
  trend,
} from './selectors';

const NOW = new Date(2026, 8, 12, 17, 0); // samedi 12 septembre 2026, 17:00

describe('selectors', () => {
  it('nextReminder choisit la prochaine occurrence, même le lendemain', () => {
    const r = nextReminder(
      [
        { exerciseId: 'a', exerciseTitle: 'A', timeOfDay: '08:00' },
        { exerciseId: 'b', exerciseTitle: 'B', timeOfDay: '18:30' },
      ],
      NOW,
    );
    expect(r?.exerciseId).toBe('b');
    expect(r?.at.getHours()).toBe(18);
    const late = nextReminder([{ exerciseId: 'a', exerciseTitle: 'A', timeOfDay: '08:00' }], NOW);
    expect(late?.at.getDate()).toBe(13);
    expect(nextReminder([], NOW)).toBeNull();
  });

  it('feelingSeries et trend', () => {
    const series = feelingSeries([
      { feeling: 5, startedAt: 3 },
      { feeling: null, startedAt: 4 },
      { feeling: 2, startedAt: 1 },
      { feeling: 3, startedAt: 2 },
    ]);
    expect(series).toEqual([2, 3, 5]);
    expect(trend(series)).toBe(3);
    expect(trend([2, 3])).toBeNull();
    expect(trend([5, 4, 3])).toBe(0);
  });

  it('dayLabel', () => {
    const d = (days: number) => NOW.getTime() - days * 86_400_000;
    expect(dayLabel(d(0), NOW)).toBe("Aujourd'hui");
    expect(dayLabel(d(1), NOW)).toBe('Hier');
    expect(dayLabel(d(3), NOW)).toBe('mercredi 9 septembre');
    expect(dayLabel(d(40), NOW)).toBe('3 août');
  });

  it('groupSessionsByDay regroupe les sessions consécutives du même jour', () => {
    const g = groupSessionsByDay(
      [
        { startedAt: NOW.getTime() },
        { startedAt: NOW.getTime() - 3600_000 },
        { startedAt: NOW.getTime() - 86_400_000 },
      ],
      NOW,
    );
    expect(g.map((x) => [x.label, x.items.length])).toEqual([
      ["Aujourd'hui", 2],
      ['Hier', 1],
    ]);
  });

  it('labels de temps', () => {
    expect(timeLabel(new Date(2026, 0, 1, 8, 5).getTime())).toBe('08:05');
    expect(durationLabel(27_400)).toBe('0:27');
    expect(durationLabel(61_000)).toBe('1:01');
    expect(plural(1, 'répétition')).toBe('1 répétition');
    expect(plural(5, 'répétition')).toBe('5 répétitions');
  });
});
