// src/main/services/resumenVentas.test.ts
//
// Tests de resumenVentas (B.4, Sprint 6 — dashboard de ventas por período
// pedido por el dueño en reunion-sprint05--2026-12-16.md). Archivo propio
// (no ventas.test.ts) porque es la única parte de services/ventas.ts sin
// cobertura; el resto (registrarVenta, listarVentas) queda fuera de
// alcance de este test puntual.
//
// `resumenVentas` recibe `ahora` como parámetro (pensado para esto mismo:
// ver el comentario en el servicio), así que no hace falta mockear el
// reloj del sistema — se fija "hoy" en una fecha conocida y se arman los
// datos relativos a esa fecha.

import { PGlite } from '@electric-sql/pglite'
import { pushSchema } from 'drizzle-kit/api'
import { drizzle } from 'drizzle-orm/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import * as schema from '../db/schema'
import type { Db } from '../api/server'
import { resumenVentas } from './ventas'

let db: Db

// "Hoy", fijo para todo el archivo: 2026-12-23 (mismo día que esta sesión).
const HOY = new Date(2026, 11, 23, 15, 0, 0)

beforeAll(async () => {
  const pglite = new PGlite()
  db = drizzle(pglite, { schema })
  const { apply } = await pushSchema(schema, drizzle(pglite))
  await apply()

  const [categoria] = await db
    .insert(schema.categorias)
    .values({ nombre: 'Lubricantes' })
    .returning({ id: schema.categorias.id })
  const [producto] = await db
    .insert(schema.productos)
    .values({ nombre: 'Aceite 20W50', categoriaId: categoria.id, precioBase: '80000.00' })
    .returning({ id: schema.productos.id })
  const [proveedor] = await db
    .insert(schema.proveedores)
    .values({ nombre: 'Proveedor Test' })
    .returning({ id: schema.proveedores.id })
  const [compra] = await db
    .insert(schema.compras)
    .values({
      productoId: producto.id,
      proveedorId: proveedor.id,
      fecha: '2026-01-01',
      cantidad: 100,
      cantidadDisponible: 50,
      precioCompra: '40000.00'
    })
    .returning({ id: schema.compras.id })
  const [usuario] = await db
    .insert(schema.usuarios)
    .values({
      nombre: 'Admin Test',
      usuarioLogin: 'admin_resumen_test',
      contrasena: 'hash-no-importa-aca',
      rol: 'Administrador'
    })
    .returning({ id: schema.usuarios.id })
  const [cliente] = await db
    .insert(schema.clientes)
    .values({ nombre: 'Beto Paredes' })
    .returning({ id: schema.clientes.id })

  // Helper local: crea una venta Contado en una fecha dada, con un ítem y
  // un pago completo en esa misma fecha (simplifica el fixture: no hace
  // falta separar fecha de venta y fecha de pago para este dashboard).
  async function crearVentaContado(fecha: Date, monto: number): Promise<void> {
    const [venta] = await db
      .insert(schema.ventas)
      .values({
        clienteId: cliente.id,
        usuarioId: usuario.id,
        fecha,
        montoTotal: String(monto),
        metodoPago: 'Efectivo',
        tipoPago: 'Contado'
      })
      .returning({ id: schema.ventas.id })
    await db.insert(schema.itemsVenta).values({
      ventaId: venta.id,
      productoId: producto.id,
      compraId: compra.id,
      cantidad: 1,
      precioBase: '80000.00',
      precioUnitario: String(monto)
    })
    await db.insert(schema.pagos).values({
      ventaId: venta.id,
      monto: String(monto),
      fecha,
      metodoPago: 'Efectivo'
    })
  }

  // --- Ventas dentro de "semana" (últimos 7 días: 17/12 al 23/12) ---
  await crearVentaContado(new Date(2026, 11, 20, 10, 0), 100000) // hace 3 días
  await crearVentaContado(new Date(2026, 11, 23, 9, 0), 50000) // hoy

  // --- Venta dentro de "mes" (últimos 30 días) pero fuera de "semana" ---
  await crearVentaContado(new Date(2026, 11, 5, 10, 0), 200000) // hace 18 días

  // --- Venta de hace 4 meses: dentro de "semestre", fuera de "mes" ---
  await crearVentaContado(new Date(2026, 7, 10, 10, 0), 300000) // agosto/2026

  // --- Venta de hace 9 meses: dentro de "año", fuera de "semestre" ---
  await crearVentaContado(new Date(2026, 2, 15, 10, 0), 400000) // marzo/2026

  // --- Venta de hace más de un año: fuera de TODOS los períodos ---
  await crearVentaContado(new Date(2024, 0, 1, 10, 0), 999999)

  // --- Un pago de CUOTA sobre una venta a crédito vieja, cobrado hoy: debe
  // contar como "cobrado" en el período de hoy aunque la venta no entre ---
  const [ventaCreditoVieja] = await db
    .insert(schema.ventas)
    .values({
      clienteId: cliente.id,
      usuarioId: usuario.id,
      fecha: new Date(2024, 0, 2, 10, 0), // fuera de todos los períodos
      montoTotal: '150000.00',
      metodoPago: 'Efectivo',
      tipoPago: 'Crédito',
      fechaPagoPrevista: '2024-02-01'
    })
    .returning({ id: schema.ventas.id })
  await db.insert(schema.itemsVenta).values({
    ventaId: ventaCreditoVieja.id,
    productoId: producto.id,
    compraId: compra.id,
    cantidad: 1,
    precioBase: '80000.00',
    precioUnitario: '150000.00'
  })
  await db.insert(schema.pagos).values({
    ventaId: ventaCreditoVieja.id,
    monto: '150000.00',
    fecha: new Date(2026, 11, 22, 10, 0), // la cuota se cobra ayer
    metodoPago: 'Efectivo'
  })

  // --- Un pago de una Orden de servicio (no de una Venta): no debe contar
  // ("cobrado" = solo pagos de ventas, ver comentario en el servicio) ---
  const [vehiculo] = await db
    .insert(schema.vehiculos)
    .values({ clienteId: cliente.id, marca: 'Toyota', chapa: 'ABC123' })
    .returning({ id: schema.vehiculos.id })
  const [orden] = await db
    .insert(schema.ordenesServicio)
    .values({
      vehiculoId: vehiculo.id,
      clienteId: cliente.id,
      usuarioId: usuario.id,
      fecha: new Date(2026, 11, 22, 10, 0),
      tipoPago: 'Contado',
      montoTotal: '70000.00'
    })
    .returning({ id: schema.ordenesServicio.id })
  await db.insert(schema.pagos).values({
    ordenServicioId: orden.id,
    monto: '70000.00',
    fecha: new Date(2026, 11, 22, 10, 0),
    metodoPago: 'Efectivo'
  })
})

