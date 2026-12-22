// src/renderer/src/api/hooks.ts
//
// Hooks livianos de datos para la pantalla de Stock. Sin librería de
// data-fetching (react-query, swr, etc.) — el proyecto no la tiene instalada
// y el volumen de datos de un taller no la justifica todavía. Cada hook
// expone { datos, cargando, error, refrescar } y usa `refrescar` para volver
// a pedir los datos después de una mutación (crear/editar/eliminar), en vez
// de actualizar el estado local "a mano" y arriesgarse a desincronizar con
// el servidor.
//
// `cargando` solo es true en la primera carga: un `refrescar()` posterior
// (tras guardar algo) actualiza `datos` en cuanto llega la respuesta, sin
// ocultar la tabla con un estado de carga intermedio. Es deliberado: no se
// resetea `cargando` a true dentro del efecto para no violar la regla
// `react-hooks/set-state-in-effect` (setState síncrono dentro de un efecto).

import { useEffect, useState } from 'react'
import { categoriasApi } from './categorias'
import { proveedoresApi } from './proveedores'
import { productosApi, type FiltrosProductos } from './productos'
import { ApiClientError, apiFetch, type ApiFail, type ApiOk } from './client'
import { vehiculosApi } from './vehiculos'
import { ordenesServicioApi } from './ordenesServicio'
import { tiposServicioApi } from './tiposServicio'
import { marcasApi } from './marcas'
import { usuariosApi } from './usuarios'
import type { Usuario } from '../data/AuthContext'
import type {
  Categoria,
  FiltrosOrdenesServicio,
  FiltrosVehiculos,
  ListadoPaginado,
  Marca,
  OrdenServicio,
  Proveedor,
  Producto,
  Vehiculo,
  Cliente,
  TipoServicio
} from './types'

export interface RecursoAsync<T> {
  datos: T
  cargando: boolean
  error: string | null
  refrescar: () => void
}

function mensajeError(err: unknown): string {
  if (err instanceof ApiClientError) return err.message
  return 'Ocurrió un error inesperado.'
}

function useRecursoAsync<T>(
  valorInicial: T,
  obtener: () => Promise<T>,
  deps: unknown[]
): RecursoAsync<T> {
  const [datos, setDatos] = useState<T>(valorInicial)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let cancelado = false
    // `obtener` se captura de la renderización que programó este efecto —
    // el efecto solo se reprograma al cambiar `tick` o `deps`, no en cada
    // render, así que no hace falta (ni conviene) guardarlo en un ref.
    obtener()
      .then((rows) => {
        if (cancelado) return
        setDatos(rows)
        setError(null)
      })
      .catch((err) => !cancelado && setError(mensajeError(err)))
      .finally(() => !cancelado && setCargando(false))
    return () => {
      cancelado = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps])

  return { datos, cargando, error, refrescar: () => setTick((t) => t + 1) }
}

// `token` opcional (corregido 06/12/2026, ver desiciones-alcance.md, sección
// 7.15): el GET de categorías/proveedores pasó a exigir sesión. Si se llama
// sin token (p. ej. `esAdmin ? token : null` en una pantalla reservada a
// Administrador) no se pide nada, mismo criterio que useMarcas/
// useTiposServicio: el servidor lo rechazaría igual, y evita un 401 de
// paso al entrar como Empleado.
export function useCategorias(token?: string | null): RecursoAsync<Categoria[]> {
  return useRecursoAsync<Categoria[]>(
    [],
    () => (token ? categoriasApi.listar(token) : Promise.resolve([])),
    [token]
  )
}

export function useProveedores(token?: string | null): RecursoAsync<Proveedor[]> {
  return useRecursoAsync<Proveedor[]>(
    [],
    () => (token ? proveedoresApi.listar(token) : Promise.resolve([])),
    [token]
  )
}

// Valor inicial de la respuesta paginada, antes de que llegue la primera
// respuesta del backend (ver ListadoPaginado en api/types.ts).
const LISTADO_PAGINADO_INICIAL: ListadoPaginado<Producto> = {
  items: [],
  total: 0,
  pagina: 1,
  porPagina: 20
}

