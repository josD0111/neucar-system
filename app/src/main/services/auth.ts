// src/main/services/auth.ts
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { count, eq } from 'drizzle-orm'
import type { Db } from '../api/server'
import { usuarios } from '../db/schema'

export type Rol = 'Administrador' | 'Empleado'

export interface SesionUsuario {
  id: number
  nombre: string
  usuarioLogin: string
  rol: Rol
}

const KEY_LEN = 64

// Formato guardado en usuarios.contrasena: scrypt$<salt hex>$<hash hex> (168 caracteres)
export function hashContrasena(plana: string): string {
  const salt = randomBytes(16)
  const hash = scryptSync(plana, salt, KEY_LEN)
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`
}

export function verificarContrasena(plana: string, guardada: string): boolean {
  const [alg, saltHex, hashHex] = guardada.split('$')
  if (alg !== 'scrypt' || !saltHex || !hashHex) return false
  const esperado = Buffer.from(hashHex, 'hex')
  const actual = scryptSync(plana, Buffer.from(saltHex, 'hex'), esperado.length)
  return timingSafeEqual(actual, esperado)
}

// Hash de relleno para que un usuario inexistente tarde lo mismo que uno existente.
const HASH_DUMMY = hashContrasena('relleno-no-usar')

// Sesiones en memoria del proceso main: se pierden al cerrar la app (es lo esperado).
const sesiones = new Map<string, SesionUsuario>()

// Genera un token nuevo y abre sesión para ese usuario. Lo usan tanto
// `login` como `setup-inicial` (este último loguea directo tras crear el
// primer Administrador, sin pedirle que vuelva a escribir sus datos).
function iniciarSesionPara(usuario: SesionUsuario): { token: string; usuario: SesionUsuario } {
  const token = randomBytes(32).toString('hex')
  sesiones.set(token, usuario)
  return { token, usuario }
}

export async function login(
  db: Db,
  usuarioLogin: string,
  contrasena: string
): Promise<{ token: string; usuario: SesionUsuario } | null> {
  const [u] = await db
    .select()
    .from(usuarios)
    .where(eq(usuarios.usuarioLogin, usuarioLogin))
    .limit(1)

  const valido = verificarContrasena(contrasena, u?.contrasena ?? HASH_DUMMY)
  if (!u || !valido) return null

  return iniciarSesionPara({
    id: u.id,
    nombre: u.nombre,
    usuarioLogin: u.usuarioLogin,
    rol: u.rol as Rol
  })
}

// Resultado de una operación: éxito con datos, o error con un código HTTP y
// un mensaje listo para mostrar al usuario. Mismo patrón que
// `services/clientes.ts`.
export type Resultado<T> = { ok: true; data: T } | { ok: false; status: number; mensaje: string }

// Cuántos usuarios hay en total. Se usa para decidir si corresponde mostrar
// el setup inicial (0 usuarios) o el login normal (A.1, sprint 6).
export async function contarUsuarios(db: Db): Promise<number> {
  const [{ total }] = await db.select({ total: count() }).from(usuarios)
  return total
}

// Cuántos usuarios con rol Administrador hay activos. Se usa para no dejar
// nunca al sistema sin Administradores (al eliminar o al cambiar el rol de
// uno existente).
export async function contarAdministradores(db: Db): Promise<number> {
  const [{ total }] = await db
    .select({ total: count() })
    .from(usuarios)
    .where(eq(usuarios.rol, 'Administrador'))
  return total
}

// Indica si ya hay OTRO usuario con ese nombre de usuario de login (la
// columna es única en el esquema, pero se valida antes de insertar/editar
// para poder devolver un mensaje claro en vez de un error de la base).
// "excluirId" evita que un usuario se compare consigo mismo al editarlo.
async function usuarioLoginEnUso(
  db: Db,
  usuarioLogin: string,
  excluirId?: number
): Promise<boolean> {
  const [fila] = await db
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(eq(usuarios.usuarioLogin, usuarioLogin))
    .limit(1)
  return !!fila && fila.id !== excluirId
}

const MAX_NOMBRE = 100
const MAX_LOGIN = 50
const MIN_CONTRASENA = 4
const MAX_CONTRASENA = 200

// Valida nombre y usuario de login. Reutilizada por crear y editar.
function validarNombreYLogin(body: unknown): Resultado<{ nombre: string; usuarioLogin: string }> {
  const b = (body ?? {}) as Record<string, unknown>

  const nombre = typeof b.nombre === 'string' ? b.nombre.trim() : ''
  if (!nombre) return { ok: false, status: 400, mensaje: 'El nombre es obligatorio' }
  if (nombre.length > MAX_NOMBRE) {
    return {
      ok: false,
      status: 400,
      mensaje: `El nombre es demasiado largo (máximo ${MAX_NOMBRE} caracteres)`
    }
  }

  const usuarioLogin = typeof b.usuarioLogin === 'string' ? b.usuarioLogin.trim() : ''
  if (!usuarioLogin)
    return { ok: false, status: 400, mensaje: 'El usuario de login es obligatorio' }
  if (usuarioLogin.length > MAX_LOGIN) {
    return {
      ok: false,
      status: 400,
      mensaje: `El usuario de login es demasiado largo (máximo ${MAX_LOGIN} caracteres)`
    }
  }

  return { ok: true, data: { nombre, usuarioLogin } }
}

// Valida una contraseña nueva (alta o cambio). No hay regla de complejidad,
// solo un largo mínimo razonable para evitar contraseñas triviales.
function validarContrasenaNueva(contrasena: unknown): Resultado<string> {
  if (typeof contrasena !== 'string') {
    return { ok: false, status: 400, mensaje: 'La contraseña es obligatoria' }
  }
  if (contrasena.length < MIN_CONTRASENA) {
    return {
      ok: false,
      status: 400,
      mensaje: `La contraseña debe tener al menos ${MIN_CONTRASENA} caracteres`
    }
  }
  if (contrasena.length > MAX_CONTRASENA) {
    return { ok: false, status: 400, mensaje: 'La contraseña es demasiado larga' }
  }
  return { ok: true, data: contrasena }
}

function validarRol(rol: unknown): Resultado<Rol> {
  if (rol !== 'Administrador' && rol !== 'Empleado') {
    return { ok: false, status: 400, mensaje: 'El rol debe ser Administrador o Empleado' }
  }
  return { ok: true, data: rol }
}

function filaAUsuario(fila: typeof usuarios.$inferSelect): SesionUsuario {
  return { id: fila.id, nombre: fila.nombre, usuarioLogin: fila.usuarioLogin, rol: fila.rol as Rol }
}

// Crea un usuario nuevo y devuelve sus datos públicos (sin la contraseña).
// Usada tanto por el setup inicial (siempre con rol Administrador) como por
// el router de gestión de usuarios.
export async function crearUsuario(db: Db, body: unknown): Promise<Resultado<SesionUsuario>> {
  const v = validarNombreYLogin(body)
  if (!v.ok) return v
  const b = (body ?? {}) as Record<string, unknown>
  const vRol = validarRol(b.rol)
  if (!vRol.ok) return vRol
  const vContrasena = validarContrasenaNueva(b.contrasena)
  if (!vContrasena.ok) return vContrasena

  if (await usuarioLoginEnUso(db, v.data.usuarioLogin)) {
    return { ok: false, status: 409, mensaje: 'Ya existe un usuario con ese nombre de usuario' }
  }

  const [fila] = await db
    .insert(usuarios)
    .values({
      nombre: v.data.nombre,
      usuarioLogin: v.data.usuarioLogin,
      contrasena: hashContrasena(vContrasena.data),
      rol: vRol.data
    })
    .returning()

  return { ok: true, data: filaAUsuario(fila) }
}

// Crea el primer Administrador (setup inicial) y abre sesión directo, para
// no pedirle al dueño del sistema que vuelva a loguearse después de crear
// su propio usuario. A diferencia de `crearUsuario`, el rol no se recibe
// del cliente: siempre es Administrador.
export async function setupInicial(
  db: Db,
  body: unknown
): Promise<Resultado<{ token: string; usuario: SesionUsuario }>> {
  const b = (body ?? {}) as Record<string, unknown>
  const resultado = await crearUsuario(db, { ...b, rol: 'Administrador' })
  if (!resultado.ok) return resultado
  return { ok: true, data: iniciarSesionPara(resultado.data) }
}

// Lista los usuarios del sistema (sin la contraseña), para la pantalla de
// gestión de usuarios.
export async function listarUsuarios(db: Db): Promise<SesionUsuario[]> {
  const filas = await db.select().from(usuarios)
  return filas.map(filaAUsuario)
}

async function obtenerUsuarioPorId(
  db: Db,
  id: number
): Promise<typeof usuarios.$inferSelect | null> {
  const [fila] = await db.select().from(usuarios).where(eq(usuarios.id, id)).limit(1)
  return fila ?? null
}

// Edita nombre, usuario de login y/o rol de un usuario existente. Si el
// cambio de rol deja al sistema sin ningún Administrador, se rechaza (A.1,
// sprint 6: siempre debe quedar al menos uno activo).
export async function editarUsuario(
  db: Db,
  id: number,
  body: unknown
): Promise<Resultado<SesionUsuario>> {
  const actual = await obtenerUsuarioPorId(db, id)
  if (!actual) return { ok: false, status: 404, mensaje: 'Usuario no encontrado' }

  const v = validarNombreYLogin(body)
  if (!v.ok) return v
  const b = (body ?? {}) as Record<string, unknown>
  const vRol = validarRol(b.rol)
  if (!vRol.ok) return vRol

  if (await usuarioLoginEnUso(db, v.data.usuarioLogin, id)) {
    return { ok: false, status: 409, mensaje: 'Ya existe un usuario con ese nombre de usuario' }
  }

  if (
    actual.rol === 'Administrador' &&
    vRol.data === 'Empleado' &&
    (await contarAdministradores(db)) <= 1
  ) {
    return {
      ok: false,
      status: 400,
      mensaje: 'No podés dejar el sistema sin ningún Administrador'
    }
  }

  const [fila] = await db
    .update(usuarios)
    .set({ nombre: v.data.nombre, usuarioLogin: v.data.usuarioLogin, rol: vRol.data })
    .where(eq(usuarios.id, id))
    .returning()

  return { ok: true, data: filaAUsuario(fila) }
}

// Cambia solo la contraseña de un usuario existente (ruta separada de
// `editarUsuario` para no mezclar esa validación con la de los otros campos).
export async function cambiarContrasena(
  db: Db,
  id: number,
  contrasena: unknown
): Promise<Resultado<null>> {
  const actual = await obtenerUsuarioPorId(db, id)
  if (!actual) return { ok: false, status: 404, mensaje: 'Usuario no encontrado' }

  const v = validarContrasenaNueva(contrasena)
  if (!v.ok) return v

  await db
    .update(usuarios)
    .set({ contrasena: hashContrasena(v.data) })
    .where(eq(usuarios.id, id))
  return { ok: true, data: null }
}

// Elimina un usuario. No permite dejar al sistema sin ningún Administrador
// (la validación de "no te podés borrar a vos mismo" es responsabilidad del
// router, que sabe quién hizo la petición).
export async function eliminarUsuario(db: Db, id: number): Promise<Resultado<null>> {
  const actual = await obtenerUsuarioPorId(db, id)
  if (!actual) return { ok: false, status: 404, mensaje: 'Usuario no encontrado' }

  if (actual.rol === 'Administrador' && (await contarAdministradores(db)) <= 1) {
    return {
      ok: false,
      status: 400,
      mensaje: 'No podés eliminar al único Administrador del sistema'
    }
  }

  await db.delete(usuarios).where(eq(usuarios.id, id))
  return { ok: true, data: null }
}

export function obtenerSesion(token: string | undefined): SesionUsuario | null {
  return (token && sesiones.get(token)) || null
}

export function logout(token: string): void {
  sesiones.delete(token)
}
