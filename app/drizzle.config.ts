// drizzle.config.ts
//
// Configuración de drizzle-kit para crear/actualizar las tablas a partir del
// esquema declarado en src/main/db/schema.ts.
//
// dbCredentials.url apunta a la misma ruta de desarrollo que usa
// src/main/db/client.ts (ver resolveDbPath) cuando la app NO está
// empaquetada. Si esta ruta cambia en un lado, debe cambiar en el otro.
//
// Uso (ver context/04-planificacion/plan-migraciones-produccion.md):
//   npx drizzle-kit generate   (o "npm run db:generate") — genera un archivo
//                               SQL de migración en ./resources/migrations
//                               a partir de los cambios en schema.ts. Hay que
//                               comitear ese archivo junto con el cambio de
//                               schema: sin él, la app empaquetada arranca
//                               con un schema desactualizado (ver
//                               src/main/db/client.ts, aplicarMigraciones).
//
// IMPORTANTE: ya no se usa "drizzle-kit push" para tocar el schema de
// desarrollo. push aplica los cambios directo contra la base sin dejar
// ningún registro, así que un cambio hecho con push nunca llega a la base
// de producción (la de la notebook del taller), que solo corre las
// migraciones generadas acá.
//
// "out" apunta a ./resources/migrations (no a src/main/db/migrations) a
// propósito: electron-builder.yml excluye todo "src/*" del paquete final,
// pero "resources/**" ya está en asarUnpack, así que los .sql generados
// acá quedan accesibles como archivos sueltos en el ejecutable, sin tener
// que agregar una excepción puntual para src/main/db/migrations.

import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: './src/main/db/schema.ts',
  out: './resources/migrations',
  dialect: 'postgresql',
  driver: 'pglite',
  dbCredentials: {
    url: './.data/pglite-dev'
  }
})
