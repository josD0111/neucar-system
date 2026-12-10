// src/renderer/src/api/proveedores.ts
//
// `token` opcional en todos los métodos (corregido 06/12/2026, ver
// desiciones-alcance.md, sección 7.15): el router pasó a exigir sesión
// también en el GET, no solo en la escritura.
import { api } from './client'
import type { Proveedor } from './types'

export const proveedoresApi = {
  listar: (token?: string | null): Promise<Proveedor[]> => api.get('/proveedores', token),
  crear: (nombre: string, contacto?: string | null, token?: string | null): Promise<Proveedor> =>
    api.post('/proveedores', { nombre, contacto: contacto ?? null }, token),
  // No hay DELETE /api/proveedores/:id en el backend todavía (ver
  // routes/proveedores.ts) — por eso no hay un `eliminar` acá.
  editar: (
    id: number,
    cambios: { nombre?: string; contacto?: string | null },
    token?: string | null
  ): Promise<Proveedor> => api.patch(`/proveedores/${id}`, cambios, token)
}