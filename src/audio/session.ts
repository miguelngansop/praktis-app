import { setAudioModeAsync } from 'expo-audio';

import { log } from '@/lib/log';

/**
 * Session audio iOS : un seul endroit pour la régler, avant chaque lecture, enregistrement ou appel.
 *
 * Pourquoi : la dictée (reconnaissance vocale) passe la session en `playAndRecord` + mode
 * `measurement`, qui baisse fortement le volume de sortie, et ne la rend pas en s'arrêtant ;
 * WebRTC la passe en mode `voiceChat` sans haut-parleur (la voix sort de l'écouteur d'appel).
 * Or expo-audio ne remet le mode à `default` que lorsque la catégorie n'a aucune option : avec son
 * mixage par défaut (`mixWithOthers`), le mode « mesure » restait en place et toutes les lectures
 * suivantes — modèle, prise, extrait — partaient au volume réduit.
 */

/**
 * Lecture : catégorie `playback` sans option, donc mode remis à `default` (volume plein, haut-parleur).
 * `doNotMix` : l'écoute du modèle interrompt la musique en cours, comme un podcast.
 */
export async function preparePlayback(): Promise<void> {
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      allowsRecording: false,
      interruptionMode: 'doNotMix',
    });
  } catch (e) {
    log.handled(e, { where: 'audio.preparePlayback' });
  }
}

/**
 * Enregistrement d'une prise : d'abord la lecture (qui remet le mode à `default`), puis
 * `playAndRecord` + haut-parleur. La seconde étape garde le mode en place : sans la première, une
 * dictée faite juste avant laissait le micro en mode « mesure » (sans gain automatique).
 */
export async function prepareRecording(): Promise<void> {
  await preparePlayback();
  await setAudioModeAsync({
    playsInSilentMode: true,
    allowsRecording: true,
    interruptionMode: 'doNotMix',
  });
}

/**
 * Conversation en direct, une fois WebRTC lancé : ajoute le haut-parleur (`defaultToSpeaker`) à
 * la catégorie sans toucher au mode `voiceChat` qu'il a posé (annulation d'écho). Sans cela,
 * la voix du partenaire sortait de l'écouteur d'appel, presque inaudible téléphone en main.
 */
export async function routeCallToSpeaker(): Promise<void> {
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      allowsRecording: true,
      interruptionMode: 'doNotMix',
    });
  } catch (e) {
    log.handled(e, { where: 'audio.routeCallToSpeaker' });
  }
}
