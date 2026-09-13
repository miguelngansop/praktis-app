# Politique de confidentialité — Praktis

*Dernière mise à jour : 13 septembre 2026*

Praktis est une application de pratique orale. Elle a été conçue pour que tes données restent sur ton téléphone.

## Ce que l'app enregistre

- **Tes entraînements** (contexte, modèles, planning) et **tes sessions** (durées, ressentis) sont stockés dans une base de données locale sur ton appareil.
- **Tes enregistrements vocaux** (les prises) sont des fichiers audio stockés sur ton appareil, uniquement si l'option « M'enregistrer à chaque session » est activée. Ils ne quittent jamais le téléphone.
- **Aucun compte** n'est nécessaire. Aucune donnée personnelle (nom, e-mail, position) n'est collectée.

## Ce qui est envoyé à un serveur

Pour générer, reformuler ou modifier un modèle, le **texte** de ton contexte ou du modèle est envoyé à un service relais opéré par l'éditeur, qui le transmet à l'API Claude (Anthropic) et te renvoie la réponse. Ce relais :

- ne stocke pas le contenu de tes demandes ;
- journalise uniquement la route appelée, la latence et le code d'erreur ;
- reçoit un identifiant d'appareil anonyme (généré aléatoirement à l'installation) servant uniquement à limiter le nombre d'appels par jour.

Pour lire le modèle à voix haute, le **texte du modèle** est envoyé, par le même relais, à l'API de synthèse vocale d'OpenAI ; l'audio reçu est conservé sur ton téléphone pour ne pas être régénéré. La transcription de ta dictée utilise la reconnaissance vocale native du téléphone ; selon le système et la langue, elle peut s'exécuter sur l'appareil ou via les serveurs d'Apple ou de Google.

## Permissions

- **Micro** : pour dicter ton contexte et enregistrer tes prises.
- **Reconnaissance vocale** : pour transcrire ce que tu dis.
- **Notifications** : pour tes rappels de répétition aux heures que tu choisis.

## Suppression

Supprimer un entraînement efface son modèle, ses sessions et ses enregistrements. Désinstaller l'app supprime toutes les données locales.

## Contact

Pour toute question : contact@softlydesign.com
