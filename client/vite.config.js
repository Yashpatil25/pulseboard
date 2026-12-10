import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // In development the API runs on :5000; proxying avoids CORS and hard-coded URLs.
  server: { proxy: { '/api': 'http://localhost:5000' } },
});
