// src/renderer/src/api/seguimiento.ts
// Seguimiento de un producto (A.2). Solo Administrador (el servidor lo exige).
import { apiFetch } from './client'
import type { FiltrosSeguimiento, Seguimiento } from './types'

export const seguimientoApi = {
  obtener: (token: string | null, productoId: number, filtros: FiltrosSeguimiento = {}) => {
    const params = new URLSearchParams()
    if (filtros.desde) params.set('desde', filtros.desde)
    if (filtros.hasta) params.set('hasta', filtros.hasta)
    if (filtros.tipo) params.set('tipo', filtros.tipo)
    if (filtros.desplazamiento) params.set('desplazamiento', String(filtros.desplazamiento))
    if (filtros.limite) params.set('limite', String(filtros.limite))
    const qs = params.toString()
    return apiFetch<Seguimiento>(`/api/productos/${productoId}/seguimiento${qs ? `?${qs}` : ''}`, {
      token
    })
  }
}
