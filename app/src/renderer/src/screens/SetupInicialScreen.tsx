// src/renderer/src/screens/SetupInicialScreen.tsx
//
// Pantalla de setup inicial (A.1, sprint 6). Se muestra en vez del login
// cuando el sistema todavía no tiene ningún usuario (instalación recién
// hecha): el propio dueño del sistema crea acá su usuario Administrador,
// con el nombre, usuario de login y contraseña que él elige. No existe
// ninguna contraseña por defecto que mostrar ni recordar — ver el
// comentario de db/seed.ts y context/04-planificacion/plan-gestion-usuarios.md.

import { useState, type FormEvent } from 'react'
import type { Usuario } from '../data/AuthContext'
import { useAuth } from '../data/AuthContext'
import { apiFetch } from '../api/client'
import { useNavegacionConEnter } from './useNavegacionConEnter'

const estiloInput: React.CSSProperties = {
  padding: 'var(--space-2)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)'
}

export function SetupInicialScreen(): React.JSX.Element {
  const { setupCompletado } = useAuth()
  const [nombre, setNombre] = useState('')
  const [usuarioLogin, setUsuarioLogin] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const listo = nombre.trim() && usuarioLogin.trim() && contrasena && confirmacion

  async function enviar(): Promise<void> {
    if (enviando || !listo) return
    setError(null)

    if (contrasena.length < 4) {
      setError('La contraseña debe tener al menos 4 caracteres')
      return
    }
    if (contrasena !== confirmacion) {
      setError('Las contraseñas no coinciden')
      return
    }

    setEnviando(true)
    const r = await apiFetch<{ token: string; usuario: Usuario }>('/api/auth/setup-inicial', {
      method: 'POST',
      body: { nombre: nombre.trim(), usuarioLogin: usuarioLogin.trim(), contrasena }
    })
    setEnviando(false)
    if (!r.ok) {
      setError(r.error.message)
      return
    }
    setupCompletado(r.data.token, r.data.usuario)
  }

  function manejarEnvio(e: FormEvent): void {
    e.preventDefault()
    void enviar()
  }

  const nav = useNavegacionConEnter(() => void enviar())

  return (
    <div
      style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <form
        onSubmit={manejarEnvio}
        style={{
          width: 'min(360px, 90vw)',
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius)',
          padding: 'var(--space-4)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-3)'
        }}
      >
        <div>
          <div style={{ fontFamily: 'var(--font-data)', fontSize: 26, fontWeight: 600 }}>
            Neucar
          </div>
          <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
            Primer arranque: creá tu usuario Administrador para empezar a usar el sistema.
          </div>
        </div>

        <div {...nav} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            Nombre completo
            <input
              value={nombre}
              maxLength={100}
              onChange={(e) => setNombre(e.target.value)}
              style={estiloInput}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            Usuario para iniciar sesión
            <input
              value={usuarioLogin}
              maxLength={50}
              onChange={(e) => setUsuarioLogin(e.target.value)}
              autoComplete="username"
              style={estiloInput}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            Contraseña
            <input
              type="password"
              maxLength={200}
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              autoComplete="new-password"
              style={estiloInput}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            Confirmar contraseña
            <input
              type="password"
              maxLength={200}
              value={confirmacion}
              onChange={(e) => setConfirmacion(e.target.value)}
              autoComplete="new-password"
              style={estiloInput}
            />
          </label>
        </div>

        {error && (
          <div
            style={{
              background: 'var(--color-alert-bg)',
              color: 'var(--color-alert)',
              padding: 'var(--space-2)',
              borderRadius: 'var(--radius)',
              fontSize: 13
            }}
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={enviando || !listo}
          style={{
            padding: 'var(--space-2)',
            border: 'none',
            borderRadius: 'var(--radius)',
            background: 'var(--color-accent)',
            color: 'var(--color-on-accent)',
            fontWeight: 600,
            opacity: enviando || !listo ? 0.6 : 1
          }}
        >
          {enviando ? 'Creando…' : 'Crear usuario e ingresar'}
        </button>
      </form>
    </div>
  )
}
