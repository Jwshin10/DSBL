const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

const content = {
  regex: '(^|/)db/memories$',
  message: 'Memory content comes only from services/unlockGate. See SPEC.md section 6.',
};

module.exports = defineConfig([
  expo,
  { ignores: ['.expo/**', 'dist/**', 'expo-env.d.ts'] },
  {
    // Screens never query memories: the gate decides what they may see.
    files: ['src/app/**', 'src/features/**', 'src/ui/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [content, { regex: '^@/db/', message: 'Screens go through services/app.' }],
      }],
    },
  },
  {
    // Pure logic: no phone, no framework, and time comes in as an argument.
    files: ['src/core/**'],
    ignores: ['**/__tests__/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: '^(?!\\.\\.?/)', message: 'core/ imports nothing from outside core/.' }] }],
      'no-restricted-properties': ['error', { object: 'Date', property: 'now', message: 'Take the time as an argument.' }],
    },
  },
]);
