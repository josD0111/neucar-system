// src/renderer/src/api/usuarios.ts
//
// Cliente de la gestión de usuarios del sistema (A.1, sprint 6). Todas las
// rutas exigen sesión y rol Administrador (ver routes/usuarios.ts), por eso
// usan apiFetch (con token) y no `api`, mismo criterio que marcas.ts.

import { apiFetch, type ApiFail, type ApiOk } from './client'
import type { Usuario } from '../data/AuthContext'
import type { Rol } from '../components/Sidebar'

type Resp<T> = Promise<ApiOk<T> | ApiFail>

export interface DatosUsuario {
  nombre: string
  usuarioLogin: string
  rol: Rol
}

export const usuariosApi = {
  listar: (token: string): Resp<Usuario[]> => apiFetch<Usuario[]>('/api/usuarios', { token }),

  crear: (token: string, datos: DatosUsuario & { contrasena: string }): Resp<Usuario> =>
    apiFetch<Usuario>('/api/usuarios', { method: 'POST', body: datos, token }),

  editar: (token: string, id: number, datos: DatosUsuario): Resp<Usuario> =>
    apiFetch<Usuario>(`/api/usuarios/${id}`, { method: 'PUT', body: datos, token }),

  cambiarContrasena: (token: string, id: number, contrasena: string): Resp<null> =>
    apiFetch<null>(`/api/usuarios/${id}/contrasena`, {
      method: 'PUT',
      body: { contrasena },
      token
    }),

  eliminar: (token: string, id: number): Resp<null> =>
    apiFetch<null>(`/api/usuarios/${id}`, { method: 'DELETE', token })
}
