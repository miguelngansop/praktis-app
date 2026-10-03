import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

import { useCreateFlow, type MaxSeconds } from '@/store/createFlow';

/**
 * Tout ce qui découle du contexte : le modèle et ses versions, et l'éventuel texte de la
 * bibliothèque. Un contexte différent les rend caducs.
 */
function staleModel() {
  return { meta: null, versions: [], currentVersion: 0, library: null };
}

/**
 * Change le contexte du flux. S'il diffère, le modèle déjà écrit est jeté (sinon « Écrire mon
 * texte » rouvrait l'ancien texte après une correction du contexte) et la reformulation aussi :
 * l'écran Texte lit `contextPolished` en priorité, une retouche ultérieure serait ignorée.
 * `polished` : uniquement quand c'est l'IA qui fournit le nouveau contexte (« Reformuler »).
 */
export function changeContext(text: string, polished: string | null = null): void {
  const s = useCreateFlow.getState();
  if (text === s.contextText) return;
  useCreateFlow.setState({ contextText: text, contextPolished: polished, ...staleModel() });
}

/** Change la durée visée : un modèle écrit pour une autre durée n'est plus le bon. */
export function changeMaxSeconds(maxSeconds: MaxSeconds): void {
  const s = useCreateFlow.getState();
  if (maxSeconds === s.maxSeconds) return;
  useCreateFlow.setState({ maxSeconds, ...staleModel() });
}

/**
 * Verrou anti double appui pour un bouton qui pousse un écran : deux appuis rapprochés
 * empilaient deux fois l'écran suivant (deux générations IA, deux plannings). Le verrou se
 * lève quand l'écran reprend le focus, au retour depuis l'écran suivant.
 */
export function useNavigationLock(): (go: () => void) => void {
  const locked = useRef(false);
  useFocusEffect(
    useCallback(() => {
      locked.current = false;
    }, []),
  );
  return useCallback((go: () => void) => {
    if (locked.current) return;
    locked.current = true;
    go();
  }, []);
}
