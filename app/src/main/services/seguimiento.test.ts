// src/main/services/seguimiento.test.ts
//
// Tests de obtenerSeguimiento (A.2, Sprint 6 — ver sprint-6-backlog.md y
// desiciones-alcance.md, sección 11.2): tarjetas resumen (todo el
// histórico), tabla de lotes y movimientos combinados (compras + ventas,
// filtrados por período y tipo, paginados).
//
// Corre sobre una instancia PGlite en memoria, igual que
// api/routes/permisosA3.test.ts, pero llamando directo al servicio (no hay
// endpoint propio de este archivo más allá de GET /:id/seguimiento, que solo
// agrega el requireRole — eso no hace falta volver a probarlo acá).

import { PGlite } from '@electric-sql/pglite'
import { pushSchema } from 'drizzle-kit/api'
import { drizzle } from 'drizzle-orm/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import * as schema from '../db/schema'
import type { Db } from '../api/server'
import { obtenerSeguimiento } from './seguimiento'

let db: Db

// IDs de los datos base, armados una sola vez en beforeAll y reusados por
// todos los `it` (mismo criterio que repartoLotes.test.ts: un solo producto
// con un historial fijo, sobre el que cada test consulta algo distinto).
let productoId: number
let otroProductoId: number // para probar que no se mezcla con el producto de al lado
let compraViejaId: number // compra1: 2026-01-10, 10 unidades, garantía 12 meses
let compraNuevaId: number // compra2: 2026-06-01, 5 unidades, garantía 12 meses

beforeAll(async () => {
  const pglite = new PGlite()
  db = drizzle(pglite, { schema })
  const { apply } = await pushSchema(schema, drizzle(pglite))
  await apply()

  const [categoria] = await db
    .insert(schema.categorias)
    .values({ nombre: 'Neumáticos' })
    .returning({ id: schema.categorias.id })

  const [proveedor] = await db
    .insert(schema.proveedores)
    .values({ nombre: 'Distribuidora Test' })
    .returning({ id: schema.proveedores.id })

  const [marca] = await db
    .insert(schema.marcas)
    .values({ nombre: 'MarcaTest' })
    .returning({ id: schema.marcas.id })

  const [producto] = await db
    .insert(schema.productos)
    .values({
      nombre: 'Neumático 185/65',
      categoriaId: categoria.id,
      marcaId: marca.id,
      precioBase: '300000.00',
      stock: 6
    })
    .returning({ id: schema.productos.id })
  productoId = producto.id

  const [otroProducto] = await db
    .insert(schema.productos)
    .values({
      nombre: 'Batería 12V',
      categoriaId: categoria.id,
      precioBase: '500000.00',
      stock: 1
    })
    .returning({ id: schema.productos.id })
  otroProductoId = otroProducto.id

  const [usuario] = await db
    .insert(schema.usuarios)
    .values({
      nombre: 'Admin Test',
      usuarioLogin: 'admin_seguimiento_test',
      contrasena: 'hash-no-importa-aca',
      rol: 'Administrador'
    })
    .returning({ id: schema.usuarios.id })

  const [cliente] = await db
    .insert(schema.clientes)
    .values({ nombre: 'Ana Gonzales' })
    .returning({ id: schema.clientes.id })

  // Lote viejo: 10 compradas a 150.000, de las cuales se venden 7 (quedan 3)
  const [compraVieja] = await db
    .insert(schema.compras)
    .values({
      productoId,
      proveedorId: proveedor.id,
      fecha: '2026-01-10',
      cantidad: 10,
      cantidadDisponible: 3,
      precioCompra: '150000.00',
      garantiaProveedor: 12
    })
    .returning({ id: schema.compras.id })
  compraViejaId = compraVieja.id

  // Lote nuevo: 5 compradas a 160.000, de las cuales se venden 2 (quedan 3)
  const [compraNueva] = await db
    .insert(schema.compras)
    .values({
      productoId,
      proveedorId: proveedor.id,
      fecha: '2026-06-01',
      cantidad: 5,
      cantidadDisponible: 3,
      precioCompra: '160000.00',
      garantiaProveedor: 12
    })
    .returning({ id: schema.compras.id })
  compraNuevaId = compraNueva.id

  // Una compra de otro producto, para confirmar que no se mezcla en el
  // seguimiento de `productoId`.
  const [compraOtro] = await db
    .insert(schema.compras)
    .values({
      productoId: otroProductoId,
      proveedorId: proveedor.id,
      fecha: '2026-05-01',
      cantidad: 4,
      cantidadDisponible: 3, // 4 compradas, 1 vendida más abajo (ventaOtro)
      precioCompra: '200000.00'
    })
    .returning({ id: schema.compras.id })

  // Venta 1 (Contado, 01/02/2026): 4 unidades del lote viejo a 300.000 c/u.
  const [venta1] = await db
    .insert(schema.ventas)
    .values({
      clienteId: cliente.id,
      usuarioId: usuario.id,
      fecha: new Date('2026-02-01T12:00:00Z'),
      montoTotal: '1200000.00',
      metodoPago: 'Efectivo',
      tipoPago: 'Contado'
    })
    .returning({ id: schema.ventas.id })
  await db.insert(schema.itemsVenta).values({
    ventaId: venta1.id,
    productoId,
    compraId: compraViejaId,
    cantidad: 4,
    precioBase: '300000.00',
    precioUnitario: '300000.00'
  })

  // Venta 2 (Crédito, 15/03/2026): 2 unidades del lote viejo a 310.000 c/u.
  const [venta2] = await db
    .insert(schema.ventas)
    .values({
      clienteId: cliente.id,
      usuarioId: usuario.id,
      fecha: new Date('2026-03-15T12:00:00Z'),
      montoTotal: '620000.00',
      metodoPago: 'Transferencia',
      tipoPago: 'Crédito'
    })
    .returning({ id: schema.ventas.id })
  await db.insert(schema.itemsVenta).values({
    ventaId: venta2.id,
    productoId,
    compraId: compraViejaId,
    cantidad: 2,
    precioBase: '300000.00',
    precioUnitario: '310000.00'
  })

  // Venta 3 (Contado, 10/07/2026): reparto entre los dos lotes en la MISMA
  // venta (1 del viejo + 2 del nuevo) — debe verse como UN solo movimiento.
  const [venta3] = await db
    .insert(schema.ventas)
    .values({
      clienteId: null, // cliente casual
      usuarioId: usuario.id,
      fecha: new Date('2026-07-10T12:00:00Z'),
      montoTotal: '930000.00',
      metodoPago: 'Efectivo',
      tipoPago: 'Contado'
    })
    .returning({ id: schema.ventas.id })
  await db.insert(schema.itemsVenta).values([
    {
      ventaId: venta3.id,
      productoId,
      compraId: compraViejaId,
      cantidad: 1,
      precioBase: '300000.00',
      precioUnitario: '310000.00'
    },
    {
      ventaId: venta3.id,
      productoId,
      compraId: compraNuevaId,
      cantidad: 2,
      precioBase: '300000.00',
      precioUnitario: '310000.00'
    }
  ])

  // Una venta de otro producto, incluyendo una cuarta compra de ese
  // producto, para confirmar de nuevo que no contamina el seguimiento de
  // `productoId` (tarjetas, lotes ni movimientos).
  const [ventaOtro] = await db
    .insert(schema.ventas)
    .values({
      clienteId: cliente.id,
      usuarioId: usuario.id,
      fecha: new Date('2026-05-05T12:00:00Z'),
      montoTotal: '500000.00',
      metodoPago: 'Efectivo',
      tipoPago: 'Contado'
    })
    .returning({ id: schema.ventas.id })
  await db.insert(schema.itemsVenta).values({
    ventaId: ventaOtro.id,
    productoId: otroProductoId,
    compraId: compraOtro.id,
    cantidad: 1,
    precioBase: '500000.00',
    precioUnitario: '500000.00'
  })
})

