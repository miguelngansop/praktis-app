import { SegmentBuffer, base64ToBytes, bytesToBase64, resamplePcm16, wavFromPcm16 } from './pcm';

describe('pcm', () => {
  it('base64 aller-retour, y compris au-delà d’une tranche', () => {
    const bytes = new Uint8Array(70_000).map((_, i) => (i * 7) % 256);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });

  it('rééchantillonne linéairement', () => {
    const input = new Int16Array([0, 1000, 2000, 3000]);
    const out = resamplePcm16(input, 48_000, 24_000);
    expect(Array.from(out)).toEqual([0, 2000]);
    expect(resamplePcm16(input, 24_000, 24_000)).toBe(input);
  });

  it('écrit un en-tête WAV valide', () => {
    const wav = wavFromPcm16([new Uint8Array([1, 2, 3, 4])], 24_000);
    expect(String.fromCharCode(...wav.subarray(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.subarray(36, 40))).toBe('data');
    const view = new DataView(wav.buffer);
    expect(view.getUint32(24, true)).toBe(24_000);
    expect(view.getUint32(40, true)).toBe(4);
    expect(wav.length).toBe(48);
  });

  it('libère un premier segment court puis des segments plus longs', () => {
    const seg = new SegmentBuffer(24_000, 0.5, 1);
    const quarter = new Uint8Array(24_000 * 2 * 0.25); // 0,25 s
    expect(seg.push(quarter)).toBeNull();
    expect(seg.push(quarter)).not.toBeNull(); // 0,5 s → premier segment
    expect(seg.push(quarter)).toBeNull();
    expect(seg.push(quarter)).toBeNull();
    expect(seg.push(quarter)).toBeNull();
    expect(seg.push(quarter)).not.toBeNull(); // 1 s → deuxième
    expect(seg.flush()).toBeNull();
    seg.push(quarter);
    expect(seg.flush()?.length).toBe(44 + quarter.length);
  });
});
