// src/renderer/src/api/productos.ts
import { api, apiFetch, type ApiOk, type ApiFail } from './client'
import type { ListadoPaginado, Producto, ProductoConLotes } from './types'

export interface FiltrosProductos {
  categoriaId?: number
  marcaId?: number
  q?: string
  soloConStock?: boolean
  // Filtro combinable con los demás (corrección 20/10/2026: antes "stock
  // bajo" vivía solo en GET /productos/stock-bajo, un endpoint aparte sin
  // el resto de los filtros — ver routes/productos.ts).
  soloStockBajo?: boolean
  // Paginación procesada en el backend (ver routes/productos.ts). `pagina`
  // es 1-based; si se omiten, el backend aplica sus propios valores por
  // defecto (página 1, 20 por página).
  pagina?: number
  porPagina?: number
}

function queryString(filtros: FiltrosProductos): string {
  const params = new URLSearchParams()
  if (filtros.categoriaId) params.set('categoriaId', String(filtros.categoriaId))
  if (filtros.marcaId) params.set('marcaId', String(filtros.marcaId))
  if (filtros.q) params.set('q', filtros.q)
  if (filtros.soloConStock) params.set('soloConStock', 'true')
  if (filtros.soloStockBajo) params.set('soloStockBajo', 'true')
  if (filtros.pagina) params.set('pagina', String(filtros.pagina))
  if (filtros.porPagina) params.set('porPagina', String(filtros.porPagina))
  const qs = params.toString()
  return qs ? `?${qs}` : ''
}

export const productosApi = {
  listar: (
    filtros: FiltrosProductos = {},
    token?: string | null
  ): Promise<ListadoPaginado<Producto>> => api.get(`/productos${queryString(filtros)}`, token),
  stockBajo: (token?: string | null): Promise<Producto[]> =>
    api.get('/productos/stock-bajo', token),
  // A diferencia del resto de este módulo (cliente `api`, sin sesión), este
  // endpoint sí la exige (HU-36, Sprint 4, punto 9 — ver routes/productos.ts):
  // el servidor decide si manda precioCompra de cada lote según el rol, así
  // que necesita el token. Mismo criterio que historialComprasApi/ventasApi.
  obtener: (token: string | null, id: number): Promise<ApiOk<ProductoConLotes> | ApiFail> =>
    apiFetch<ProductoConLotes>(`/api/productos/${id}`, { token }),
  // A partir de Sprint 4, punto 9, el servidor exige sesión de Administrador
  // en PATCH /api/productos/:id (ver routes/productos.ts). Sigue en el
  // cliente `api` (no se migra a `apiFetch` como `obtener`): acá el token
  // solo sirve para autorizar la escritura, no cambia la forma de la
  // respuesta según el rol. Mismo criterio ya aplicado en compras.ts.
  editar: (
    token: string | null,
    id: number,
    cambios: Partial<{
      nombre: string
      categoriaId: number
      marcaId: number | null
      precioBase: number
      stockMinimo: number | null
    }>
  ): Promise<Producto> => api.patch(`/productos/${id}`, cambios, token)
}
