import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Chemins relatifs : le même build marche à la racine (Vercel) ou sous /game/ (VPS).
export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: { accueil: resolve('index.html'), largue: resolve('largue/index.html') } },
  },
});
