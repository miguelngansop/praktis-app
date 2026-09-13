/* Mock Jest d'expo-crypto sur node:crypto. */
import { createHash, randomUUID as nodeRandomUUID } from 'node:crypto';

export const CryptoDigestAlgorithm = { SHA256: 'SHA-256', SHA512: 'SHA-512' };
export const randomUUID = () => nodeRandomUUID();
export async function digestStringAsync(algorithm: string, data: string): Promise<string> {
  return createHash(algorithm.replace('-', '').toLowerCase()).update(data).digest('hex');
}
