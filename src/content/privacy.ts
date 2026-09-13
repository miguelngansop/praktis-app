/** Politique de confidentialité affichée dans l'app (miroir de docs/PRIVACY.md). */
export const PRIVACY_SECTIONS: { title: string; body: string }[] = [
  {
    title: "Ce que l'app enregistre",
    body: "Tes entraînements (contexte, modèles, planning) et tes sessions (durées, ressentis) sont stockés dans une base de données locale sur ton appareil.\n\nTes enregistrements vocaux sont des fichiers audio stockés sur ton appareil, uniquement si l'option « M'enregistrer à chaque session » est activée. Ils ne quittent jamais le téléphone.\n\nAucun compte n'est nécessaire. Aucune donnée personnelle (nom, e-mail, position) n'est collectée.",
  },
  {
    title: 'Ce qui est envoyé à un serveur',
    body: "Pour générer, reformuler ou modifier un modèle, le texte de ton contexte ou du modèle est envoyé à un service relais opéré par l'éditeur, qui le transmet à l'API Claude (Anthropic) et te renvoie la réponse. Ce relais ne stocke pas le contenu de tes demandes, journalise uniquement la route, la latence et le code d'erreur, et reçoit un identifiant d'appareil anonyme servant uniquement à limiter le nombre d'appels par jour.\n\nPour lire le modèle à voix haute, le texte du modèle est envoyé, par le même relais, à l'API de synthèse vocale d'OpenAI ; l'audio reçu est conservé sur ton téléphone. La transcription de ta dictée utilise la reconnaissance vocale native du téléphone.",
  },
  {
    title: 'Permissions',
    body: 'Micro : pour dicter ton contexte et enregistrer tes prises.\nReconnaissance vocale : pour transcrire ce que tu dis.\nNotifications : pour tes rappels de répétition aux heures que tu choisis.',
  },
  {
    title: 'Suppression',
    body: "Supprimer un entraînement efface son modèle, ses sessions et ses enregistrements. Désinstaller l'app supprime toutes les données locales.",
  },
  { title: 'Contact', body: 'contact@softlydesign.com' },
];
