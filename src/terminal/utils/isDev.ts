/** True in development builds. Uses `process.env.NODE_ENV` rather than
 *  `import.meta.env.DEV` because Vite's library-mode build (`npm run build`)
 *  replaces `import.meta.env.DEV` with `false` — so any dev-only warnings
 *  guarded that way never reach the published package. `process.env.NODE_ENV`
 *  is left untouched by the lib build and is replaced by each consuming
 *  app's own bundler (webpack, Vite, Next, …) at their build time.
 *
 *  The `typeof process` guard keeps the reference safe when the library
 *  runs in a pure-browser context where `process` isn't defined (via a
 *  CDN script tag, for example). */
declare const process: { env?: { NODE_ENV?: string } } | undefined;

export const isDev: boolean = (
  typeof process !== 'undefined' &&
  process?.env?.NODE_ENV !== 'production'
);
