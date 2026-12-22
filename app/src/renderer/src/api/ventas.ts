// src/renderer/src/api/ventas.ts
//
// A diferencia de productos/categorias/proveedores/compras (cliente `api`,
// sin sesión), Ventas exige autenticación desde el inicio (ver
// sprint-2-backlog.md, punto 5), así que usa `apiFetch` con token — mismo
// cliente que `clientes`/`auth` (ver api/client.ts).

import { API_URL, visualizarPdf, apiFetch } from './client'
import type {
  FiltrosVentas,
  PaginaVentas,
  PeriodoResumen,
  ResumenVentas,
  VentaConItems,
  VentaDetalle,
  VentaInput
} from './types'

export const ventasApi = {
  // Devuelve una PÁGINA (días calendario completos, no una cantidad fija de
  // ventas — ver api/types.ts, PaginaVentas). Para la siguiente página, pasar
  // el `antesDe` que devolvió esta.
  listar: (token: string | null, filtros: FiltrosVentas = {}) => {
    const params = new URLSearchParams()
    if (filtros.clienteId) params.set('clienteId', String(filtros.clienteId))
    if (filtros.ventaId) params.set('ventaId', String(filtros.ventaId))
    if (filtros.productoId) params.set('productoId', String(filtros.productoId))
    if (filtros.soloCasual) params.set('soloCasual', 'true')
    if (filtros.q) params.set('q', filtros.q)
    if (filtros.metodoPago) params.set('metodoPago', filtros.metodoPago)
    if (filtros.fechaDesde) params.set('fechaDesde', filtros.fechaDesde)
    if (filtros.fechaHasta) params.set('fechaHasta', filtros.fechaHasta)
    if (filtros.soloConSaldoPendiente) params.set('soloConSaldoPendiente', 'true')
    if (filtros.antesDe) params.set('antesDe', filtros.antesDe)
    if (filtros.dias) params.set('dias', String(filtros.dias))
    const qs = params.toString()
    return apiFetch<PaginaVentas>(`/api/ventas${qs ? `?${qs}` : ''}`, { token })
  },
    // Productos para el selector del historial de ventas
  opcionesProducto: (token: string | null) =>
    apiFetch<{ id: number; nombre: string }[]>('/api/ventas/opciones-producto', { token }),
  obtener: (token: string | null, id: number) =>
    apiFetch<VentaDetalle>(`/api/ventas/${id}`, { token }),
  // Resumen para el dashboard de ventas por período (B.4). Solo Administrador:
  // el servidor valida el rol y que `periodo` sea uno de los 4 permitidos.
  resumen: (token: string | null, periodo: PeriodoResumen) =>
    apiFetch<ResumenVentas>(`/api/ventas/resumen?periodo=${periodo}`, { token }),
  // Solo Administrador: el servidor rechaza (403) si lo llama un Empleado,
  // aunque este wrapper no distingue roles — la restricción real vive en el
  // middleware/servicio (ver routes/ventas.ts, services/ventas.ts).
  registrar: (token: string | null, input: VentaInput) =>
    apiFetch<VentaConItems>('/api/ventas', { method: 'POST', body: input, token }),
  // Muestra el comprobante de venta en PDF con el visor integrado de
  // Electron (HU-21). Migrado en Sprint 5, punto 1, desde el mecanismo de
  // archivo temporal + lector externo (ver visualizarPdf en api/client.ts
  // para el porqué). creditosApi.abrirComprobanteSaldo (saldo de cliente)
  // todavía usa el mecanismo viejo — se migra después, por separado, por
  // ser un comprobante que se firma en papel (ver nota ahí).
  abrirComprobante: (token: string | null, id: number) =>
    visualizarPdf(
      `${API_URL}/api/ventas/${id}/comprobante-pdf`,
      `Comprobante de venta #${id}`,
      token
    )
}
