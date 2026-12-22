// src/renderer/src/api/categorias.ts
//
// `token` opcional en todos los métodos (corregido 06/12/2026, ver
// desiciones-alcance.md, sección 7.15): el router pasó a exigir sesión
// también en el GET, no solo en la escritura.
import { api } from './client'
import type { Categoria } from './types'

export const categoriasApi = {
  listar: (token?: string | null): Promise<Categoria[]> => api.get('/categorias', token),
  crear: (nombre: string, token?: string | null): Promise<Categoria> =>
    api.post('/categorias', { nombre }, token),
  editar: (id: number, nombre: string, token?: string | null): Promise<Categoria> =>
    api.patch(`/categorias/${id}`, { nombre }, token),
  eliminar: (id: number, token?: string | null): Promise<{ id: number }> =>
    api.delete(`/categorias/${id}`, token)
}
