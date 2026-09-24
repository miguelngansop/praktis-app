import type { LibraryItemInput } from '../library.js';

/** Textes A1 valides (≈ 11–14 s à voix haute) pour les tests de la bibliothèque. */
export const hello: LibraryItemInput = {
  id: 'en-meet-hello',
  level: 'A1',
  theme: 'meet',
  accent: 'en-US',
  title: 'Dire bonjour',
  situation: 'Tu salues quelqu’un que tu croises tous les jours.',
  text: 'Hi there! Good morning. How are you doing today? I hope you have a really good day. See you tomorrow, same time, same place. Take care!',
  translation:
    'Salut ! Bonjour. Comment ça va aujourd’hui ? J’espère que tu passes une très bonne journée. À demain, même heure, même endroit. Prends soin de toi !',
  keyPhrase: 'How are you doing',
  publishedAt: '2026-09-20',
};

export const coffee: LibraryItemInput = {
  id: 'en-out-coffee',
  level: 'A1',
  theme: 'out',
  accent: 'en-US',
  title: 'Commander un café',
  situation: 'Tu commandes un café au comptoir, avant le travail.',
  text: 'Good morning! Can I have a small coffee with milk, please? No sugar, thank you. And one of those croissants too. Is it okay to pay by card? Great, thanks a lot. Have a nice day!',
  translation:
    'Bonjour ! Je peux avoir un petit café au lait, s’il vous plaît ? Sans sucre, merci. Et un de ces croissants aussi. Je peux payer par carte ? Parfait, merci beaucoup. Bonne journée !',
  keyPhrase: 'Can I have',
  publishedAt: '2026-09-21',
};

export const bus: LibraryItemInput = {
  id: 'en-travel-bus',
  level: 'A1',
  theme: 'travel',
  accent: 'en-US',
  title: 'Prendre le bus',
  situation: 'Tu demandes au chauffeur si le bus va au centre-ville.',
  text: 'Excuse me, does this bus go downtown? I need to get to the main station. How much is a ticket? Okay, one ticket, please. Could you tell me when we get there? Thank you so much.',
  translation:
    'Excusez-moi, ce bus va au centre-ville ? Je dois aller à la gare centrale. Combien coûte un billet ? D’accord, un billet, s’il vous plaît. Vous pourriez me dire quand on arrive ? Merci beaucoup.',
  keyPhrase: 'does this bus go',
  publishedAt: '2026-09-22',
};

export const fileOf = (items: LibraryItemInput[], version = 1) => ({
  language: 'en',
  version,
  items,
});
