import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The app imports the logic from ../engine and ../models (and ./src/signs); it never copies it.
// The dev server must be allowed to read the parent folder for that.
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  base: './', // a static build that works from any folder
  server: { fs: { allow: ['..'] } },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      // two pages: the app and the threshold-tuning tool (tools/tune.html)
      input: { main: here('./index.html'), tune: here('./tools/tune.html') },
    },
  },
});
