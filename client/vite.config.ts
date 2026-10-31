import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  root: path.resolve(__dirname),
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true },
  server: {
    fs: { allow: [path.resolve(__dirname, '..')] }, // доступ к ../shared
    proxy: {
      '/admin/api': 'http://localhost:3000',
      '/f': 'http://localhost:3000',
      '/health': 'http://localhost:3000'
    }
  }
});
