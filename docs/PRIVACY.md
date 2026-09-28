# Politique de confidentialité — Praktis

_Dernière mise à jour : 18 septembre 2026_

Praktis est une application de pratique orale. Elle a été conçue pour que tes données restent sur ton téléphone.

## Ce que l'app enregistre

- **Tes entraînements** (contexte, textes, planning) et **tes sessions** (durées, ressentis) sont stockés dans une base de données locale sur ton appareil.
- **Tes enregistrements vocaux** (les prises) sont des fichiers audio stockés sur ton appareil, uniquement si l'option « M'enregistrer à chaque session » est activée. Ils ne quittent jamais le téléphone.
- **Ton compte** ne contient que ton adresse e-mail (ou l'identifiant fourni par Apple ou Google). Il sert à retrouver ton solde de crédits IA et ton abonnement d'un téléphone à l'autre. Aucune autre donnée personnelle (nom, position) n'est collectée.

## Compte et abonnement

- L'authentification est assurée par **Clerk** (clerk.com), qui stocke ton adresse e-mail et tes sessions.
- Les abonnements **Praktis Pro** sont gérés par **RevenueCat** (revenuecat.com) et par l'App Store ou Google Play ; ni l'éditeur ni ces services n'ont accès à ta carte bancaire. RevenueCat ne reçoit que l'identifiant de ton compte et l'état de ton abonnement.

## Ce qui est envoyé à un serveur

Pour écrire, reformuler ou modifier ton texte, ton **contexte** ou le texte lui-même est envoyé à un service relais opéré par l'éditeur, qui le transmet à l'API OpenAI et te renvoie la réponse. Ce relais :

- ne stocke pas le contenu de tes demandes ;
- journalise uniquement la route appelée, la latence et le code d'erreur ;
- reçoit ton jeton de session et un identifiant d'appareil anonyme (généré aléatoirement à l'installation), uniquement pour compter tes crédits IA du jour (par compte).

Pour lire ton texte à voix haute, **ce texte** est envoyé, par le même relais, à l'API de synthèse vocale d'OpenAI ; l'audio reçu est conservé sur ton téléphone pour ne pas être régénéré. La transcription de ta dictée utilise la reconnaissance vocale native du téléphone ; selon le système et la langue, elle peut s'exécuter sur l'appareil ou via les serveurs d'Apple ou de Google.

## Permissions

- **Micro** : pour dicter ton contexte et enregistrer tes prises.
- **Reconnaissance vocale** : pour transcrire ce que tu dis.
- **Notifications** : pour tes rappels de répétition aux heures que tu choisis.

## Suppression

Supprimer un entraînement efface son texte, ses sessions et ses enregistrements. Désinstaller l'app supprime toutes les données locales.

**Ton compte se supprime depuis l'app** : Réglages → Supprimer mon compte. Ton compte et ton solde de crédits sont alors effacés définitivement, sans passer par nous. Tes entraînements et tes prises restent sur ce téléphone ; un abonnement en cours se gère depuis l'App Store ou Google Play. Le même écran permet simplement de te déconnecter.

## Contact

Pour toute question : contact@softlydesign.com
