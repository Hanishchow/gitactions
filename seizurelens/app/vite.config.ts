import { defineConfig } from 'vite';

// The app imports the logic from ../engine and ../models (and ./src/signs); it never copies it.
// The dev server must be allowed to read the parent folder for that.
export default defineConfig({
  base: './', // a static build that works from any folder
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2022', sourcemap: false },
});
