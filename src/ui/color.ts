/** Utilitaires couleur — remplacent `color-mix()` de la maquette, absent de React Native. */

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `alpha('#9184d9', 0.24)` → `rgba(145,132,217,0.24)` */
export function alpha(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`;
}

/** Mélange opaque de deux hex : `mix(a, b, 0.16)` = 16 % de a dans b. */
export function mix(a: string, b: string, ratio: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const t = Math.max(0, Math.min(1, ratio));
  const c = (x: number, y: number) => Math.round(x * t + y * (1 - t));
  const to2 = (n: number) => n.toString(16).padStart(2, '0');
  return `#${to2(c(ar, br))}${to2(c(ag, bg))}${to2(c(ab, bb))}`;
}
