#!/bin/bash
# Remet Praktis à zéro sur le simulateur démarré : base SQLite, fichiers audio,
# préférences de l'app et session Clerk (trousseau), puis recharge le bundle Metro.
# Usage : e2e/ios/reset.sh [port Metro, 8082 par défaut]
set -euo pipefail
APP=com.softlydesign.praktis
PORT=${1:-8082}
xcrun simctl terminate booted "$APP" 2>/dev/null || true
# Client de développement uniquement : masque le bouton flottant « Tools » des captures.
xcrun simctl spawn booted defaults write "$APP" EXDevMenuShowFloatingActionButton -bool NO
xcrun simctl spawn booted defaults write "$APP" EXDevMenuIsOnboardingFinished -bool YES
DATA=$(xcrun simctl get_app_container booted "$APP" data)
# On garde Library/Preferences : le client de développement y mémorise ses serveurs.
find "$DATA/Documents" "$DATA/Library/Application Support" "$DATA/Library/Caches" "$DATA/tmp" \
  -mindepth 1 -maxdepth 1 -exec rm -rf {} + 2>/dev/null || true
xcrun simctl keychain booted reset
xcrun simctl privacy booted grant microphone "$APP"
xcrun simctl openurl booted "praktis://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A${PORT}"
