import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Vite pošle všetko na /api ďalej na Node server → žiadne CORS problémy v dev režime.
    proxy: { '/api': 'http://localhost:3000' },
  },
});
