// src/renderer/src/components/Modal.tsx
//
// Contenedor genérico de modales (Sprint 4, punto 2). Misma estética que
// ModalConfirmarCredito. El padre lo monta SOLO cuando hay que mostrarlo
// (`{abierto && <Modal ...>}`), así los formularios de adentro se montan al
// abrir y su foco inicial (useNavegacionConEnter) funciona.
//
// Se cierra con la X o con Esc. A propósito NO se cierra al hacer clic en el
// fondo, para no perder lo tipeado por un clic accidental. Los botones
// Guardar/Cancelar los pone cada formulario.

import { useEffect, useId } from 'react'

export function Modal({
  titulo,
  ancho = 640,
  onCerrar,
  children
}: {
  titulo: string
  ancho?: number
  onCerrar: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const tituloId = useId()

  // Esc cierra el modal. Los campos con su propio Esc (SelectorBuscable)
  // frenan la propagación cuando lo usan, así que no cierran el modal de
  // rebote.
  useEffect(() => {
    const manejar = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onCerrar()
    }
    document.addEventListener('keydown', manejar)
    return () => document.removeEventListener('keydown', manejar)
  }, [onCerrar])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={tituloId}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 60
      }}
    >
      <div
        style={{
          background: 'var(--color-surface)',
          borderRadius: 'var(--radius)',
          padding: 'var(--space-4)',
          width: ancho,
          maxWidth: 'calc(100vw - 32px)',
          // Respeta el zoom global de la interfaz (--zoom-ui, ver tokens.css).
          maxHeight: 'calc(100vh / var(--zoom-ui, 1) - 48px)',
          overflowY: 'auto'
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 'var(--space-3)'
          }}
        >
          <h3 id={tituloId} style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>
            {titulo}
          </h3>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            title="Cerrar"
            style={{
              border: 'none',
              background: 'none',
              fontSize: 20,
              lineHeight: 1,
              padding: '0 4px',
              color: 'var(--color-text-muted)',
              cursor: 'pointer'
            }}
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}