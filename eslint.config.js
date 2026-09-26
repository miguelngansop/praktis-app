// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettier = require('eslint-config-prettier');

module.exports = defineConfig([
  expoConfig,
  prettier,
  {
    ignores: [
      'dist/*',
      'design/*',
      'proxy/*',
      'mcp/*',
      'src/db/migrations/*',
      '.expo/*',
      'coverage/*',
      // Skills d'agents (templates d'autres frameworks), pas du code de l'app.
      '.agents/*',
      '.claude/*',
    ],
  },
  {
    rules: {
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
]);
