import { defineConfig } from 'vite';

// Relative base so the build works under https://gh.tschieber.de/<repo>/
export default defineConfig({
  base: './',
  server: { allowedHosts: ['.localhost'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
