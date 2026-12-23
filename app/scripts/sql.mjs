// scripts/sql.mjs
//
// Corre una consulta SQL directo contra la base PGlite de desarrollo, sin
// pasar por Express/Electron ni por Drizzle Studio — alternativa a este
// último para cuando el navegador bloquea la conexión a localhost:4983
// (ver Private Network Access de Chromium/Brave).
//
// Mismo patrón que scripts/crear-admin.mjs: conexión directa al archivo de
// PGlite con SQL crudo, respetando los nombres de columnas de
// src/main/db/schema.ts (snake_case en la base, camelCase en el código).
//
// IMPORTANTE: cerrá la app (parar "npm run dev") antes de correr este
// script. PGlite no está pensado para que dos procesos abran el mismo
// archivo al mismo tiempo.
//
// Uso (parado en la carpeta app/), con la query entre comillas:
//   node scripts/sql.mjs "SELECT * FROM usuarios"
//   node scripts/sql.mjs "SELECT id, fecha FROM ventas WHERE id = 12"
//   node scripts/sql.mjs "UPDATE ventas SET fecha = '2026-12-01 10:00:00' WHERE id = 12"
//
// SELECT muestra el resultado como tabla; INSERT/UPDATE/DELETE muestran
// cuántas filas se afectaron. No hay confirmación extra antes de escribir:
// fijate bien la condición WHERE antes de correr un UPDATE/DELETE.

import { PGlite } from '@electric-sql/pglite'
import path from 'node:path'

const consulta = process.argv[2]

if (!consulta) {
  console.error('[sql] Uso: node scripts/sql.mjs "SELECT * FROM usuarios"')
  process.exitCode = 1
  process.exit()
}

// Misma ruta que drizzle.config.ts / src/main/db/client.ts (resolveDbPath).
const dbPath = path.join(process.cwd(), '.data', 'pglite-dev')

async function main() {
  console.log(`[sql] Usando base de datos en: ${dbPath}`)
  const db = new PGlite(dbPath)

  try {
    const resultado = await db.query(consulta)

    if (resultado.rows.length > 0) {
      console.table(resultado.rows)
    } else {
      console.log(`[sql] OK. Filas afectadas: ${resultado.affectedRows ?? 0}`)
    }
  } catch (err) {
    console.error('[sql] Error al ejecutar la consulta:', err.message)
    process.exitCode = 1
  } finally {
    await db.close()
  }
}

main()
