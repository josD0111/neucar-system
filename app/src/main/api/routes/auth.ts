// src/main/api/routes/auth.ts
//
// Rutas de autenticación, montadas bajo /api/auth (ver server.ts).
//   GET  /api/auth/estado        → { hayUsuarios } (pública, A.1 sprint 6)
//   POST /api/auth/setup-inicial → crea el primer Administrador y loguea (pública, A.1 sprint 6)
//   POST /api/auth/login   → recibe usuario y contraseña, devuelve token y datos del usuario
//   GET  /api/auth/me      → devuelve el usuario de la sesión actual (requiere token)
//   POST /api/auth/logout  → cierra la sesión actual (requiere token)

import { Router } from 'express'
import type { Db } from '../server'
import { contarUsuarios, login, logout, setupInicial } from '../../services/auth'
import { requireAuth } from '../middleware/auth'
import { sendBadRequest, sendError, sendOk, sendUnauthorized } from '../response'

// Fábrica del router: recibe la base de datos para usarla en las rutas.
// Es la función que server.ts importa y monta en /api/auth.
export function authRouter(db: Db): Router {
  const router = Router()

  // Pública: indica si ya hay usuarios creados. El renderer la consulta al
  // arrancar para decidir entre mostrar el setup inicial o el login normal.
  router.get('/estado', async (_req, res, next) => {
    try {
      sendOk(res, { hayUsuarios: (await contarUsuarios(db)) > 0 })
    } catch (err) {
      next(err)
    }
  })

  // Pública, pero solo funciona si todavía no hay ningún usuario: crea el
  // primer Administrador (con los datos que el propio dueño del sistema
  // elige) y devuelve sesión iniciada, igual que /login. Vuelve a chequear
  // acá que la tabla esté vacía (no alcanza con que el renderer haya
  // mostrado la pantalla correcta): la validación de negocio vive en la
  // API, mismo criterio que requireRole en el resto de las rutas.
  router.post('/setup-inicial', async (req, res, next) => {
    try {
      if ((await contarUsuarios(db)) > 0) {
        sendError(res, 409, 'El sistema ya tiene usuarios configurados')
        return
      }
      const resultado = await setupInicial(db, req.body)
      if (!resultado.ok) {
        sendError(res, resultado.status, resultado.mensaje)
        return
      }
      sendOk(res, resultado.data, 201)
    } catch (err) {
      next(err)
    }
  })

  // Inicio de sesión: valida los datos, busca al usuario y devuelve un token.
  router.post('/login', async (req, res, next) => {
    try {
      // Leemos usuario y contraseña del cuerpo JSON; "?? {}" evita error si viene vacío.
      const { usuarioLogin, contrasena } = req.body ?? {}

      // Ambos deben ser texto no vacío antes de consultar la base.
      if (
        typeof usuarioLogin !== 'string' ||
        typeof contrasena !== 'string' ||
        !usuarioLogin.trim() ||
        !contrasena
      ) {
        sendBadRequest(res, 'Ingresá usuario y contraseña')
        return
      }

      // Límites de largo: el usuario debe caber en su columna (50) y se evita
      // procesar textos enormes en el hash de la contraseña.
      if (usuarioLogin.length > 50 || contrasena.length > 200) {
        sendBadRequest(res, 'Usuario o contraseña demasiado largos')
        return
      }

      const resultado = await login(db, usuarioLogin, contrasena)

      // Mismo mensaje si falla el usuario o la contraseña: no revelamos cuál de los dos.
      if (!resultado) {
        sendUnauthorized(res, 'Usuario o contraseña incorrectos')
        return
      }

      // Devolvemos { token, usuario }. La contraseña nunca sale de la base.
      sendOk(res, resultado)
    } catch (err) {
      // Express 4 no captura errores de funciones async: los pasamos al manejador de server.ts.
      next(err)
    }
  })

  // Devuelve quién está logueado (útil para que el renderer lo consulte al recargar).
  router.get('/me', requireAuth, (req, res) => {
    sendOk(res, { usuario: req.usuario })
  })

  // Cierra la sesión: borra el token que llegó en la petición.
  router.post('/logout', requireAuth, (req, res) => {
    logout(req.token as string)
    sendOk(res, {})
  })

  return router
}
