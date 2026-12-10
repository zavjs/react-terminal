declare const process: { env: { NODE_ENV?: string } };

/** True outside production. Written as the exact `process.env.NODE_ENV`
 *  expression so each consuming app's bundler replaces it at build time
 *  (Vite's library build leaves it untouched, unlike `import.meta.env.DEV`). */
export const isDev = process.env.NODE_ENV !== 'production';
