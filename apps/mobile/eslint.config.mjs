import react from 'eslint-plugin-react';
import root from '../../eslint.config.mjs';

export default [
  ...root,
  { ignores: ['.expo/**', '.expo-export/**', 'expo-env.d.ts'] },
  {
    files: ['app/**/*.tsx', 'src/**/*.tsx'],
    plugins: { react },
    rules: {
      // Every user-facing string lives in packages/i18n (same rule as the web app).
      'react/jsx-no-literals': [
        'error',
        { noStrings: false, ignoreProps: true, allowedStrings: ['TravelApp', '✓', '→', '•'] },
      ],
    },
  },
];
