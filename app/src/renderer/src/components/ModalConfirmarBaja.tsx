// src/renderer/src/components/ModalConfirmarBaja.tsx
//
// Modal de confirmación de borrado (Sprint 5, punto 2). Lo usan Categorías,
// Marcas y Proveedores. Si el servidor rechaza el borrado (por ejemplo, por
// una FK), el modal queda abierto mostrando el mensaje, para que el
// Administrador lo lea en contexto.

import { useState } from 'react'
import { Modal } from './Modal'
import { MensajeError, estiloBotonSecundario } from './formularioBase'

const estiloBotonPeligro: React.CSSProperties = {
  padding: '6px 14px',
  border: '1px solid var(--color-alert)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-alert-bg)',
  color: 'var(--color-alert)',
  fontWeight: 600
}

export function ModalConfirmarBaja({
  titulo,
  pregunta,
  onConfirmar,
  onCerrar
}: {
  titulo: string
  pregunta: string
  // Devuelve el mensaje de error, o null si el borrado salió bien.
  onConfirmar: () => Promise<string | null>
  onCerrar: () => void
}): React.JSX.Element {
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // El anillo de foco global (tokens.css) usa `:focus-visible`, que en
  // Chromium NO se activa para un <button> enfocado por script (el
  // `autoFocus` de acá abajo) — solo para foco llegado por teclado (Tab).
  // Por eso "Cancelar" quedaba con el foco puesto (Enter lo confirma) pero
  // sin ningún indicador visual, nada avisaba que Enter iba a cerrar el
  // modal en vez de borrar. Se fuerza el mismo anillo a mano con `:focus`
  // (vía onFocus/onBlur) solo en este botón puntual, en vez de tocar la
  // regla global — un `:focus` global volvería a mostrar el anillo también
  // en foco por mouse en toda la app, que es justamente lo que `tokens.css`
  // evita a propósito (ver el comentario de esa sección).
  const [cancelarConFoco, setCancelarConFoco] = useState(false)

  const confirmar = async (): Promise<void> => {
    setGuardando(true)
    setError(null)
    const err = await onConfirmar()
    if (err) {
      setError(err)
      setGuardando(false)
      return
    }
    onCerrar()
  }

  return (
    <Modal titulo={titulo} ancho={440} onCerrar={onCerrar}>
      <p style={{ margin: '0 0 var(--space-3) 0', fontSize: 13 }}>{pregunta}</p>
      <div style={{ display: 'flex', gap: 'var(--space-2)', justifyContent: 'flex-end' }}>
        <button
          autoFocus
          onClick={onCerrar}
          onFocus={() => setCancelarConFoco(true)}
          onBlur={() => setCancelarConFoco(false)}
          style={{
            ...estiloBotonSecundario,
            ...(cancelarConFoco && {
              outline: '2px solid var(--color-focus)',
              outlineOffset: -2
            })
          }}
        >
          Cancelar
        </button>
        <button onClick={confirmar} disabled={guardando} style={estiloBotonPeligro}>
          Sí, eliminar
        </button>
      </div>
      <MensajeError mensaje={error} />
    </Modal>
  )
}
