import { FlatCompat } from '@eslint/eslintrc';
import reactHooks from 'eslint-plugin-react-hooks';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  { ignores: ['.next/**', '.next-e2e/**', 'node_modules/**', 'next-env.d.ts', 'lib/db/migrations/**'] },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  reactHooks.configs.flat.recommended,
  {
    // Existing code predates the linter; surface these as warnings instead of blocking.
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      'prefer-const': 'warn',
      'react-hooks/set-state-in-effect': 'warn'
    }
  }
];

export default config;
