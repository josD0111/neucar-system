// src/main/api/routes/permisosA3.test.ts
//
// Tests de integración HTTP para las reglas de acceso del rol Empleado
// definidas en el ítem A.3 del Sprint 6 (ver desiciones-alcance.md, sección 12
// y sprint-6-backlog.md):
//   - En Órdenes de servicio, el Empleado puede registrar órdenes (contado y
//     crédito) y dar de alta clientes y vehículos nuevos.
//   - El Empleado sigue sin poder editar o deshabilitar clientes ni cobrar
//     pagos a crédito (POST /api/pagos/... → 403).
//
// Corre sobre una instancia PGlite en memoria y un servidor Express real en
// puerto aleatorio (127.0.0.1:0) para ejercitar middlewares y rutas sin tocar
// la base de desarrollo (.data/pglite-dev).

import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { PGlite } from '@electric-sql/pglite'
import { pushSchema } from 'drizzle-kit/api'
import { drizzle } from 'drizzle-orm/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '../../db/schema'
import { createServer, type Db } from '../server'

let pglite: PGlite
let db: Db
let server: Server
let baseUrl: string

let tokenAdmin: string
let tokenEmpleado: string
let tipoServicioId: number
let clienteBaseId: number
let vehiculoBaseId: number
let ordenCreditoId: number

interface RespuestaJson<T = unknown> {
  status: number
  body: { ok: boolean; data?: T; error?: string }
}

async function requestJson<T = unknown>(
  metodo: string,
  ruta: string,
  options: { token?: string; body?: unknown } = {}
): Promise<RespuestaJson<T>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  const res = await fetch(`${baseUrl}${ruta}`, {
    method: metodo,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  })

  const body = (await res.json()) as { ok: boolean; data?: T; error?: string }
  return { status: res.status, body }
}

beforeAll(async () => {
  pglite = new PGlite()
  db = drizzle(pglite, { schema })

  // Aplica el esquema actual sobre la base en memoria (equivalente a drizzle-kit push).
  const { apply } = await pushSchema(schema, drizzle(pglite))
  await apply()

  const app = createServer(db)
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve())
  })
  const { port } = server.address() as AddressInfo
  baseUrl = `http://127.0.0.1:${port}`

  // 1. Setup inicial: crea el primer Administrador y devuelve su token.
  const setup = await requestJson<{ token: string }>('POST', '/api/auth/setup-inicial', {
    body: {
      nombre: 'Admin Test',
      usuarioLogin: 'admin_test',
      contrasena: 'secret123'
    }
  })
  if (setup.status !== 201 || !setup.body.data?.token) {
    throw new Error(`Fallo en setup-inicial: ${setup.status} ${setup.body.error ?? ''}`)
  }
  tokenAdmin = setup.body.data.token

  // 2. El Administrador crea al usuario Empleado y este inicia sesión.
  const altaEmpleado = await requestJson('POST', '/api/usuarios', {
    token: tokenAdmin,
    body: {
      nombre: 'Rey Test',
      usuarioLogin: 'empleado_test',
      contrasena: 'secret123',
      rol: 'Empleado'
    }
  })
  if (altaEmpleado.status !== 201) {
    throw new Error(
      `Fallo al crear empleado: ${altaEmpleado.status} ${altaEmpleado.body.error ?? ''}`
    )
  }

  const loginEmp = await requestJson<{ token: string }>('POST', '/api/auth/login', {
    body: { usuarioLogin: 'empleado_test', contrasena: 'secret123' }
  })
  if (loginEmp.status !== 200 || !loginEmp.body.data?.token) {
    throw new Error(`Fallo en login empleado: ${loginEmp.status} ${loginEmp.body.error ?? ''}`)
  }
  tokenEmpleado = loginEmp.body.data.token

  // 3. Datos base mínimos para probar órdenes de servicio y pagos.
  const [tipo] = await db
    .insert(schema.tiposServicio)
    .values({
      nombre: 'Alineación Test',
      montoBase: '120000.00',
      requiereRuedas: false,
      esMantenimiento: false
    })
    .returning({ id: schema.tiposServicio.id })
  tipoServicioId = tipo.id

  const clienteBase = await requestJson<{ id: number }>('POST', '/api/clientes', {
    token: tokenAdmin,
    body: { nombre: 'Cliente Base Test', celular: '0981123456' }
  })
  clienteBaseId = clienteBase.body.data!.id

  const vehiculoBase = await requestJson<{ id: number }>('POST', '/api/vehiculos', {
    token: tokenAdmin,
    body: { clienteId: clienteBaseId, marca: 'Toyota Corolla', chapa: 'TEST100' }
  })
  vehiculoBaseId = vehiculoBase.body.data!.id
}, 30000)

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()))
  })
  await pglite.close()
})

