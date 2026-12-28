import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: path('client'),
  base: './',
  // Porta e host abertos para testar no celular pela rede Wi-Fi.
  server: { host: true, port: 5173, fs: { allow: [path('.')] } },
  build: {
    outDir: path('dist'),
    emptyOutDir: true,
    rollupOptions: { input: [path('client/index.html'), path('client/simulador.html')] },
  },
  test: { root: path('.'), include: ['tests/**/*.test.ts'] },
});
