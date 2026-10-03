/* Mock Jest d'expo-router : routeur espion + paramètres injectables. */
import React from 'react';

export const router = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  dismissAll: jest.fn(),
  navigate: jest.fn(),
  canGoBack: jest.fn(() => false),
};
export const useRouter = () => router;

/** État de pile simulé (routes précédentes), pour les écrans qui regardent d'où l'on vient. */
let navState: { index: number; routes: { name: string; params?: object }[] } | undefined;
export const __setNavState = (s: typeof navState) => {
  navState = s;
};
export const useNavigation = () => ({ getState: () => navState });

let params: Record<string, string> = {};
export const __setParams = (p: Record<string, string>) => {
  params = p;
};
export const useLocalSearchParams = () => params;
export const useFocusEffect = (cb: () => void | (() => void)) => {
  React.useEffect(cb, [cb]);
};
export const Stack = Object.assign(
  ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  {
    Screen: () => null,
    Protected: ({ children }: { children?: React.ReactNode; guard: boolean }) => <>{children}</>,
  },
);
export const Tabs = Object.assign(
  ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  { Screen: () => null },
);
export const Link = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
