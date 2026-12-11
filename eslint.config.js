// Flat config for ESLint 9. Scoped to `src`; demo + library share rules.
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'public/**'],
  },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Tests and small scratch refs use leading underscore to opt out.
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      // Reducer action maps and discriminated-union helpers legitimately use `any`
      // in only a handful of places; enable but drop to warn until those are typed.
      '@typescript-eslint/no-explicit-any': 'warn',
      // react-hooks/refs (new in plugin v7) flags the standard React 18 pattern
      // of mirroring a callback / prop into a ref via `ref.current = value`
      // during render. The pattern is intentional throughout this codebase —
      // see e.g. hooks/useLayoutApi.ts — and the components work correctly
      // under StrictMode. Disable until the codebase migrates to a
      // React-19-only ref strategy.
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/set-state-in-render': 'off',
      // Same rationale as `react-hooks/refs`: flags intentional in-render
      // ref mirroring, including the shared-tree-ref pattern that lets
      // cross-tab synchronous `run()`s see each other's filesystem writes.
      'react-hooks/immutability': 'off',
    },
  },
);
