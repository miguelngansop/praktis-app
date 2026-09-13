import { meteringToLevel } from './recorder';
import { mergeTranscript } from './stt';
import { countWords, estimateDurationSec, guessGender, wordIndexAtChar } from './tts';

describe('tts helpers', () => {
  it('estimateDurationSec ≈ 2,5 mots/s, ajusté par la vitesse', () => {
    const text = 'mot '.repeat(75);
    expect(countWords(text)).toBe(75);
    expect(estimateDurationSec(text)).toBe(30);
    expect(estimateDurationSec(text, 1.25)).toBe(24);
    expect(estimateDurationSec('', 1)).toBe(1);
  });
  it('wordIndexAtChar', () => {
    const t = 'Bonjour, je suis Miguel.';
    expect(wordIndexAtChar(t, 0)).toBe(0);
    expect(wordIndexAtChar(t, 9)).toBe(1);
    expect(wordIndexAtChar(t, 17)).toBe(3);
  });
  it('guessGender via le nom de la voix', () => {
    expect(
      guessGender({
        identifier: 'com.apple.voice.compact.en-US.Samantha',
        name: 'Samantha',
        language: 'en-US',
        quality: 'Default',
      }),
    ).toBe('female');
    expect(
      guessGender({
        identifier: 'com.apple.voice.compact.en-GB.Daniel',
        name: 'Daniel',
        language: 'en-GB',
        quality: 'Default',
      }),
    ).toBe('male');
    expect(
      guessGender({ identifier: 'x', name: 'Voice 3', language: 'ja-JP', quality: 'Default' }),
    ).toBe('custom');
  });
});

describe('recorder / stt helpers', () => {
  it('meteringToLevel borne dans 0–1', () => {
    expect(meteringToLevel(undefined)).toBe(0);
    expect(meteringToLevel(-160)).toBe(0);
    expect(meteringToLevel(-25)).toBe(0.5);
    expect(meteringToLevel(0)).toBe(1);
  });
  it('mergeTranscript', () => {
    expect(mergeTranscript('', 'bonjour')).toBe('bonjour');
    expect(mergeTranscript('bonjour', ' tout le monde ')).toBe('bonjour tout le monde');
    expect(mergeTranscript('a', '')).toBe('a');
  });
});
