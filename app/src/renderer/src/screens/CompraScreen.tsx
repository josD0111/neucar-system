// src/renderer/src/screens/CompraScreen.tsx
//
// Alta de compras (HU-14, HU-15, HU-16), separada del historial (ver
// HistorialComprasScreen) y de Control de stock. Reusa los formularios de
// components/ sin cambiar su lógica de negocio (lotes, garantía, etc.).
// Dos modos: compra de un producto existente, o producto nuevo con su
// primer lote.
//
// Sprint 4, punto 3: la lista de productos existentes muestra marca y stock
// mínimo (el nombre de la marca se resuelve acá con useMarcas, porque el
// listado de productos solo trae `marcaId`).
//
// Sprint 5, punto 3: hover en esa misma lista. La clase `.tarjeta-clickeable`
// (main.css) pone el `background` y el `border` tanto en reposo como en
// hover, en vez de fijarlos inline en el botón como antes — un estilo
// inline no se puede "ganar" con un simple `:hover` en CSS.

import { useEffect, useMemo, useState } from 'react'
import { useCategorias, useMarcas, useProductos, useProveedores } from '../api/hooks'
import { useAuth } from '../data/AuthContext'
import { FormularioCompra } from '../components/FormularioCompra'
import { FormularioProductoNuevo } from '../components/FormularioProductoNuevo'
import type { Producto } from '../api/types'

type Modo = 'existente' | 'nuevo'

// Columnas de la lista de productos: Producto | Marca | Stock | Stock mín.
// Se usa igual en el encabezado y en cada fila para que queden alineadas.
const COLUMNAS_LISTA = '1fr 160px 70px 90px'

const panel: React.CSSProperties = {
  background: 'var(--color-surface)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  padding: 'var(--space-4)',
  marginBottom: 'var(--space-3)'
}

function botonModo(activo: boolean): React.CSSProperties {
  return {
    padding: '6px 14px',
    border: `1px solid ${activo ? 'var(--color-accent)' : 'var(--color-border)'}`,
    borderRadius: 'var(--radius)',
    background: activo ? 'var(--color-accent)' : 'var(--color-surface)',
    color: activo ? 'var(--color-on-accent)' : 'var(--color-text)',
    fontWeight: activo ? 600 : 400
  }
}

