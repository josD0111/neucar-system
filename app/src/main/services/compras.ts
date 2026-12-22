// src/main/services/compras.ts
//
// Historial de compras (HU-38). Pagina por DÍAS CALENDARIO COMPLETOS, igual
// que el historial de ventas. Como compras.fecha es una columna `date` (texto
// 'AAAA-MM-DD', sin hora), no hay problema de huso horario: se pide primero
// la lista de días distintos y después las filas de esos días.
//
// Sprint 4, punto 4: filtro de texto `q` (producto o marca) y marcaNombre en
// cada fila. El texto se compara en JS (no en SQL), sin distinguir
// mayúsculas ni tildes: primero se obtienen los productos que coinciden y
// recién después se filtra la paginación por esos ids.

import { and, desc, eq, gte, inArray, lt, lte, type SQL } from 'drizzle-orm'
import type { Db } from '../api/server'
import { compras, marcas, productos, proveedores } from '../db/schema'
import type { Resultado } from './clientes'

export interface CompraListado {
  id: number
  fecha: string
  productoId: number
  productoNombre: string
  // Marca del producto; null si el producto no tiene marca cargada.
  marcaNombre: string | null
  proveedorId: number
  proveedorNombre: string
  cantidad: number
  cantidadDisponible: number
  precioCompra: string
  garantiaProveedor: number | null
  factura: string | null
}

export interface FiltrosListarCompras {
  proveedorId?: number
  productoId?: number
  compraId?: number // una compra puntual (se llega desde el seguimiento)
  q?: string // texto libre: nombre del producto o de la marca
  fechaDesde?: string // 'AAAA-MM-DD', inclusive
  fechaHasta?: string // 'AAAA-MM-DD', inclusive
  antesDe?: string // cursor: días estrictamente anteriores a esta fecha
  dias?: number // cuántos días calendario devolver
}

export interface PaginaCompras {
  items: CompraListado[]
  hayMas: boolean
  antesDe: string | null
}

const DIAS_POR_PAGINA_DEFECTO = 7
const MAX_DIAS = 60
const MAX_LARGO_BUSQUEDA = 100
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/

function idInvalido(v: number | undefined): boolean {
  return v !== undefined && !(Number.isInteger(v) && v > 0)
}

// Clave para buscar: Unicode NFC -> sin tildes -> minúsculas -> espacios
// repetidos colapsados. "Batería  X" y "bateria x" dan la misma clave.
function claveBusqueda(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
}

export async function listarCompras(
  db: Db,
  filtros: FiltrosListarCompras = {}
): Promise<Resultado<PaginaCompras>> {
  for (const [nombre, valor] of [
    ['fechaDesde', filtros.fechaDesde],
    ['fechaHasta', filtros.fechaHasta],
    ['antesDe', filtros.antesDe]
  ] as const) {
    if (valor !== undefined && !FECHA_RE.test(valor)) {
      return { ok: false, status: 400, mensaje: `${nombre} debe tener el formato AAAA-MM-DD` }
    }
  }
    if (
    idInvalido(filtros.proveedorId) ||
    idInvalido(filtros.productoId) ||
    idInvalido(filtros.compraId)
  ) {
    return { ok: false, status: 400, mensaje: 'El proveedor o el producto indicado no es válido' }
  }
  if (filtros.dias !== undefined && !Number.isInteger(filtros.dias)) {
    return { ok: false, status: 400, mensaje: 'dias debe ser un número entero' }
  }
  if (filtros.q !== undefined && filtros.q.length > MAX_LARGO_BUSQUEDA) {
    return {
      ok: false,
      status: 400,
      mensaje: `La búsqueda no puede superar los ${MAX_LARGO_BUSQUEDA} caracteres`
    }
  }
  const dias = Math.min(MAX_DIAS, Math.max(1, filtros.dias ?? DIAS_POR_PAGINA_DEFECTO))

  const condiciones: SQL[] = []
  if (filtros.proveedorId !== undefined)
    condiciones.push(eq(compras.proveedorId, filtros.proveedorId))
  if (filtros.compraId !== undefined) condiciones.push(eq(compras.id, filtros.compraId))
  if (filtros.fechaDesde) condiciones.push(gte(compras.fecha, filtros.fechaDesde))
  if (filtros.fechaHasta) condiciones.push(lte(compras.fecha, filtros.fechaHasta))
  if (filtros.antesDe) condiciones.push(lt(compras.fecha, filtros.antesDe))

  // Búsqueda por texto: se buscan los productos cuyo nombre o marca contienen
  // el texto (en JS, ignorando mayúsculas y tildes) y se filtran las compras
  // por esos ids. Si ninguno coincide, no hay nada que mostrar.
  const clave = filtros.q ? claveBusqueda(filtros.q) : ''
  if (clave) {
    const candidatos = await db
      .select({ id: productos.id, nombre: productos.nombre, marca: marcas.nombre })
      .from(productos)
      .leftJoin(marcas, eq(productos.marcaId, marcas.id))
    const ids = candidatos
      .filter(
        (p) =>
          claveBusqueda(p.nombre).includes(clave) ||
          (p.marca !== null && claveBusqueda(p.marca).includes(clave))
      )
      .map((p) => p.id)
    if (ids.length === 0) {
      return { ok: true, data: { items: [], hayMas: false, antesDe: null } }
    }
    condiciones.push(inArray(compras.productoId, ids))
  }

  // Un día de más que los pedidos: si aparece, hay más páginas.
  const filasDias = await db
    .selectDistinct({ fecha: compras.fecha })
    .from(compras)
    .where(and(...condiciones))
    .orderBy(desc(compras.fecha))
    .limit(dias + 1)

  const hayMas = filasDias.length > dias
  const diasIncluidos = filasDias.slice(0, dias).map((f) => f.fecha)
  if (diasIncluidos.length === 0) {
    return { ok: true, data: { items: [], hayMas: false, antesDe: null } }
  }
  const ultimoDia = diasIncluidos[diasIncluidos.length - 1]

  const items = await db
    .select({
      id: compras.id,
      fecha: compras.fecha,
      productoId: compras.productoId,
      productoNombre: productos.nombre,
      marcaNombre: marcas.nombre,
      proveedorId: compras.proveedorId,
      proveedorNombre: proveedores.nombre,
      cantidad: compras.cantidad,
      cantidadDisponible: compras.cantidadDisponible,
      precioCompra: compras.precioCompra,
      garantiaProveedor: compras.garantiaProveedor,
      factura: compras.factura
    })
    .from(compras)
    .innerJoin(productos, eq(compras.productoId, productos.id))
    // leftJoin: la marca es opcional en los productos.
    .leftJoin(marcas, eq(productos.marcaId, marcas.id))
    .innerJoin(proveedores, eq(compras.proveedorId, proveedores.id))
    .where(and(...condiciones, gte(compras.fecha, ultimoDia)))
    .orderBy(desc(compras.fecha), desc(compras.id))

  return { ok: true, data: { items, hayMas, antesDe: hayMas ? ultimoDia : null } }
}
