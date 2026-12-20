// src/renderer/src/components/formularioBase.tsx
//
// Piezas visuales compartidas por los formularios de productos y compras
// (antes vivían dentro de StockScreen.tsx): contenedor, campo con etiqueta,
// mensaje de error y estilos de inputs y botones.

export function Panel({
  children,
  title
}: {
  children: React.ReactNode
  title?: string
}): React.JSX.Element {
  return (
    <div
      style={{
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius)',
        padding: 'var(--space-4)',
        marginBottom: 'var(--space-3)'
      }}
    >
      {title && (
        <h3 style={{ margin: '0 0 var(--space-3) 0', fontSize: 14, fontWeight: 600 }}>{title}</h3>
      )}
      {children}
    </div>
  )
}

export function Campo({
  label,
  children,
  estiloEtiqueta
}: {
  label: string
  children: React.ReactNode
  // Override puntual de estilo para la etiqueta (ej. fontSize). Opcional:
  // sin esto, el comportamiento es el de siempre (fontSize 11) para no
  // afectar a los formularios/filtros que ya usan este componente.
  estiloEtiqueta?: React.CSSProperties
}): React.JSX.Element {
  return (
    <div>
      <label
        style={{
          fontSize: 11,
          color: 'var(--color-text)',
          display: 'block',
          ...estiloEtiqueta
        }}
      >
        {label}
      </label>
      {children}
    </div>
  )
}

export function MensajeError({ mensaje }: { mensaje: string | null }): React.JSX.Element | null {
  if (!mensaje) return null
  return (
    <p style={{ color: 'var(--color-alert)', fontSize: 12, margin: 'var(--space-2) 0 0 0' }}>
      {mensaje}
    </p>
  )
}

// Estilos de uso compartido junto a los componentes de arriba (lo usan los 9
// formularios que importan de este archivo). Separarlos en otro archivo
// evitaría la advertencia de fast refresh de abajo, pero a costa de tocar el
// import de los 9 — no vale la pena solo por eso, se deja así a propósito.
// eslint-disable-next-line react-refresh/only-export-components
export const estiloInput: React.CSSProperties = {
  padding: 4,
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)'
}

// eslint-disable-next-line react-refresh/only-export-components
export const estiloBotonPrincipal: React.CSSProperties = {
  padding: '6px 14px',
  border: 'none',
  borderRadius: 'var(--radius)',
  background: 'var(--color-accent)',
  color: 'var(--color-on-accent)',
  fontWeight: 600
}

// eslint-disable-next-line react-refresh/only-export-components
export const estiloBotonSecundario: React.CSSProperties = {
  padding: '6px 14px',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)'
}

// Mismo criterio visual que el botón "Eliminar" de CategoriaScreen.tsx.
// eslint-disable-next-line react-refresh/only-export-components
export const estiloBotonPeligro: React.CSSProperties = {
  padding: '4px 10px',
  fontSize: 12,
  border: '1px solid var(--color-alert)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-alert-bg)',
  color: 'var(--color-alert)'
}