export function useProductos(
  filtros: FiltrosProductos,
  token?: string | null
): RecursoAsync<ListadoPaginado<Producto>> {
  return useRecursoAsync<ListadoPaginado<Producto>>(
    LISTADO_PAGINADO_INICIAL,
    () => (token ? productosApi.listar(filtros, token) : Promise.resolve(LISTADO_PAGINADO_INICIAL)),
    [
      token,
      filtros.categoriaId,
      filtros.marcaId,
      filtros.q,
      filtros.soloConStock,
      filtros.soloStockBajo,
      filtros.pagina,
      filtros.porPagina
    ]
  )
}

export function useStockBajo(token?: string | null): RecursoAsync<Producto[]> {
  return useRecursoAsync<Producto[]>(
    [],
    () => (token ? productosApi.stockBajo(token) : Promise.resolve([])),
    [token]
  )
}
// --- Recursos que exigen sesión (usan apiFetch, que nunca lanza) ---

// useRecursoAsync espera una promesa que LANCE ApiClientError cuando algo
// falla, pero apiFetch devuelve siempre { ok, ... }. Este adaptador convierte
// el segundo formato en el primero. (Un fallo de red llega con code 'NETWORK'.)
function desenvolver<T>(respuesta: ApiOk<T> | ApiFail): T {
  if (!respuesta.ok) {
    throw new ApiClientError(respuesta.error.message, undefined, respuesta.error.code)
  }
  return respuesta.data
}

// Si todavía no hay sesión (token null), no se pide nada y se devuelve la
// lista vacía; al cambiar el token, el hook vuelve a pedir los datos.
export function useVehiculos(
  token: string | null,
  filtros: FiltrosVehiculos = {}
): RecursoAsync<Vehiculo[]> {
  return useRecursoAsync<Vehiculo[]>(
    [],
    async () => (token ? desenvolver(await vehiculosApi.listar(token, filtros)) : []),
    [token, filtros.clienteId, filtros.q]
  )
}

// Historial de órdenes de servicio (HU-26). Con filtros por cliente y/o vehículo.
export function useOrdenesServicio(
  token: string | null,
  filtros: FiltrosOrdenesServicio = {}
): RecursoAsync<OrdenServicio[]> {
  return useRecursoAsync<OrdenServicio[]>(
    [],
    async () => (token ? desenvolver(await ordenesServicioApi.listar(token, filtros)) : []),
    // fechaDesde/fechaHasta en las deps (Sprint 5.2, punto 6.5): sin esto, cambiar
    // el rango de fechas en el modal de historial no dispararía un nuevo pedido.
    [
      token,
      filtros.clienteId,
      filtros.vehiculoId,
      filtros.limite,
      filtros.fechaDesde,
      filtros.fechaHasta
    ]
  )
}
// Búsqueda de clientes activos por nombre, cédula o celular (para elegir el
// cliente de una orden). Sin sesión no se pide nada.
export function useClientes(token: string | null, busqueda = ''): RecursoAsync<Cliente[]> {
  return useRecursoAsync<Cliente[]>(
    [],
    async () => {
      if (!token) return []
      const q = busqueda.trim()
      const qs = q ? `?q=${encodeURIComponent(q)}` : ''
      return desenvolver(await apiFetch<Cliente[]>(`/api/clientes${qs}`, { token }))
    },
    [token, busqueda]
  )
}

// Catálogo de tipos de servicio. Sin sesión no se pide nada. Los deshabilitados
// (incluirInactivos) solo los devuelve el servidor al Administrador.
export function useTiposServicio(
  token: string | null,
  incluirInactivos = false
): RecursoAsync<TipoServicio[]> {
  return useRecursoAsync<TipoServicio[]>(
    [],
    async () => (token ? desenvolver(await tiposServicioApi.listar(token, incluirInactivos)) : []),
    [token, incluirInactivos]
  )
}

// Marcas de producto (HU-37). Sin sesión no se pide nada.
export function useMarcas(token: string | null): RecursoAsync<Marca[]> {
  return useRecursoAsync<Marca[]>(
    [],
    async () => (token ? desenvolver(await marcasApi.listar(token)) : []),
    [token]
  )
}

// Usuarios del sistema (A.1, sprint 6) — solo la pide UsuariosScreen, que ya
// está detrás de soloAdmin en el Sidebar, pero igual se frena sin token por
// el mismo criterio que el resto de estos hooks.
export function useUsuarios(token: string | null): RecursoAsync<Usuario[]> {
  return useRecursoAsync<Usuario[]>(
    [],
    async () => (token ? desenvolver(await usuariosApi.listar(token)) : []),
    [token]
  )
}
