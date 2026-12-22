import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5173, strictPort: true },
  build: {
    target: 'es2022',
    // Babylon.js is large and is only loaded when a match starts.
    chunkSizeWarningLimit: 1600,
  },
});