describe('resumenVentas', () => {
  it('rechaza un período que no sea semana/mes/semestre/anio', async () => {
    // @ts-expect-error -- se prueba a propósito un valor fuera del tipo
    const r = await resumenVentas(db, 'trimestre', HOY)
    expect(r.ok).toBe(false)
  })

  it('"semana" solo suma lo de los últimos 7 días, con granularidad por día', async () => {
    const r = await resumenVentas(db, 'semana', HOY)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data.granularidad).toBe('dia')
    expect(r.data.serie).toHaveLength(7)
    expect(r.data.totalVendido).toBe(100000 + 50000)
    expect(r.data.cantidadVentas).toBe(2)
    // El punto de "hoy" (23/12) debe tener lo vendido Y lo cobrado de hoy.
    const hoyPunto = r.data.serie.find((p) => p.clave === '2026-12-23')!
    expect(hoyPunto.vendido).toBe(50000)
    expect(hoyPunto.cobrado).toBe(50000)
  })

  it('"mes" suma 30 días, incluyendo lo que ya contó "semana"', async () => {
    const r = await resumenVentas(db, 'mes', HOY)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data.serie).toHaveLength(30)
    expect(r.data.totalVendido).toBe(100000 + 50000 + 200000)
    expect(r.data.cantidadVentas).toBe(3)
  })

  it('"semestre" agrupa por mes y llega hasta hace 6 meses', async () => {
    const r = await resumenVentas(db, 'semestre', HOY)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data.granularidad).toBe('mes')
    expect(r.data.serie).toHaveLength(6)
    // Las 3 ventas de "mes" + la de agosto (dentro de 6 meses) + la cuota
    // cobrada ayer sobre la venta de crédito (2024, fuera de rango) debe
    // sumarse igual a "cobrado" del mes de diciembre.
    expect(r.data.totalVendido).toBe(100000 + 50000 + 200000 + 300000)
    // "cobrado" de diciembre = el pago de CADA venta Contado hecha en
    // diciembre (20/12, 23/12 y 5/12, cada una se paga el mismo día que se
    // registra en este fixture) + la cuota de la venta a crédito vieja,
    // cobrada ayer (22/12) aunque la venta en sí sea de 2024.
    const diciembre = r.data.serie.find((p) => p.clave === '2026-12')!
    expect(diciembre.cobrado).toBe(100000 + 50000 + 200000 + 150000)
  })

  it('"anio" agrupa por mes y llega hasta hace 12 meses, sin contar lo de hace más de un año', async () => {
    const r = await resumenVentas(db, 'anio', HOY)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data.serie).toHaveLength(12)
    // Todas menos la de 2024 (999999) y la de crédito de 2024 (fuera de rango)
    expect(r.data.totalVendido).toBe(100000 + 50000 + 200000 + 300000 + 400000)
    expect(r.data.cantidadVentas).toBe(5)
  })

  it('no cuenta pagos de Órdenes de servicio como "cobrado" de Ventas', async () => {
    const r = await resumenVentas(db, 'semana', HOY)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const ayer = r.data.serie.find((p) => p.clave === '2026-12-22')!
    // Solo la cuota de la venta a crédito (150.000); el pago de la orden
    // de servicio (70.000) no debe sumarse acá.
    expect(ayer.cobrado).toBe(150000)
    expect(ayer.vendido).toBe(0) // esa venta es de 2024, no entra en "vendido" de hoy
  })

  it('"desde"/"hasta" reflejan el rango real usado', async () => {
    const r = await resumenVentas(db, 'semana', HOY)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data.hasta).toBe('2026-12-23')
    expect(r.data.desde).toBe('2026-12-17') // 7 días atrás, inclusive
  })
})
