// src/main/db/seed.ts
//
// Ya NO crea usuarios iniciales (ver A.1, sprint 6): en vez de un
// Administrador con contraseña generada, el propio dueño del sistema crea
// su usuario Administrador la primera vez que abre la app, desde la
// pantalla de setup inicial (ver `services/auth.ts: contarUsuarios` y la
// ruta `POST /api/auth/setup-inicial`). Así no existe ninguna contraseña
// por defecto, ni fija ni generada, que haya que mostrar ni recordar.

import { count } from 'drizzle-orm'
import type { Db } from '../api/server'
import { tiposServicio } from './schema'

// Catálogo inicial de tipos de servicio, solo si la tabla está vacía. Sin precios:
// se completan desde la pantalla de tipos de servicio. Solo Balanceo pide ruedas
// (el ejemplo que dio el dueño); el resto se ajusta desde la pantalla.
const TIPOS_SERVICIO_INICIALES = [
  { nombre: 'Alineación', requiereRuedas: false },
  { nombre: 'Balanceo', requiereRuedas: true },
  { nombre: 'Corrección de pisada', requiereRuedas: false },
  { nombre: 'Mantenimiento', requiereRuedas: false },
  { nombre: 'Montaje', requiereRuedas: false },
  { nombre: 'Cambio de pico', requiereRuedas: false },
  { nombre: 'Gomería', requiereRuedas: false }
]

export async function seedTiposServicio(db: Db): Promise<void> {
  const [{ total }] = await db.select({ total: count() }).from(tiposServicio)
  if (total > 0) return

  await db.insert(tiposServicio).values(TIPOS_SERVICIO_INICIALES)
  console.log('[seed] Catálogo base de tipos de servicio creado (sin precios).')
}
