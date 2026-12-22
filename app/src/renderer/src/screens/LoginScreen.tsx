// src/renderer/src/screens/LoginScreen.tsx
//
// Pantalla de inicio de sesión. Se muestra mientras no haya un usuario
// autenticado; reemplaza al selector de rol del prototipo.

import { useState, type FormEvent } from 'react'
import { useAuth } from '../data/AuthContext'
import { useNavegacionConEnter } from './useNavegacionConEnter'

export function LoginScreen(): React.JSX.Element {
  const { iniciarSesion } = useAuth()
  const [usuarioLogin, setUsuarioLogin] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false) // evita enviar dos veces el formulario

  // Envía las credenciales; lo usan el botón y el Enter del último campo.
  async function enviar(): Promise<void> {
    if (enviando || !usuarioLogin || !contrasena) return
    setError(null)
    setEnviando(true)
    const mensaje = await iniciarSesion(usuarioLogin.trim(), contrasena)
    setEnviando(false)
    if (mensaje) setError(mensaje)
  }

  function manejarEnvio(e: FormEvent): void {
    e.preventDefault() // evita que el navegador recargue la página
    void enviar()
  }

  const nav = useNavegacionConEnter(() => void enviar())

  return (
    <div
      style={{
        // Dentro de <EscalaApp> (App.tsx): 100% del contenedor ya
        // compensado, no 100vh real (ver la nota de ZOOM en App.tsx).
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <form
        onSubmit={manejarEnvio}
        style={{
          width: 'min(320px, 90vw)',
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
            Iniciá sesión para continuar
          </div>
        </div>

        <div {...nav} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            Usuario
            <input
              value={usuarioLogin}
              maxLength={50}
              onChange={(e) => setUsuarioLogin(e.target.value)}
              autoComplete="username"
              style={{
                padding: 'var(--space-2)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius)'
              }}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            Contraseña
            <input
              type="password"
              maxLength={200}
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              autoComplete="current-password"
              style={{
                padding: 'var(--space-2)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius)'
              }}
            />
          </label>
        </div>

        {/* Mensaje de error (usuario o contraseña incorrectos, servidor caído, etc.) */}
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
          disabled={enviando || !usuarioLogin || !contrasena}
          style={{
            padding: 'var(--space-2)',
            border: 'none',
            borderRadius: 'var(--radius)',
            background: 'var(--color-accent)',
            color: 'var(--color-on-accent)',
            fontWeight: 600,
            opacity: enviando || !usuarioLogin || !contrasena ? 0.6 : 1
          }}
        >
          {enviando ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
    </div>
  )
}
