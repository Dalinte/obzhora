import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const { name } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { name: string }

// base './' нужен для GitHub Pages: игра лежит не в корне домена.
export default defineConfig(({ mode }) => ({
  base: './',
  // Имя игры стоит перед каждым именем в хранилище браузера, см. own() в src/app/save.ts.
  define: { __GAME__: JSON.stringify(name) },
  build: {
    target: 'es2023',
    chunkSizeWarningLimit: 900,
    // Витрина моделей и проба зверя нужны только в рабочей сборке, в выпуск она не попадает.
    rollupOptions: { input: mode === 'work' ? ['index.html', 'models.html', 'beast.html'] : ['index.html'] },
  },
}))
