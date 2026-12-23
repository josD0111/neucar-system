// src/main/services/seguimiento.ts
//
// Seguimiento (trazabilidad) de un producto (A.2, sprint 6). Solo lo usa el
// Administrador: muestra costos y ganancia.
//   - tarjetas y lotes usan TODO el historial del producto
//   - movimientos (compras y ventas juntas) se filtran por período y tipo,
//     van de la más nueva a la más vieja y se piden de a tantos con
//     `desplazamiento` + `limite`
// Las fechas se comparan por día LOCAL en JS (nunca ::date en SQL).

import { desc, eq } from 'drizzle-orm'
import type { Db } from '../api/server'
import { clientes, compras, itemsVenta, marcas, productos, proveedores, ventas } from '../db/schema'
import type { Resultado } from './clientes'

export type TipoMovimiento = 'todos' | 'compras' | 'ventas'
const TIPOS: TipoMovimiento[] = ['todos', 'compras', 'ventas']
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_LIMITE = 50

export interface FiltrosSeguimiento {
  fechaDesde?: string // 'AAAA-MM-DD', inclusive
  fechaHasta?: string // 'AAAA-MM-DD', inclusive
  tipo?: TipoMovimiento
  desplazamiento?: number // cuántos movimientos ya se vieron
  limite?: number // cuántos devolver (máximo 50)
}

export interface LoteSeguimiento {
  id: number
  fecha: string
  proveedorNombre: string
  comprado: number
  vendido: number
  queda: number
  precioCompra: number
  garantiaProveedor: number | null // meses
  estado: 'Disponible' | 'Agotado'
}

export interface MovimientoSeguimiento {
  tipo: 'Compra' | 'Venta'
  fecha: string // 'AAAA-MM-DD'
  detalle: string
  cantidad: number // positiva en compras, negativa en ventas
  monto: number
  ventaId: number | null
  compraId: number | null
}

export interface Seguimiento {
  producto: { id: number; nombre: string; marcaNombre: string | null }
  tarjetas: { stock: number; comprado: number; vendido: number; ganancia: number }
  lotes: LoteSeguimiento[] // de más nuevo a más viejo
  movimientos: MovimientoSeguimiento[]
  totalMovimientos: number // total que cumple el filtro (para "Ver más")
}

