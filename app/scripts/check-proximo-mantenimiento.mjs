// scripts/check-proximo-mantenimiento.mjs
//
// Verifica si quedan datos "contaminados" del modelo de kilometraje
// descartado en Sprint 3 (cálculo automático vía tiposServicio.intervaloKm,
// hoy eliminado del esquema).
//
// Bajo la regla actual (Sprint 4), ordenesServicio.proximoMantenimientoKm
// SOLO puede tener un valor si la orden incluye un Servicio cuyo tipo tiene
// esMantenimiento = true (ver OrdenServicioScreen.tsx, pideProximoKm).
// Por lo tanto, cualquier orden con proximoMantenimientoKm cargado y SIN
// ningún servicio de mantenimiento asociado es, por definición, un resto
// del modelo viejo (no pudo haberse generado por la UI actual).
//
// No escribe nada. Solo lee y reporta.
//
// Uso:
//   node scripts/check-proximo-mantenimiento.mjs
//
// No requiere que la app esté corriendo: se conecta directo al archivo de
// PGlite en .data/pglite-dev (mismo path que usa client.ts en desarrollo).

import { PGlite } from '@electric-sql/pglite'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dbPath = path.join(__dirname, '..', '.data', 'pglite-dev')

console.log(`[check] Abriendo base de datos en: ${dbPath}`)

const client = new PGlite(dbPath)

// 1) Todas las órdenes con proximoMantenimientoKm cargado.
const { rows: conValor } = await client.query(`
  SELECT id, fecha, kilometraje, proximo_mantenimiento_km
  FROM ordenes_servicio
  WHERE proximo_mantenimiento_km IS NOT NULL
  ORDER BY id
`)

console.log(`\nÓrdenes con proximo_mantenimiento_km cargado: ${conValor.length}`)

if (conValor.length === 0) {
  console.log('No hay nada que migrar. El ítem del backlog se puede tildar tal cual.')
  await client.close()
  process.exit(0)
}

// 2) De esas, cuáles NO tienen ningún servicio de tipo mantenimiento asociado
//    (= no pudieron haberse cargado por la UI actual, son resto del modelo viejo).
const { rows: sospechosas } = await client.query(`
  SELECT os.id, os.fecha, os.kilometraje, os.proximo_mantenimiento_km
  FROM ordenes_servicio os
  WHERE os.proximo_mantenimiento_km IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
      FROM servicios s
      JOIN tipos_servicio ts ON ts.id = s.tipo_servicio_id
      WHERE s.orden_id = os.id
        AND ts.es_mantenimiento = true
    )
  ORDER BY os.id
`)

console.log(
  `Órdenes SOSPECHOSAS (dato viejo, sin servicio de mantenimiento real): ${sospechosas.length}`
)

if (sospechosas.length > 0) {
  console.log('\nDetalle:')
  for (const r of sospechosas) {
    console.log(
      `  - orden #${r.id} | fecha: ${r.fecha} | km: ${r.kilometraje} | proximo_mantenimiento_km: ${r.proximo_mantenimiento_km}`
    )
  }
  console.log(
    '\n=> Estas filas son candidatas a limpiar (poner proximo_mantenimiento_km = NULL).\n' +
      '   Este script NO modifica nada: solo reporta. Decidan con el equipo antes de correr un UPDATE.'
  )
} else {
  console.log(
    '\nTodas las órdenes con proximo_mantenimiento_km cargado tienen un servicio de ' +
      'mantenimiento real asociado: no hay evidencia de datos contaminados del modelo viejo.'
  )
}

await client.close()
