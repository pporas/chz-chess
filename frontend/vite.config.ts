import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: process.env.API_TARGET ?? 'http://localhost:8787',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        // 체스 라이브러리는 게임/기보 화면에서만 불러오도록 따로 묶는다.
        // react/jsx-runtime이 체스 청크로 들어가면 첫 화면이 체스 청크까지 받게 되므로 경로로 나눈다.
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (/[\\/]node_modules[\\/](chess\.js|react-chessboard|react-dnd[^\\/]*|dnd-core)[\\/]/.test(id)) return 'chess';
          if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler|@remix-run)[\\/]/.test(id)) return 'vendor';
        },
      },
    },
  },
});