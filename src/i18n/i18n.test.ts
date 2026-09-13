import { feelingLabel, t } from './index';

describe('i18n', () => {
  it('traduit avec interpolation et pluriel', () => {
    expect(t('home.inProgress')).toBe('En cours');
    expect(t('home.nextReminder', { time: '18:30' })).toBe('Prochain rappel · 18:30');
    expect(t('home.activeCount', { count: 1 })).toBe('1 entraînement actif');
    expect(t('home.activeCount', { count: 3 })).toBe('3 entraînements actifs');
    expect(t('create.reminder', { count: 2 })).toBe('2 rappels');
  });
  it('feelingLabel', () => {
    expect(feelingLabel(4)).toBe('Fluide');
    expect(feelingLabel(null)).toBe('—');
  });
});