describe('A.3 — Permisos del Empleado en Órdenes de servicio, Clientes, Vehículos y Pagos', () => {
  it('Empleado puede dar de alta un cliente nuevo (POST /api/clientes → 201)', async () => {
    const res = await requestJson<{ id: number; nombre: string }>('POST', '/api/clientes', {
      token: tokenEmpleado,
      body: { nombre: 'Cliente Creado Por Empleado', celular: '0982000111' }
    })

    expect(res.status).toBe(201)
    expect(res.body.ok).toBe(true)
    expect(res.body.data?.nombre).toBe('Cliente Creado Por Empleado')
  })

  it('Empleado NO puede editar un cliente existente (PUT /api/clientes/:id → 403)', async () => {
    const res = await requestJson('PUT', `/api/clientes/${clienteBaseId}`, {
      token: tokenEmpleado,
      body: { nombre: 'Intento Edición Empleado' }
    })

    expect(res.status).toBe(403)
    expect(res.body.ok).toBe(false)
  })

  it('Empleado NO puede deshabilitar un cliente (PATCH /api/clientes/:id/estado → 403)', async () => {
    const res = await requestJson('PATCH', `/api/clientes/${clienteBaseId}/estado`, {
      token: tokenEmpleado,
      body: { activo: false }
    })

    expect(res.status).toBe(403)
    expect(res.body.ok).toBe(false)
  })

  it('Empleado puede dar de alta un vehículo nuevo (POST /api/vehiculos → 201)', async () => {
    const res = await requestJson<{ id: number; chapa: string | null }>('POST', '/api/vehiculos', {
      token: tokenEmpleado,
      body: { clienteId: clienteBaseId, marca: 'Kia Picanto', chapa: 'EMP202' }
    })

    expect(res.status).toBe(201)
    expect(res.body.ok).toBe(true)
    expect(res.body.data?.chapa).toBe('EMP202')
  })

  it('Empleado puede registrar una orden de servicio al Contado (POST /api/ordenes-servicio → 201)', async () => {
    const res = await requestJson<{ id: number; tipoPago: string }>(
      'POST',
      '/api/ordenes-servicio',
      {
        token: tokenEmpleado,
        body: {
          clienteId: clienteBaseId,
          vehiculoId: vehiculoBaseId,
          tipoPago: 'Contado',
          servicios: [{ tipoServicioId }]
        }
      }
    )

    expect(res.status).toBe(201)
    expect(res.body.ok).toBe(true)
    expect(res.body.data?.tipoPago).toBe('Contado')
  })

  it('Empleado puede registrar una orden de servicio a Crédito (POST /api/ordenes-servicio → 201)', async () => {
    const res = await requestJson<{ id: number; tipoPago: string }>(
      'POST',
      '/api/ordenes-servicio',
      {
        token: tokenEmpleado,
        body: {
          clienteId: clienteBaseId,
          vehiculoId: vehiculoBaseId,
          tipoPago: 'Crédito',
          fechaPagoPrevista: '2026-12-31',
          servicios: [{ tipoServicioId }]
        }
      }
    )

    expect(res.status).toBe(201)
    expect(res.body.ok).toBe(true)
    expect(res.body.data?.tipoPago).toBe('Crédito')
    ordenCreditoId = res.body.data!.id
  })

  it('Empleado NO puede cobrar un pago sobre orden de servicio (POST /api/pagos/orden/:id → 403)', async () => {
    const res = await requestJson('POST', `/api/pagos/orden/${ordenCreditoId}`, {
      token: tokenEmpleado,
      body: { monto: 50000, metodoPago: 'Efectivo' }
    })

    expect(res.status).toBe(403)
    expect(res.body.ok).toBe(false)
  })

  it('Empleado NO puede cobrar un pago sobre venta (POST /api/pagos/venta/:id → 403)', async () => {
    const res = await requestJson('POST', '/api/pagos/venta/1', {
      token: tokenEmpleado,
      body: { monto: 50000, metodoPago: 'Efectivo' }
    })

    expect(res.status).toBe(403)
    expect(res.body.ok).toBe(false)
  })

  it('Administrador SÍ puede registrar un pago sobre la orden a crédito (POST /api/pagos/orden/:id → 201)', async () => {
    const res = await requestJson('POST', `/api/pagos/orden/${ordenCreditoId}`, {
      token: tokenAdmin,
      body: { monto: 50000, metodoPago: 'Efectivo' }
    })

    expect(res.status).toBe(201)
    expect(res.body.ok).toBe(true)
  })
})

describe('B.6.3 — Autenticación uniforme en /api/productos', () => {
  it('GET /api/productos sin token → 401', async () => {
    const res = await requestJson('GET', '/api/productos')
    expect(res.status).toBe(401)
  })

  it('GET /api/productos/stock-bajo sin token → 401', async () => {
    const res = await requestJson('GET', '/api/productos/stock-bajo')
    expect(res.status).toBe(401)
  })

  it('GET /api/productos/listado-pdf sin token → 401', async () => {
    const res = await requestJson('GET', '/api/productos/listado-pdf')
    expect(res.status).toBe(401)
  })

  it('GET /api/productos con token de Empleado → 200', async () => {
    const res = await requestJson('GET', '/api/productos', { token: tokenEmpleado })
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
  })
})
