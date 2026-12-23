// src/renderer/src/screens/SeguimientoProductoScreen.tsx
//
// Ficha de seguimiento de un producto (A.2). Solo Administrador, fuera del
// menú lateral: se entra con "Seguir" desde Control de stock o desde el
// aviso del Historial de ventas. Clic en un movimiento -> abre el historial
// de ventas o de compras mostrando solo esa operación.

import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../data/AuthContext'
import { seguimientoApi } from '../api/seguimiento'
import type { MovimientoSeguimiento, Seguimiento, TipoMovimiento } from '../api/types'
import { Panel, estiloBotonSecundario, estiloInput } from '../components/formularioBase'

const POR_PAGINA = 15 // movimientos que se muestran a la vez
const LOTES_VISIBLES = 5 // lotes que se ven antes de "Ver más lotes"

// Número con punto de miles (200.000)
function gs(n: number): string {
  return Math.round(n).toLocaleString('es-PY')
}

// 'AAAA-MM-DD' -> 'DD/MM/AAAA'
function fechaCorta(clave: string): string {
  const [y, m, d] = clave.split('-')
  return `${d}/${m}/${y}`
}

const estiloTh: React.CSSProperties = { padding: '6px 8px', fontSize: 14 }
const estiloTd: React.CSSProperties = { padding: '8px', fontSize: 15 }