function claveFechaLocal(fecha: Date): string {
  const y = fecha.getFullYear()
  const m = String(fecha.getMonth() + 1).padStart(2, '0')
  const d = String(fecha.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function error400(mensaje: string): Resultado<Seguimiento> {
  return { ok: false, status: 400, mensaje }
}

export async function obtenerSeguimiento(
  db: Db,
  productoId: number,
  filtros: FiltrosSeguimiento = {}
): Promise<Resultado<Seguimiento>> {
  // --- Validación de los datos que llegan ---
  if (!Number.isInteger(productoId) || productoId <= 0) {
    return error400('El producto indicado no es válido.')
  }
  for (const [nombre, valor] of [
    ['desde', filtros.fechaDesde],
    ['hasta', filtros.fechaHasta]
  ] as const) {
    if (valor !== undefined && (!FECHA_RE.test(valor) || Number.isNaN(Date.parse(valor)))) {
      return error400(`${nombre} debe tener el formato AAAA-MM-DD.`)
    }
  }
  if (filtros.fechaDesde && filtros.fechaHasta && filtros.fechaDesde > filtros.fechaHasta) {
    return error400('La fecha "desde" no puede ser posterior a "hasta".')
  }
  const tipo = filtros.tipo ?? 'todos'
  if (!TIPOS.includes(tipo)) return error400('El tipo de movimiento no es válido.')
  const desplazamiento = filtros.desplazamiento ?? 0
  if (!Number.isInteger(desplazamiento) || desplazamiento < 0) {
    return error400('El desplazamiento debe ser un entero mayor o igual a 0.')
  }
  const limite = filtros.limite ?? 15
  if (!Number.isInteger(limite) || limite < 1 || limite > MAX_LIMITE) {
    return error400(`El límite debe ser un entero entre 1 y ${MAX_LIMITE}.`)
  }

  const [prod] = await db
    .select({ id: productos.id, nombre: productos.nombre, marcaNombre: marcas.nombre })
    .from(productos)
    .leftJoin(marcas, eq(productos.marcaId, marcas.id))
    .where(eq(productos.id, productoId))
  if (!prod) return { ok: false, status: 404, mensaje: 'Producto no encontrado.' }

  // --- Lotes de compra (todo el historial), más nuevo primero ---
  const filasLotes = await db
    .select({
      id: compras.id,
      fecha: compras.fecha,
      proveedor: proveedores.nombre,
      cantidad: compras.cantidad,
      disponible: compras.cantidadDisponible,
      precio: compras.precioCompra,
      garantia: compras.garantiaProveedor
    })
    .from(compras)
    .innerJoin(proveedores, eq(compras.proveedorId, proveedores.id))
    .where(eq(compras.productoId, productoId))
    .orderBy(desc(compras.fecha), desc(compras.id))

  // --- Unidades vendidas (todo el historial), con su venta, cliente y costo del lote ---
  const filasItems = await db
    .select({
      ventaId: ventas.id,
      fecha: ventas.fecha,
      tipoPago: ventas.tipoPago,
      cliente: clientes.nombre,
      compraId: itemsVenta.compraId,
      cantidad: itemsVenta.cantidad,
      precioUnitario: itemsVenta.precioUnitario,
      costo: compras.precioCompra
    })
    .from(itemsVenta)
    .innerJoin(ventas, eq(itemsVenta.ventaId, ventas.id))
    .innerJoin(compras, eq(itemsVenta.compraId, compras.id))
    .leftJoin(clientes, eq(ventas.clienteId, clientes.id))
    .where(eq(itemsVenta.productoId, productoId))

  const vendidoPorLote = new Map<number, number>()
  let vendido = 0
  let ganancia = 0
  for (const it of filasItems) {
    vendidoPorLote.set(it.compraId, (vendidoPorLote.get(it.compraId) ?? 0) + it.cantidad)
    vendido += it.cantidad
    // Ganancia estimada = (precio de venta - costo del lote) x cantidad
    ganancia += (Number(it.precioUnitario) - Number(it.costo)) * it.cantidad
  }

  const lotes: LoteSeguimiento[] = filasLotes.map((l) => ({
    id: l.id,
    fecha: l.fecha,
    proveedorNombre: l.proveedor,
    comprado: l.cantidad,
    vendido: vendidoPorLote.get(l.id) ?? 0,
    queda: l.disponible,
    precioCompra: Number(l.precio),
    garantiaProveedor: l.garantia,
    estado: l.disponible > 0 ? 'Disponible' : 'Agotado'
  }))

  // --- Movimientos: compras + ventas, con el orden de cada uno para mezclarlos ---
  const todos: { orden: number; id: number; mov: MovimientoSeguimiento }[] = []

  for (const l of filasLotes) {
    const [y, m, d] = l.fecha.split('-').map(Number)
    todos.push({
      orden: new Date(y, m - 1, d).getTime(),
      id: l.id,
      mov: {
        tipo: 'Compra',
        fecha: l.fecha,
        detalle: `Compra a ${l.proveedor}`,
        cantidad: l.cantidad,
        monto: Number(l.precio) * l.cantidad,
        ventaId: null,
        compraId: l.id
      }
    })
  }

  // Una venta con varios lotes del mismo producto se muestra como UN movimiento
  const porVenta = new Map<number, (typeof todos)[number]>()
  for (const it of filasItems) {
    const monto = Number(it.precioUnitario) * it.cantidad
    const previo = porVenta.get(it.ventaId)
    if (previo) {
      previo.mov.cantidad -= it.cantidad
      previo.mov.monto += monto
      continue
    }
    porVenta.set(it.ventaId, {
      orden: it.fecha.getTime(),
      id: it.ventaId,
      mov: {
        tipo: 'Venta',
        fecha: claveFechaLocal(it.fecha),
        detalle: `Venta ${it.tipoPago === 'Crédito' ? 'a crédito' : 'al contado'} - ${it.cliente ?? 'Cliente casual'}`,
        cantidad: -it.cantidad,
        monto,
        ventaId: it.ventaId,
        compraId: null
      }
    })
  }
  todos.push(...porVenta.values())

  // Filtro por tipo y por período (las claves 'AAAA-MM-DD' se comparan como texto)
  const filtrados = todos
    .filter(({ mov }) => {
      if (tipo === 'compras' && mov.tipo !== 'Compra') return false
      if (tipo === 'ventas' && mov.tipo !== 'Venta') return false
      if (filtros.fechaDesde && mov.fecha < filtros.fechaDesde) return false
      if (filtros.fechaHasta && mov.fecha > filtros.fechaHasta) return false
      return true
    })
    .sort((a, b) => b.orden - a.orden || b.id - a.id)

  return {
    ok: true,
    data: {
      producto: { id: prod.id, nombre: prod.nombre, marcaNombre: prod.marcaNombre },
      tarjetas: {
        stock: filasLotes.reduce((s, l) => s + l.disponible, 0),
        comprado: filasLotes.reduce((s, l) => s + l.cantidad, 0),
        vendido,
        ganancia: Math.round(ganancia)
      },
      lotes,
      movimientos: filtrados.slice(desplazamiento, desplazamiento + limite).map((x) => x.mov),
      totalMovimientos: filtrados.length
    }
  }
}
