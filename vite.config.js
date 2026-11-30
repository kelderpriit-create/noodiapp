import { defineConfig } from 'vite';

// GitHub Pages teenindab saiti alamkaustast, seepärast suhtelised teed.
export default defineConfig({
  base: './',
  build: { outDir: 'docs', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
});
