// vitest.config.ts (dentro de la carpeta app/ del repo)
//
// Configuración de Vitest (stack-tecnologico.md, sección 4: "para cubrir la
// lógica de negocio más sensible — cálculo de saldos y pagos parciales,
// permisos por rol"). Primer uso: el algoritmo de reparto automático entre
// lotes (Sprint 4, punto 1 — src/renderer/src/lib/repartoLotes.ts).
//
// Mismo alias `@renderer` que electron.vite.config.ts, por si algún test
// futuro necesita importar con esa ruta en vez de una relativa.

import { resolve } from 'path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@renderer': resolve('src/renderer/src')
    }
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Hardware de desarrollo modesto (Celeron N3060, 4 GB RAM): el
    // `beforeAll` de los tests que levantan PGlite + pushSchema puede
    // superar el hookTimeout por defecto (10s) si varios archivos corren en
    // paralelo y compiten por CPU. `fileParallelism: false` evita esa
    // contención (los archivos corren uno a la vez) y el hookTimeout más
    // alto es margen extra para una inicialización en frío lenta.
    fileParallelism: false,
    hookTimeout: 30000
  }
})