export function CompraScreen(): React.JSX.Element {
  const { token } = useAuth()
  const [modo, setModo] = useState<Modo>('existente')
  const [texto, setTexto] = useState('')
  const [q, setQ] = useState('')
  const [elegido, setElegido] = useState<Producto | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  // Debounce del buscador (300 ms) para no pedir en cada tecla.
  useEffect(() => {
    const id = setTimeout(() => setQ(texto.trim()), 300)
    return () => clearTimeout(id)
  }, [texto])

  // Sprint 6, B.2: cuántos productos existentes mostrar en el buscador.
  // Arranca en 10 y crece de a 10 con el botón "Cargar más". Se reinicia
  // cuando cambia la búsqueda para no arrastrar una página larga de la
  // búsqueda anterior.
  const [porPagina, setPorPagina] = useState(10)
  // Reseteo durante el render (no en un useEffect, que dispararía un
  // setState síncrono dentro del efecto — react-hooks/set-state-in-effect):
  // se compara `q` contra el valor visto en el render anterior y, si
  // cambió, se ajustan ambos estados ya mismo. React vuelve a renderizar
  // con los valores nuevos antes de pintar nada, así que no hay parpadeo
  // ni un render de más — mismo resultado que el efecto, sin el efecto.
  // (Patrón recomendado por React para "ajustar estado cuando cambia un
  // prop/valor": https://react.dev/learn/you-might-not-need-an-effect)
  const [qVisto, setQVisto] = useState(q)
  if (q !== qVisto) {
    setQVisto(q)
    setPorPagina(10)
  }

  const proveedores = useProveedores(token)
  const categorias = useCategorias(token)
  const marcas = useMarcas(token)
  const resultados = useProductos({ q: q || undefined, pagina: 1, porPagina })

  // id de marca -> nombre, para mostrar la marca de cada producto.
  const nombreMarca = useMemo(
    () => new Map(marcas.datos.map((m) => [m.id, m.nombre])),
    [marcas.datos]
  )

  const cambiarModo = (m: Modo): void => {
    setModo(m)
    setElegido(null)
    setAviso(null)
  }

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Nueva compra</h2>
      <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: -8 }}>
        Cada compra crea un lote de stock. El historial está en &ldquo;Historial de compras&rdquo;.
      </p>

      <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
        <button onClick={() => cambiarModo('existente')} style={botonModo(modo === 'existente')}>
          Producto existente
        </button>
        <button onClick={() => cambiarModo('nuevo')} style={botonModo(modo === 'nuevo')}>
          Producto nuevo
        </button>
      </div>

      {aviso && (
        <div style={{ ...panel, color: 'var(--color-ok)', fontWeight: 600, fontSize: 13 }}>
          {aviso}
        </div>
      )}

      {modo === 'nuevo' ? (
        <FormularioProductoNuevo
          categorias={categorias.datos}
          marcas={marcas.datos}
          proveedores={proveedores.datos}
          onCategoriaCreada={categorias.refrescar}
          onMarcaCreada={marcas.refrescar}
          onProveedorCreado={proveedores.refrescar}
          onCerrar={() => setModo('existente')}
          onGuardado={() => setAviso('Producto y primer lote registrados.')}
        />
      ) : elegido ? (
        <div style={panel}>
          <h3 style={{ margin: '0 0 var(--space-2) 0', fontSize: 14 }}>
            Compra de: {elegido.nombre}
          </h3>
          <FormularioCompra
            productoId={elegido.id}
            proveedores={proveedores.datos}
            onProveedorCreado={proveedores.refrescar}
            onCerrar={() => setElegido(null)}
            onGuardado={() => {
              setAviso(`Compra registrada: ${elegido.nombre}.`)
              // Sprint 5.2, punto 2: el listado de productos (useProductos) tiene
              // caché por dependencias y no se entera de que esta compra cambió
              // el stock — hay que pedirle explícitamente que se actualice.
              resultados.refrescar()
            }}
          />
        </div>
      ) : (
        <div style={panel}>
          <label style={{ fontSize: 16, color: 'var(--color-text-muted)', display: 'block' }}>
            Buscar producto
          </label>
          <div style={{ position: 'relative', width: 400 }}>
            <input
              autoFocus
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setTexto('')
              }}
              placeholder="Ej: batería, filtro..."
              style={{
                padding: '4px 28px 4px 4px',
                width: '100%',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius)'
              }}
            />
            {texto && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => setTexto('')}
                style={{
                  position: 'absolute',
                  right: 4,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--color-text-muted)',
                  fontSize: 16,
                  lineHeight: 1,
                  padding: 4,
                  cursor: 'pointer'
                }}
              >
                ×
              </button>
            )}
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
              marginTop: 'var(--space-3)'
            }}
          >
            {resultados.datos.items.length === 0 && !resultados.cargando && (
              <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
                No hay productos con ese nombre. Si es nuevo, usá &ldquo;Producto nuevo&rdquo;.
              </span>
            )}

            {/* Encabezado de columnas (solo si hay productos para mostrar) */}
            {resultados.datos.items.length > 0 && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: COLUMNAS_LISTA,
                  gap: 8,
                  padding: '0 10px',
                  fontSize: 14,
                  color: 'var(--color-text-muted)'
                }}
              >
                <span>Producto</span>
                <span>Marca</span>
                <span style={{ textAlign: 'center' }}>Stock</span>
                <span style={{ textAlign: 'center' }}>Stock mín.</span>
              </div>
            )}

            {resultados.datos.items.map((p) => (
              <button
                key={p.id}
                className="tarjeta-clickeable"
                onClick={() => {
                  setElegido(p)
                  setAviso(null)
                }}
                style={{
                  textAlign: 'left',
                  padding: '6px 10px',
                  borderRadius: 'var(--radius)',
                  display: 'grid',
                  gridTemplateColumns: COLUMNAS_LISTA,
                  gap: 8,
                  alignItems: 'center'
                }}
              >
                <span>{p.nombre}</span>
                <span>{p.marcaId !== null ? (nombreMarca.get(p.marcaId) ?? '—') : '—'}</span>
                <span className="font-data" style={{ textAlign: 'center' }}>
                  {p.stock}
                </span>
                <span
                  className="font-data"
                  style={{ textAlign: 'center', color: 'var(--color-text-muted)' }}
                >
                  {p.stockMinimo ?? '—'}
                </span>
              </button>
            ))}
            {resultados.datos.total > resultados.datos.items.length && (
              <button
                className="tarjeta-clickeable"
                onClick={() => setPorPagina((p) => p + 10)}
                style={{
                  marginTop: 4,
                  padding: '4px 10px',
                  alignSelf: 'flex-start',
                  fontSize: 12,
                  borderRadius: 'var(--radius)',
                  color: 'var(--color-text)',
                  fontWeight: 600
                }}
              >
                Cargar más ({resultados.datos.items.length} de {resultados.datos.total})
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
