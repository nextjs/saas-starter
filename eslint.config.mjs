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
  },
  {
    // .claude/rules/common/coding-style.md limits.
    rules: {
      'max-lines': ['error', { max: 800, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 50, skipBlankLines: true, skipComments: true }],
      'max-depth': ['error', 4],
      'no-console': ['error', { allow: ['warn', 'error'] }]
    }
  },
  {
    // Tests may exceed size limits; the pgView builders are declarative SQL views.
    files: ['tests/**', 'lib/db/schema/quotes-orders.ts'],
    rules: { 'max-lines-per-function': 'off' }
  },
  {
    files: ['tests/**'],
    rules: { 'max-lines': 'off' }
  },
  {
    // CLI scripts report progress on the console.
    files: ['lib/db/seed.ts', 'lib/db/setup.ts'],
    rules: { 'no-console': 'off' }
  }
];

export default config;
