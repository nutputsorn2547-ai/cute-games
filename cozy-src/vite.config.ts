import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The site is plain GitHub Pages (no CI build), so the built game is committed
// to ../cozy/ next to the other games. Relative base keeps it working at any path.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: '../cozy',
    emptyOutDir: true,
    // three.js + drei is the bulk (~340 kB gzip); the 3D scene chunk loads after the UI
    chunkSizeWarningLimit: 1600,
  },
  test: { environment: 'node' },
} as any);
