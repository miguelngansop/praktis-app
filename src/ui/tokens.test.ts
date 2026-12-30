import { brand, feelingColor, palettes } from './tokens';

describe('tokens', () => {
  it('expose les deux thèmes avec les fondamentaux Nocturne', () => {
    expect(palettes.dark.bg).toBe('#151030');
    expect(palettes.dark.accent).toBe('#8b6cf6');
    expect(palettes.dark.accentRamp[900]).toBe(brand.indigo);
    expect(palettes.light.bg).toBe('#f3f0ff');
    expect(palettes.light.text).toBe('#1e1547');
  });
  it('feelingColor suit la rampe d’accent', () => {
    const p = palettes.dark;
    expect(feelingColor(p, 5)).toBe(p.accent);
    expect(feelingColor(p, 3)).toBe(p.accentRamp[600]);
    expect(feelingColor(p, 1)).toBe(p.accentRamp[800]);
    expect(feelingColor(p, 0)).toBe(p.neutral[800]);
  });
});
