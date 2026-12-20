// src/renderer/src/data/AuthContext.tsx
//
// Estado de sesión compartido por toda la app: quién está logueado, su token,
// y las acciones de iniciar y cerrar sesión. Reemplaza al selector "Ver como"
// del prototipo (el rol ahora viene del usuario real autenticado).

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { apiFetch, registrarSesionVencida } from '../api/client'
import type { Rol } from '../components/Sidebar'
// Datos públicos del usuario (la contraseña nunca sale del servidor).
export interface Usuario {
  id: number
  nombre: string
  usuarioLogin: string
  rol: Rol
}

interface AuthContextValue {
  usuario: Usuario | null // null = nadie logueado
  token: string | null
  cargando: boolean // true mientras se verifica una sesión guardada al abrir la app
  // null mientras no se consultó todavía (ver "cargando"); false = ya hay al
  // menos un usuario (login normal); true = sistema recién instalado, sin
  // ningún usuario (setup inicial). Ver A.1, sprint 6.
  hayUsuarios: boolean | null
  // Devuelve null si el login fue exitoso, o el mensaje de error si falló.
  iniciarSesion: (usuarioLogin: string, contrasena: string) => Promise<string | null>
  cerrarSesion: () => Promise<void>
  // Usada por SetupInicialScreen tras crear el primer Administrador: deja la
  // sesión abierta igual que un login exitoso, sin volver a pedir credenciales.
  setupCompletado: (token: string, usuario: Usuario) => void
  // Actualiza el usuario logueado en memoria con los campos indicados, sin
  // pedirle de nuevo al servidor. La usa UsuariosScreen cuando el propio
  // usuario logueado se edita a sí mismo desde la gestión de usuarios (el
  // estado `usuario` de este contexto es independiente de la lista que lee
  // esa pantalla, así que si no se llama a esto el Sidebar queda desactualizado).
  actualizarUsuarioActual: (datos: Partial<Usuario>) => void
}

// Clave bajo la cual se guarda el token en sessionStorage, para que una
// recarga de la ventana (Ctrl+R) no obligue a loguearse de nuevo.
const TOKEN_KEY = 'neucar.token'

// Lectura y escritura protegidas: si el storage no está disponible, la app sigue funcionando.
function leerToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}
function guardarToken(token: string | null): void {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token)
    else sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    /* sin storage: la sesión dura solo mientras no se recargue la ventana */
  }
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [hayUsuarios, setHayUsuarios] = useState<boolean | null>(null)

  // Si el servidor rechaza el token en cualquier petición, cerramos la sesión
  // local y la app vuelve sola a la pantalla de login.
  useEffect(() => {
    registrarSesionVencida(() => {
      guardarToken(null)
      setToken(null)
      setUsuario(null)
    })
    return () => registrarSesionVencida(null)
  }, [])
  // Al abrir la app: si había un token guardado, le preguntamos al servidor
  // si sigue siendo válido (GET /api/auth/me) para restaurar la sesión. Si
  // no había token, en cambio, hay que averiguar si el sistema ya tiene
  // usuarios (GET /api/auth/estado) para decidir entre login y setup
  // inicial — ver A.1, sprint 6.
  useEffect(() => {
    const guardado = leerToken()
    if (!guardado) {
      apiFetch<{ hayUsuarios: boolean }>('/api/auth/estado').then((r) => {
        // Si la consulta falla (servidor no respondió todavía), asumimos que
        // sí hay usuarios: es el caso normal y evita mostrar por error el
        // setup inicial en una instalación que ya está configurada.
        setHayUsuarios(r.ok ? r.data.hayUsuarios : true)
        setCargando(false)
      })
      return
    }
    apiFetch<{ usuario: Usuario }>('/api/auth/me', { token: guardado }).then((r) => {
      // Hay un token guardado: necesariamente ya existía al menos un usuario.
      // Se fija acá (junto con el resto) en vez de sincrónico en el cuerpo
      // del efecto, para no disparar un setState síncrono dentro de un
      // useEffect (react-hooks/set-state-in-effect) — el resultado es el
      // mismo, solo que ahora se actualiza junto con usuario/token en un
      // solo batch, en vez de en dos renders separados.
      setHayUsuarios(true)
      if (r.ok) {
        setUsuario(r.data.usuario)
        setToken(guardado)
      } else {
        guardarToken(null) // token vencido o inválido (por ejemplo, se reinició la app)
      }
      setCargando(false)
    })
  }, [])

  // Pide el login al servidor y, si sale bien, guarda usuario y token.
  const iniciarSesion = useCallback(
    async (usuarioLogin: string, contrasena: string): Promise<string | null> => {
      const r = await apiFetch<{ token: string; usuario: Usuario }>('/api/auth/login', {
        method: 'POST',
        body: { usuarioLogin, contrasena }
      })
      if (!r.ok) return r.error.message
      guardarToken(r.data.token)
      setToken(r.data.token)
      setUsuario(r.data.usuario)
      return null
    },
    []
  )

  // Avisa al servidor para que borre la sesión y limpia el estado local.
  const cerrarSesion = useCallback(async (): Promise<void> => {
    if (token) await apiFetch('/api/auth/logout', { method: 'POST', token })
    guardarToken(null)
    setToken(null)
    setUsuario(null)
  }, [token])

  // Deja la sesión abierta con lo que devolvió POST /api/auth/setup-inicial,
  // igual que hace iniciarSesion con /login.
  const setupCompletado = useCallback((tokenNuevo: string, usuarioNuevo: Usuario): void => {
    guardarToken(tokenNuevo)
    setToken(tokenNuevo)
    setUsuario(usuarioNuevo)
    setHayUsuarios(true)
  }, [])

  const actualizarUsuarioActual = useCallback((datos: Partial<Usuario>): void => {
    setUsuario((prev) => (prev ? { ...prev, ...datos } : prev))
  }, [])

  return (
    <AuthContext.Provider
      value={{
        usuario,
        token,
        cargando,
        hayUsuarios,
        iniciarSesion,
        cerrarSesion,
        setupCompletado,
        actualizarUsuarioActual
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// Hook para leer la sesión desde cualquier componente. Va pegado al Provider
// a propósito (patrón estándar de Context) — lo usan 28 archivos, así que
// separarlo en otro archivo no se justifica solo por la advertencia de fast
// refresh de abajo.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}
