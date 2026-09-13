import { alpha, mix } from './color';

describe('color', () => {
  it('alpha convertit un hex en rgba', () => {
    expect(alpha('#9184d9', 0.24)).toBe('rgba(145,132,217,0.24)');
    expect(alpha('#fff', 2)).toBe('rgba(255,255,255,1)');
  });
  it('mix mélange deux couleurs', () => {
    expect(mix('#000000', '#ffffff', 0)).toBe('#ffffff');
    expect(mix('#000000', '#ffffff', 1)).toBe('#000000');
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});
