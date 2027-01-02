import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const config = [
  { ignores: ['.next/**', '**/.netlify/**', 'next-env.d.ts', 'node_modules/**'] },
  ...nextVitals,
  ...nextTs,
  {
    files: ['src/**/*.tsx'],
    rules: {
      // Ground rule: every user-facing string lives in packages/i18n. Brand name and symbols are allowed.
      'react/jsx-no-literals': [
        'error',
        {
          noStrings: false,
          ignoreProps: true,
          allowedStrings: ['freevisly', '$', '·', '—', '–', ':'],
        },
      ],
    },
  },
];

export default config;
