const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Les migrations Drizzle sont importées comme des fichiers .sql.
config.resolver.sourceExts.push('sql');

module.exports = config;