describe('obtenerSeguimiento', () => {
  it('rechaza un productoId inválido', async () => {
    const r1 = await obtenerSeguimiento(db, 0)
    expect(r1.ok).toBe(false)
    const r2 = await obtenerSeguimiento(db, -3)
    expect(r2.ok).toBe(false)
    const r3 = await obtenerSeguimiento(db, 1.5)
    expect(r3.ok).toBe(false)
  })

  it('devuelve 404 si el producto no existe', async () => {
    const r = await obtenerSeguimiento(db, 999999)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.status).toBe(404)
  })

  it('rechaza fechas con formato inválido y un rango invertido', async () => {
    const malFormato = await obtenerSeguimiento(db, productoId, { fechaDesde: '10-01-2026' })
    expect(malFormato.ok).toBe(false)

    const invertido = await obtenerSeguimiento(db, productoId, {
      fechaDesde: '2026-12-01',
      fechaHasta: '2026-01-01'
    })
    expect(invertido.ok).toBe(false)
  })

  it('rechaza un tipo de movimiento o un límite fuera de rango', async () => {
    const tipoInvalido = await obtenerSeguimiento(db, productoId, {
      // @ts-expect-error -- se prueba a propósito un valor fuera del tipo
      tipo: 'otra-cosa'
    })
    expect(tipoInvalido.ok).toBe(false)

    const limiteInvalido = await obtenerSeguimiento(db, productoId, { limite: 100 })
    expect(limiteInvalido.ok).toBe(false)
  })

  it('calcula las tarjetas resumen con todo el histórico del producto', async () => {
    const r = await obtenerSeguimiento(db, productoId)
    expect(r.ok).toBe(true)
    if (!r.ok) return

    // comprado = 10 + 5 (no se cuenta la compra del otro producto)
    expect(r.data.tarjetas.comprado).toBe(15)
    // vendido = 4 + 2 + (1 + 2) = 9
    expect(r.data.tarjetas.vendido).toBe(9)
    // stock = cantidadDisponible de ambos lotes = 3 + 3
    expect(r.data.tarjetas.stock).toBe(6)
    // ganancia = (precioUnitario - costo del lote) x cantidad, por ítem:
    //   venta1: (300000-150000)*4 = 600000   [lote viejo, costo 150.000]
    //   venta2: (310000-150000)*2 = 320000   [lote viejo]
    //   venta3 (ítem lote viejo): (310000-150000)*1 = 160000
    //   venta3 (ítem lote nuevo): (310000-160000)*2 = 300000  [lote nuevo, costo 160.000]
    expect(r.data.tarjetas.ganancia).toBe(600000 + 320000 + 160000 + 300000)
  })

  it('no mezcla tarjetas ni lotes con los de otro producto', async () => {
    const r = await obtenerSeguimiento(db, otroProductoId)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data.tarjetas.comprado).toBe(4)
    expect(r.data.tarjetas.vendido).toBe(1)
    expect(r.data.lotes).toHaveLength(1)
  })

  it('devuelve los lotes del más nuevo al más viejo, con vendido/queda correctos', async () => {
    const r = await obtenerSeguimiento(db, productoId)
    expect(r.ok).toBe(true)
    if (!r.ok) return

    expect(r.data.lotes.map((l) => l.id)).toEqual([compraNuevaId, compraViejaId])

    const loteNuevo = r.data.lotes.find((l) => l.id === compraNuevaId)!
    expect(loteNuevo.comprado).toBe(5)
    expect(loteNuevo.vendido).toBe(2)
    expect(loteNuevo.queda).toBe(3)
    expect(loteNuevo.estado).toBe('Disponible')

    const loteViejo = r.data.lotes.find((l) => l.id === compraViejaId)!
    expect(loteViejo.comprado).toBe(10)
    expect(loteViejo.vendido).toBe(7) // 4 + 2 + 1
    expect(loteViejo.queda).toBe(3)
  })

  it('agrupa los ítems de una misma venta repartidos en varios lotes en UN solo movimiento', async () => {
    const r = await obtenerSeguimiento(db, productoId, { tipo: 'ventas', limite: 50 })
    expect(r.ok).toBe(true)
    if (!r.ok) return

    // 3 ventas distintas, no 4 movimientos (venta3 tiene 2 ítems, de 2 lotes)
    expect(r.data.totalMovimientos).toBe(3)
    expect(r.data.movimientos.every((m) => m.tipo === 'Venta')).toBe(true)

    const mergeado = r.data.movimientos.find((m) => m.fecha === '2026-07-10')!
    expect(mergeado.cantidad).toBe(-3) // -(1 + 2)
    expect(mergeado.monto).toBe(310000 * 1 + 310000 * 2)
  })

  it('filtra movimientos por tipo (solo compras / solo ventas)', async () => {
    const soloCompras = await obtenerSeguimiento(db, productoId, { tipo: 'compras' })
    expect(soloCompras.ok).toBe(true)
    if (soloCompras.ok) {
      expect(soloCompras.data.totalMovimientos).toBe(2)
      expect(soloCompras.data.movimientos.every((m) => m.tipo === 'Compra')).toBe(true)
    }

    const soloVentas = await obtenerSeguimiento(db, productoId, { tipo: 'ventas' })
    expect(soloVentas.ok).toBe(true)
    if (soloVentas.ok) expect(soloVentas.data.totalMovimientos).toBe(3)
  })

  it('filtra movimientos por rango de fechas (inclusive)', async () => {
    // Solo la venta2 (15/03) cae en este rango; la venta1 (01/02) y la
    // venta3 (10/07) quedan afuera.
    const r = await obtenerSeguimiento(db, productoId, {
      tipo: 'ventas',
      fechaDesde: '2026-03-01',
      fechaHasta: '2026-04-30'
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data.totalMovimientos).toBe(1)
    expect(r.data.movimientos[0].fecha).toBe('2026-03-15')
  })

  it('pagina los movimientos con limite + desplazamiento', async () => {
    const todos = await obtenerSeguimiento(db, productoId, { limite: 50 })
    expect(todos.ok).toBe(true)
    if (!todos.ok) return
    // 2 compras + 3 ventas = 5 movimientos en total
    expect(todos.data.totalMovimientos).toBe(5)

    const primeraPagina = await obtenerSeguimiento(db, productoId, { limite: 2 })
    expect(primeraPagina.ok).toBe(true)
    if (!primeraPagina.ok) return
    expect(primeraPagina.data.movimientos).toHaveLength(2)
    expect(primeraPagina.data.totalMovimientos).toBe(5)

    const segundaPagina = await obtenerSeguimiento(db, productoId, {
      limite: 2,
      desplazamiento: 2
    })
    expect(segundaPagina.ok).toBe(true)
    if (!segundaPagina.ok) return
    expect(segundaPagina.data.movimientos).toHaveLength(2)
    // Sin solaparse con la primera página
    expect(segundaPagina.data.movimientos[0].fecha).not.toBe(
      primeraPagina.data.movimientos[0].fecha
    )
  })
})
