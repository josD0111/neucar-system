// src/main/api/routes/usuarios.ts
//
// CRUD de usuarios del sistema (A.1, sprint 6). Solo Administrador: tanto
// para listar como para crear/editar/eliminar (a diferencia de clientes.ts
// o productos.ts, acá no hay una parte de lectura abierta a Empleado — la
// gestión de usuarios es enteramente administrativa).
//
//   GET    /api/usuarios            → listar (sin la contraseña)
//   POST   /api/usuarios            → crear
//   PUT    /api/usuarios/:id        → editar nombre, usuario de login y rol
//   PUT    /api/usuarios/:id/contrasena → cambiar solo la contraseña
//   DELETE /api/usuarios/:id        → eliminar
//
// Reglas de negocio (ver auth.ts): nunca se puede dejar al sistema sin
// ningún Administrador (ni borrando ni editando el rol), y un usuario no se
// puede eliminar a sí mismo ni bajarse su propio rol de Administrador a
// Empleado. Estas dos últimas se validan acá, no en auth.ts, porque es el
// router el que sabe quién hizo la petición (req.usuario). La del propio rol
// rige aunque haya varios Administradores (a diferencia de la regla del
// último Administrador, que sí depende de cuántos haya).

import { Router, type Response } from 'express'
import type { Db } from '../server'
import { requireAuth, requireRole } from '../middleware/auth'
import { sendBadRequest, sendError, sendOk } from '../response'
import {
  cambiarContrasena,
  crearUsuario,
  editarUsuario,
  eliminarUsuario,
  listarUsuarios,
  type Resultado
} from '../../services/auth'

// Convierte el id de la URL en número entero positivo (o null si no es válido).
function leerId(valor: string): number | null {
  const n = Number(valor)
  return Number.isInteger(n) && n > 0 ? n : null
}

// Traduce el Resultado de un servicio a la respuesta HTTP correspondiente.
function responder<T>(res: Response, resultado: Resultado<T>, statusExito = 200): void {
  if (resultado.ok) sendOk(res, resultado.data, statusExito)
  else sendError(res, resultado.status, resultado.mensaje)
}

export function usuariosRouter(db: Db): Router {
  const router = Router()

  // Toda la gestión de usuarios es exclusiva del Administrador.
  router.use(requireAuth, requireRole('Administrador'))

  router.get('/', async (_req, res, next) => {
    try {
      sendOk(res, await listarUsuarios(db))
    } catch (err) {
      next(err)
    }
  })

  router.post('/', async (req, res, next) => {
    try {
      responder(res, await crearUsuario(db, req.body), 201)
    } catch (err) {
      next(err)
    }
  })

  router.put('/:id', async (req, res, next) => {
    try {
      const id = leerId(req.params.id)
      if (id === null) return sendBadRequest(res, 'Id de usuario inválido')

      // No te podés bajar tu propio rol de Administrador a Empleado. El
      // middleware ya exige que quien hace la petición sea Administrador,
      // así que alcanza con mirar el rol que se está pidiendo: si es el
      // propio usuario y pide quedar como Empleado, se rechaza, sin
      // importar cuántos otros Administradores haya.
      const body = (req.body ?? {}) as Record<string, unknown>
      if (id === req.usuario?.id && body.rol === 'Empleado') {
        return sendBadRequest(res, 'No podés cambiar tu propio rol de Administrador a Empleado')
      }

      responder(res, await editarUsuario(db, id, req.body))
    } catch (err) {
      next(err)
    }
  })

  router.put('/:id/contrasena', async (req, res, next) => {
    try {
      const id = leerId(req.params.id)
      if (id === null) return sendBadRequest(res, 'Id de usuario inválido')
      const { contrasena } = req.body ?? {}
      responder(res, await cambiarContrasena(db, id, contrasena))
    } catch (err) {
      next(err)
    }
  })

  router.delete('/:id', async (req, res, next) => {
    try {
      const id = leerId(req.params.id)
      if (id === null) return sendBadRequest(res, 'Id de usuario inválido')

      // No te podés eliminar a vos mismo (regla de la petición, no del
      // dominio: por eso se valida acá y no en services/auth.ts).
      if (id === req.usuario?.id) {
        return sendBadRequest(res, 'No podés eliminar tu propio usuario')
      }

      responder(res, await eliminarUsuario(db, id))
    } catch (err) {
      next(err)
    }
  })

  return router
}
