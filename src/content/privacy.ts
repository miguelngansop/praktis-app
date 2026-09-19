/** Politique de confidentialité affichée dans l'app (miroir de docs/PRIVACY.md). */
export const PRIVACY_SECTIONS: { title: string; body: string }[] = [
  {
    title: "Ce que l'app enregistre",
    body: "Tes entraînements (contexte, modèles, planning) et tes sessions (durées, ressentis) sont stockés dans une base de données locale sur ton appareil.\n\nTes enregistrements vocaux sont des fichiers audio stockés sur ton appareil, uniquement si l'option « M'enregistrer à chaque session » est activée. Ils ne quittent jamais le téléphone.\n\nTon compte Praktis ne contient que ton adresse e-mail (ou l'identifiant fourni par Apple ou Google). Il sert à retrouver ton solde de crédits IA et ton abonnement d'un téléphone à l'autre. Aucune autre donnée personnelle (nom, position) n'est collectée.",
  },
  {
    title: 'Compte et abonnement',
    body: "L'authentification est assurée par Clerk (clerk.com), qui stocke ton adresse e-mail et tes sessions. Les abonnements Praktis Pro sont gérés par RevenueCat (revenuecat.com) et par l'App Store ou Google Play ; ni l'éditeur ni ces services n'ont accès à ta carte bancaire. RevenueCat ne reçoit que l'identifiant de ton compte et l'état de ton abonnement.",
  },
  {
    title: 'Ce qui est envoyé à un serveur',
    body: "Pour générer, reformuler ou modifier un modèle, le texte de ton contexte ou du modèle est envoyé à un service relais opéré par l'éditeur, qui le transmet à l'API OpenAI et te renvoie la réponse. Ce relais ne stocke pas le contenu de tes demandes, journalise uniquement la route, la latence et le code d'erreur, et reçoit ton jeton de session ainsi qu'un identifiant d'appareil anonyme, uniquement pour compter tes crédits IA du jour.\n\nPour lire le modèle à voix haute, le texte du modèle est envoyé, par le même relais, à l'API de synthèse vocale d'OpenAI ; l'audio reçu est conservé sur ton téléphone. La transcription de ta dictée utilise la reconnaissance vocale native du téléphone.",
  },
  {
    title: 'Permissions',
    body: 'Micro : pour dicter ton contexte et enregistrer tes prises.\nReconnaissance vocale : pour transcrire ce que tu dis.\nNotifications : pour tes rappels de répétition aux heures que tu choisis.',
  },
  {
    title: 'Suppression',
    body: "Supprimer un entraînement efface son modèle, ses sessions et ses enregistrements. Désinstaller l'app supprime toutes les données locales. Pour supprimer ton compte, écris à l'adresse ci-dessous.",
  },
  { title: 'Contact', body: 'contact@softlydesign.com' },
];
