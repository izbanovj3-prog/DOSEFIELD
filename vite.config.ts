import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// The GitHub Pages project site is served from /DOSEFIELD/, so the PRODUCTION build needs
// that base path (assets + the dose worker resolve relative to it). Dev stays at '/'.
// Deployment is automated by .github/workflows/deploy.yml — no manual build/upload.
// Three entry pages: the dosimeter (index.html), Methods & Limitations (methods.html) and Evidence (evidence.html).
// `vite preview` serves that production build, so it needs the same base (it runs as command 'serve').
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/DOSEFIELD/' : '/',
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        methods: fileURLToPath(new URL('./methods.html', import.meta.url)),
        evidence: fileURLToPath(new URL('./evidence.html', import.meta.url)),
      },
    },
  },
  // vitest: drop GIT_DIR & co. inherited from a parent git process (test/setup/isolateGit.ts)
  test: {
    setupFiles: ['test/setup/isolateGit.ts'],
  },
}));
