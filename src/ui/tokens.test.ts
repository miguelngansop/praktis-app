import { feelingColor, palettes } from './tokens';

describe('tokens', () => {
  it('expose les deux thèmes avec les fondamentaux Nocturne', () => {
    expect(palettes.dark.bg).toBe('#161826');
    expect(palettes.dark.accent).toBe('#9184d9');
    expect(palettes.light.bg).toBe('#eef0f8');
    expect(palettes.light.text).toBe('#161826');
  });
  it('feelingColor suit la maquette', () => {
    const p = palettes.dark;
    expect(feelingColor(p, 5)).toBe(p.accent);
    expect(feelingColor(p, 3)).toBe(p.accentRamp[600]);
    expect(feelingColor(p, 1)).toBe(p.accentRamp[800]);
    expect(feelingColor(p, 0)).toBe(p.neutral[800]);
  });
});
