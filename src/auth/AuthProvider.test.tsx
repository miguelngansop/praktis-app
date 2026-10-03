import { act, renderHook } from '@testing-library/react-native';

import { __setEnv } from '@/lib/env';
import { __auth } from '@/test/mocks/clerk-expo';

import { AuthProvider, OFFLINE_GRACE_MS, useSession } from './AuthProvider';

// Trousseau simulé, avec la lecture synchrone qu'utilise le repli hors ligne.
const mockKeychain = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItem: (k: string) => mockKeychain.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => {
    mockKeychain.set(k, v);
  },
  deleteItemAsync: async (k: string) => {
    mockKeychain.delete(k);
  },
}));

function mount() {
  return renderHook(() => useSession(), { wrapper: AuthProvider });
}

describe('AuthProvider hors ligne', () => {
  const initial = { ...__auth };
  let warn: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers();
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    __setEnv({ EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_x' });
    mockKeychain.clear();
  });
  afterEach(() => {
    Object.assign(__auth, initial);
    __setEnv(null);
    warn.mockRestore();
    jest.useRealTimers();
  });

  it('mémorise la session confirmée, puis la reprend si Clerk ne se charge pas', async () => {
    Object.assign(__auth, { isLoaded: true, isSignedIn: true, userId: 'user_1', email: 'a@b.c' });
    const first = mount();
    await act(async () => {});
    expect(JSON.parse(mockKeychain.get('praktis.lastSession')!)).toEqual({
      userId: 'user_1',
      email: 'a@b.c',
    });
    first.unmount();

    // Lancement suivant, sans réseau : Clerk reste « pas chargé ».
    Object.assign(__auth, { isLoaded: false, isSignedIn: false, userId: null, email: null });
    const { result } = mount();
    expect(result.current).toMatchObject({ loaded: false });
    await act(async () => {
      jest.advanceTimersByTime(OFFLINE_GRACE_MS);
    });
    expect(result.current).toMatchObject({
      loaded: true,
      signedIn: true,
      userId: 'user_1',
      offline: true,
    });
  });

  it('sans session connue, le repli mène à la connexion, jamais dans l’app', async () => {
    Object.assign(__auth, { isLoaded: false, isSignedIn: false, userId: null });
    const { result } = mount();
    await act(async () => {
      jest.advanceTimersByTime(OFFLINE_GRACE_MS);
    });
    expect(result.current).toMatchObject({ loaded: true, signedIn: false, offline: true });
  });

  it('oublie la session à la déconnexion', async () => {
    mockKeychain.set('praktis.lastSession', JSON.stringify({ userId: 'user_1', email: null }));
    Object.assign(__auth, { isLoaded: true, isSignedIn: false, userId: null });
    const { result } = mount();
    await act(async () => {});
    expect(mockKeychain.has('praktis.lastSession')).toBe(false);
    expect(result.current).toMatchObject({ loaded: true, signedIn: false });
    expect(result.current.offline).toBeUndefined();
  });
});
