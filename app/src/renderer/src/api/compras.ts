// src/renderer/src/api/compras.ts
import { api } from './client'
import type { Compra, CompraInput } from './types'

export interface CompraEdicionInput {
  proveedorId?: number
  fecha?: string
  cantidad?: number
  precioCompra?: number
  garantiaProveedor?: number | null
  factura?: string | null
}

// Corrección de seguridad (Sprint 4, punto 9 — ver routes/compras.ts): el
// router pasó a exigir sesión y rol Administrador en POST/PATCH/DELETE, así
// que estas tres funciones ahora reciben el token de sesión como primer
// parámetro y lo reenvían al cliente (mismo criterio que productosApi.obtener,
// aunque acá se mantiene el cliente `api`, que sigue lanzando ApiClientError,
// en vez de migrar a apiFetch — ver análisis de la deuda técnica general de
// autenticación en sprint-2-backlog.md, punto 5).
export const comprasApi = {
  registrar: (token: string | null, input: CompraInput): Promise<Compra> =>
    api.post('/compras', input, token),
  editar: (token: string | null, id: number, cambios: CompraEdicionInput): Promise<Compra> =>
    api.patch(`/compras/${id}`, cambios, token),
  // Para corregir un lote cargado con el producto equivocado: no alcanza con
  // editar (el producto de un lote no es un campo editable), hay que
  // eliminarlo y cargarlo de nuevo con el producto correcto.
  eliminar: (token: string | null, id: number): Promise<{ id: number }> =>
    api.delete(`/compras/${id}`, token)
}
