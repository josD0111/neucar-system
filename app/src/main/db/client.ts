// src/main/db/client.ts (dentro de la carpeta app/ del repo)
//
// Inicialización de la base de datos embebida (PGlite) y del cliente Drizzle.
//
// Se usan DOS rutas distintas según el entorno:
//  - En DESARROLLO: una carpeta fija dentro del propio proyecto (.data/),
//    para que coincida exactamente con la ruta que usa "drizzle-kit push"
//    (ver drizzle.config.ts) al crear las tablas. Si no coincidieran, la app
//    y la herramienta de migraciones estarían mirando archivos distintos.
//  - En PRODUCCIÓN (app empaquetada): la carpeta de datos de usuario del
//    sistema operativo, para persistir correctamente tras instalar/actualizar
//    el ejecutable.

import { PGlite } from '@electric-sql/pglite'
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import * as schema from './schema'
import path from 'node:path'
import { app } from 'electron'

let dbInstance: PgliteDatabase<typeof schema> | null = null

function resolveDbPath(): string {
  if (app.isPackaged) {
    // Producción: carpeta de datos de usuario del SO.
    return path.join(app.getPath('userData'), 'neucar-db')
  }
  // Desarrollo: carpeta fija dentro del proyecto (ver .gitignore: .data/).
  // Debe coincidir con "dbCredentials.url" en drizzle.config.ts.
  return path.join(app.getAppPath(), '.data', 'pglite-dev')
}

// Ruta de la carpeta de migraciones generadas por "drizzle-kit generate"
// (ver drizzle.config.ts: out: './resources/migrations'). En ambos casos
// (empaquetado o no) es la misma ruta relativa, "resources/migrations",
// porque:
//  - En desarrollo, app.getAppPath() es la raíz del proyecto (app/), donde
//    vive la carpeta resources/ tal cual está en el repo.
//  - En producción, app.getAppPath() apunta dentro de app.asar, pero
//    "resources/**" está declarado en asarUnpack (electron-builder.yml), así
//    que Electron resuelve la lectura de esos archivos de forma transparente
//    contra la copia real en disco (app.asar.unpacked/resources/migrations),
//    sin que este código tenga que distinguir los dos casos.
function resolveMigrationsPath(): string {
  return path.join(app.getAppPath(), 'resources', 'migrations')
}

// Aplica las migraciones pendientes (ver context/04-planificacion/
// plan-migraciones-produccion.md) contra la base ya abierta. Se llama una
// única vez, dentro de initDb(), antes de que cualquier otro código (rutas,
// seeds) pueda llegar a usar la base con un schema desactualizado.
//
// drizzle-orm/pglite/migrator lleva su propio control de qué migraciones ya
// se aplicaron (tabla interna que crea y mantiene solo) — no hace falta
// implementar esa parte acá, cada arranque es seguro de repetir (no vuelve
// a aplicar lo ya aplicado).
//
// Si esto falla (por ejemplo, una migración con SQL inválido, o la carpeta
// de migraciones no se encuentra), se deja propagar el error: initDb() no
// debe devolver una base con un schema a medio aplicar. Quien llama a
// initDb() (ver main/index.ts) es responsable de mostrarle al usuario un
// error claro y cortar el arranque, en vez de dejar que la app siga con una
// base en un estado indefinido.
async function aplicarMigraciones(db: PgliteDatabase<typeof schema>): Promise<void> {
  const migrationsFolder = resolveMigrationsPath()
  console.log(`[db] Aplicando migraciones desde: ${migrationsFolder}`)
  await migrate(db, { migrationsFolder })
  console.log('[db] Migraciones al día.')
}

export async function initDb(): Promise<PgliteDatabase<typeof schema>> {
  if (dbInstance) return dbInstance

  const dbPath = resolveDbPath()
  console.log(`[db] Usando base de datos en: ${dbPath}`)

  const client = new PGlite(dbPath)
  const db = drizzle(client, { schema })

  await aplicarMigraciones(db)

  dbInstance = db
  return dbInstance
}

export function getDb(): PgliteDatabase<typeof schema> {
  if (!dbInstance) {
    throw new Error(
      'La base de datos todavía no fue inicializada. Llamar a initDb() primero (ver main/index.ts).'
    )
  }
  return dbInstance
}
