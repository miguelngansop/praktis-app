export const makeRedirectUri = ({ scheme, path }: { scheme?: string; path?: string }) =>
  `${scheme ?? 'exp'}://${path ?? ''}`;
