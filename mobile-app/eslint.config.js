const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  globalIgnores(['.expo/**', 'dist/**']),
  expoConfig,
  {
    files: ['scripts/*.test.cjs'],
    languageOptions: {
      globals: { __dirname: 'readonly', Buffer: 'readonly' },
    },
  },
]);
