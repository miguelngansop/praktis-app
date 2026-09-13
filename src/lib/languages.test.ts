import { accentLabel, defaultAccent, languageByCode } from './languages';

describe('languages', () => {
  it('accent par défaut selon la langue', () => {
    expect(defaultAccent('en')).toBe('en-US');
    expect(defaultAccent('pt')).toBe('pt-PT');
    expect(defaultAccent('xx')).toBe('en-US');
  });
  it('libellés', () => {
    expect(languageByCode('de').label).toBe('Allemand');
    expect(accentLabel('en', 'en-GB')).toBe('Britannique');
    expect(accentLabel('en', 'en-XX')).toBe('en-XX');
  });
});
