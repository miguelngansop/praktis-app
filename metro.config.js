const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
// Les migrations Drizzle sont importées comme des fichiers .sql.
config.resolver.sourceExts.push('sql');
// Le banc E2E iOS écrit captures et vidéos pendant les tests : Metro ne doit ni les indexer
// ni recharger l'app (bandeau « Refreshing… ») à chaque fichier écrit.
config.resolver.blockList = [
  new RegExp(`^${path.resolve(__dirname, 'e2e').replace(/[/\\]/g, '[/\\\\]')}[/\\\\].*`),
];

module.exports = config;