export function SeguimientoProductoScreen({
  productoId,
  onVolver,
  onVerVenta,
  onVerCompra
}: {
  productoId: number
  onVolver: () => void
  onVerVenta: (ventaId: number) => void
  onVerCompra: (compraId: number) => void
}): React.JSX.Element {
  const { token, usuario } = useAuth()
  const esAdmin = usuario?.rol === 'Administrador' // el servidor también lo exige

  // Filtros de "Movimiento a mostrar"
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [tipo, setTipo] = useState<TipoMovimiento>('todos')
  // Validación en pantalla: "desde" no puede ser posterior a "hasta"
  const rangoInvalido = desde !== '' && hasta !== '' && desde > hasta

  const [base, setBase] = useState<Seguimiento | null>(null) // producto, tarjetas y lotes
  const [movs, setMovs] = useState<MovimientoSeguimiento[]>([])
  const [total, setTotal] = useState(0)
  const [cargando, setCargando] = useState(true)
  const [cargandoMas, setCargandoMas] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lotesExpandidos, setLotesExpandidos] = useState(false)
  const [tick, setTick] = useState(0)
  // Para descartar respuestas de "Ver más" si los filtros cambiaron en el medio
  const generacion = useRef(0)

  // Primera página: se pide de nuevo al cambiar un filtro o con "Actualizar"
  useEffect(() => {
    if (!esAdmin || rangoInvalido) return
    generacion.current++
    let cancelado = false
    seguimientoApi
      .obtener(token, productoId, {
        desde: desde || undefined,
        hasta: hasta || undefined,
        tipo,
        limite: POR_PAGINA
      })
      .then((r) => {
        if (cancelado) return
        setCargando(false)
        if (!r.ok) {
          setError(r.error.message)
          return
        }
        setError(null)
        setBase(r.data)
        setMovs(r.data.movimientos)
        setTotal(r.data.totalMovimientos)
      })
    return () => {
      cancelado = true
    }
  }, [token, productoId, desde, hasta, tipo, esAdmin, rangoInvalido, tick])

  // "Ver más": trae los siguientes 15 y los suma a los ya cargados
  const cargarMas = (): void => {
    const gen = generacion.current
    setCargandoMas(true)
    seguimientoApi
      .obtener(token, productoId, {
        desde: desde || undefined,
        hasta: hasta || undefined,
        tipo,
        limite: POR_PAGINA,
        desplazamiento: movs.length
      })
      .then((r) => {
        setCargandoMas(false)
        if (gen !== generacion.current) return
        if (!r.ok) {
          setError(r.error.message)
          return
        }
        setMovs((prev) => [...prev, ...r.data.movimientos])
        setTotal(r.data.totalMovimientos)
      })
  }

  const abrirMovimiento = (m: MovimientoSeguimiento): void => {
    if (m.tipo === 'Venta' && m.ventaId !== null) onVerVenta(m.ventaId)
    else if (m.tipo === 'Compra' && m.compraId !== null) onVerCompra(m.compraId)
  }

  if (!esAdmin) {
    return <p>Solo el Administrador puede ver el seguimiento de un producto.</p>
  }

  const lotesVisibles = base
    ? lotesExpandidos
      ? base.lotes
      : base.lotes.slice(0, LOTES_VISIBLES)
    : []

  return (
    <div>
      <button
        type="button"
        onClick={onVolver}
        style={{ ...estiloBotonSecundario, marginBottom: 8 }}
      >
        ← Volver al control de stock
      </button>
      <h2 style={{ marginTop: 0 }}>
        Seguimiento: {base ? base.producto.nombre : '…'}
        {base?.producto.marcaNombre ? ` — ${base.producto.marcaNombre}` : ''}
      </h2>

      {cargando ? (
        <p style={{ color: 'var(--color-text-muted)' }}>Cargando…</p>
      ) : !base ? (
        <p style={{ color: 'var(--color-alert)' }}>{error ?? 'No se pudo cargar el producto.'}</p>
      ) : (
        <>
          {/* Tarjetas: usan todo el historial del producto */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: 'var(--space-3)',
              marginBottom: 'var(--space-3)'
            }}
          >
            {[
              { titulo: 'Queda en stock', valor: gs(base.tarjetas.stock) },
              { titulo: 'Comprado', valor: gs(base.tarjetas.comprado) },
              { titulo: 'Vendido', valor: gs(base.tarjetas.vendido) },
              { titulo: 'Ganancia estimada (Gs.)', valor: gs(base.tarjetas.ganancia) }
            ].map((t) => (
              <div
                key={t.titulo}
                style={{
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius)',
                  padding: 'var(--space-4)'
                }}
              >
                <div style={{ fontSize: 14, color: 'var(--color-text-muted)' }}>{t.titulo}</div>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{t.valor}</div>
              </div>
            ))}
          </div>

          {/* Lotes de compra: más nuevo primero; 5 a la vez, el resto con scroll propio */}
          <Panel title="Lotes de compra">
            {base.lotes.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>
                Este producto todavía no tiene compras.
              </p>
            ) : (
              <>
                <div style={{ maxHeight: lotesExpandidos ? 290 : undefined, overflowY: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr
                        style={{
                          textAlign: 'left',
                          color: 'var(--color-text-muted)',
                          position: 'sticky',
                          top: 0,
                          background: 'var(--color-surface)'
                        }}
                      >
                        <th style={estiloTh}>Compra</th>
                        <th style={estiloTh}>Proveedor</th>
                        <th style={{ ...estiloTh, textAlign: 'right' }}>Comprado</th>
                        <th style={{ ...estiloTh, textAlign: 'right' }}>Vendido</th>
                        <th style={{ ...estiloTh, textAlign: 'right' }}>Queda</th>
                        <th style={{ ...estiloTh, textAlign: 'right' }}>Costo (Gs.)</th>
                        <th style={estiloTh}>Garantía proveedor</th>
                        <th style={estiloTh}>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lotesVisibles.map((l) => (
                        <tr key={l.id} style={{ borderTop: '1px solid var(--color-border)' }}>
                          <td style={estiloTd}>{fechaCorta(l.fecha)}</td>
                          <td style={estiloTd}>{l.proveedorNombre}</td>
                          <td style={{ ...estiloTd, textAlign: 'right' }}>{gs(l.comprado)}</td>
                          <td style={{ ...estiloTd, textAlign: 'right' }}>{gs(l.vendido)}</td>
                          <td style={{ ...estiloTd, textAlign: 'right' }}>{gs(l.queda)}</td>
                          <td style={{ ...estiloTd, textAlign: 'right' }}>{gs(l.precioCompra)}</td>
                          <td style={estiloTd}>
                            {l.garantiaProveedor !== null ? `${l.garantiaProveedor} meses` : '—'}
                          </td>
                          <td style={{ ...estiloTd, fontWeight: 600 }}>{l.estado}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {base.lotes.length > LOTES_VISIBLES && (
                  <button
                    type="button"
                    onClick={() => setLotesExpandidos((v) => !v)}
                    style={{ ...estiloBotonSecundario, marginTop: 8 }}
                  >
                    {lotesExpandidos
                      ? 'Ver menos lotes'
                      : `Ver más lotes (${base.lotes.length - LOTES_VISIBLES} más)`}
                  </button>
                )}
              </>
            )}
          </Panel>

          {/* Movimientos: compras y ventas juntas, filtradas por período y tipo */}
          <Panel title="Movimiento a mostrar">
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 'var(--space-4)',
                alignItems: 'flex-end',
                marginBottom: 'var(--space-3)'
              }}
            >
              <div>
                <label style={{ fontSize: 13, display: 'block' }}>Desde</label>
                <input
                  type="date"
                  value={desde}
                  onChange={(e) => setDesde(e.target.value)}
                  style={estiloInput}
                />
              </div>
              <div>
                <label style={{ fontSize: 13, display: 'block' }}>Hasta</label>
                <input
                  type="date"
                  value={hasta}
                  onChange={(e) => setHasta(e.target.value)}
                  style={estiloInput}
                />
              </div>
              <div>
                <label style={{ fontSize: 13, display: 'block' }}>Tipo</label>
                <select
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as TipoMovimiento)}
                  style={estiloInput}
                >
                  <option value="todos">Compras y ventas</option>
                  <option value="compras">Solo compras</option>
                  <option value="ventas">Solo ventas</option>
                </select>
              </div>
              {(desde !== '' || hasta !== '' || tipo !== 'todos') && (
                <button
                  type="button"
                  style={estiloBotonSecundario}
                  onClick={() => {
                    setDesde('')
                    setHasta('')
                    setTipo('todos')
                  }}
                >
                  Limpiar filtros
                </button>
              )}
              <button
                type="button"
                style={{ ...estiloBotonSecundario, marginLeft: 'auto' }}
                onClick={() => setTick((t) => t + 1)}
              >
                ↻ Actualizar
              </button>
            </div>

            {rangoInvalido && (
              <p style={{ color: 'var(--color-alert)', margin: '0 0 8px 0' }}>
                La fecha &quot;Desde&quot; no puede ser posterior a &quot;Hasta&quot;.
              </p>
            )}
            {error && <p style={{ color: 'var(--color-alert)', margin: '0 0 8px 0' }}>{error}</p>}

            {movs.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>
                No hay movimientos con estos filtros.
              </p>
            ) : (
              <>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ textAlign: 'left', color: 'var(--color-text-muted)' }}>
                      <th style={estiloTh}>Fecha</th>
                      <th style={estiloTh}>Tipo</th>
                      <th style={estiloTh}>Detalle</th>
                      <th style={{ ...estiloTh, textAlign: 'right' }}>Cant.</th>
                      <th style={{ ...estiloTh, textAlign: 'right' }}>Monto (Gs.)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movs.map((m) => (
                      <tr
                        key={`${m.tipo}-${m.ventaId ?? m.compraId}`}
                        className="fila-clickeable"
                        tabIndex={0}
                        title={
                          m.tipo === 'Venta'
                            ? 'Abrir en el historial de ventas'
                            : 'Abrir en el historial de compras'
                        }
                        onClick={() => abrirMovimiento(m)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') abrirMovimiento(m)
                        }}
                        style={{ borderTop: '1px solid var(--color-border)', cursor: 'pointer' }}
                      >
                        <td style={estiloTd}>{fechaCorta(m.fecha)}</td>
                        <td style={estiloTd}>
                          <span
                            style={{
                              padding: '2px 10px',
                              borderRadius: 999,
                              fontWeight: 700,
                              fontSize: 13,
                              background:
                                m.tipo === 'Venta' ? 'var(--color-accent)' : 'var(--color-bg)',
                              color: m.tipo === 'Venta' ? 'var(--color-on-accent)' : 'inherit',
                              border: '1px solid var(--color-border)'
                            }}
                          >
                            {m.tipo}
                          </span>
                        </td>
                        <td style={estiloTd}>{m.detalle}</td>
                        <td style={{ ...estiloTd, textAlign: 'right' }}>
                          {m.cantidad > 0 ? `+${gs(m.cantidad)}` : `−${gs(-m.cantidad)}`}
                        </td>
                        <td style={{ ...estiloTd, textAlign: 'right' }}>{gs(m.monto)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {movs.length < total && (
                  <button
                    type="button"
                    onClick={cargarMas}
                    disabled={cargandoMas}
                    style={{ ...estiloBotonSecundario, marginTop: 8 }}
                  >
                    {cargandoMas ? 'Cargando…' : `Ver más (${total - movs.length} restantes)`}
                  </button>
                )}
              </>
            )}
          </Panel>
        </>
      )}
    </div>
  )
}
