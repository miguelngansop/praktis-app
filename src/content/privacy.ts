/** Politique de confidentialité affichée dans l'app (miroir de docs/PRIVACY.md). */
export const PRIVACY_SECTIONS: { title: string; body: string }[] = [
  {
    title: "Ce que l'app enregistre",
    body: "Tes entraînements (contexte, textes, planning) et tes sessions (durées, ressentis) sont stockés dans une base de données locale sur ton appareil.\n\nTes enregistrements vocaux sont des fichiers audio stockés sur ton appareil, uniquement si l'option « M'enregistrer à chaque session » est activée. Ils ne quittent jamais le téléphone.\n\nTon compte Praktis ne contient que ton adresse e-mail (ou l'identifiant fourni par Apple ou Google). Il sert à retrouver ton solde de crédits IA et ton abonnement d'un téléphone à l'autre. Aucune autre donnée personnelle (nom, position) n'est collectée.",
  },
  {
    title: 'Compte et abonnement',
    body: "L'authentification est assurée par Clerk (clerk.com), qui stocke ton adresse e-mail et tes sessions. Les abonnements Praktis Pro sont gérés par RevenueCat (revenuecat.com) et par l'App Store ou Google Play ; ni l'éditeur ni ces services n'ont accès à ta carte bancaire. RevenueCat ne reçoit que l'identifiant de ton compte et l'état de ton abonnement.",
  },
  {
    title: 'Ce qui est envoyé à OpenAI',
    body: "Praktis s'appuie sur OpenAI (openai.com) pour écrire tes textes, leur donner une voix et jouer ton partenaire de conversation. Rien ne part tant que tu n'utilises pas l'une de ces fonctions, et tu l'acceptes au premier lancement.\n\nÉcrire, reformuler ou modifier un texte : le contexte que tu décris (tapé ou dicté) et le texte en cours passent par un serveur relais opéré par l'éditeur, qui les transmet à l'API d'OpenAI et te renvoie la réponse.\n\nÉcouter un texte : le texte passe par le même relais vers la synthèse vocale d'OpenAI.\n\nConversation en direct : ta voix part directement de ton téléphone vers OpenAI, qui la transcrit et répond à voix haute. Pour préparer la conversation, le relais transmet à OpenAI le titre de l'entraînement, ton contexte et ton texte ; lui-même ne reçoit pas ta voix.\n\nD'après les conditions de son API, OpenAI n'utilise pas ces données pour entraîner ses modèles et peut les conserver jusqu'à 30 jours pour lutter contre les abus.",
  },
  {
    title: 'Ce que le relais garde, et combien de temps',
    body: "Les réponses de l'IA (textes écrits ou reformulés) restent en mémoire sur le relais pendant une heure au plus, pour ne pas refacturer une demande répétée (un « Réessayer », une double tape). Elles ne sont pas écrites sur disque et disparaissent au redémarrage du serveur.\n\nL'audio synthétisé à partir de tes textes est conservé sur le disque du relais, dans un cache limité à 200 Mo partagé par tous les utilisateurs : les fichiers les plus anciens sont effacés en premier. Il sert à ne pas synthétiser deux fois le même texte. Une copie est aussi gardée sur ton téléphone.\n\nLe relais reçoit ton jeton de session et un identifiant d'appareil anonyme, uniquement pour compter tes crédits IA du jour. Son journal ne contient que la route appelée, la durée et le code d'erreur, jamais le contenu de tes demandes.",
  },
  {
    title: 'Ce qui reste sur ton téléphone',
    body: "La dictée de ton contexte utilise la reconnaissance vocale du téléphone : selon l'appareil, Apple ou Google peut la traiter sur ses serveurs. Tes prises de voix (quand tu t'enregistres en répétant) ne quittent jamais le téléphone.\n\nAucune donnée n'est revendue, utilisée pour de la publicité ou pour te suivre d'une app à l'autre.",
  },
  {
    title: 'Permissions',
    body: 'Micro : pour dicter ton contexte et enregistrer tes prises.\nReconnaissance vocale : pour transcrire ce que tu dis.\nNotifications : pour tes rappels de répétition aux heures que tu choisis.',
  },
  {
    title: 'Suppression',
    body: "Supprimer un entraînement efface son texte, ses sessions et ses enregistrements. Désinstaller l'app supprime toutes les données locales.\n\nTon compte se supprime depuis cette app : Réglages → Supprimer mon compte. Ton compte et ton solde de crédits sont alors effacés définitivement. Tes entraînements et tes prises restent sur ce téléphone ; un abonnement en cours se gère depuis l'App Store ou Google Play.",
  },
  { title: 'Contact', body: 'contact@softlydesign.com' },
];
