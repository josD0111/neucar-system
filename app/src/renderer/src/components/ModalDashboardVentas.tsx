// src/renderer/src/components/ModalDashboardVentas.tsx
//
// Dashboard de ventas por período (B.4, pedido del dueño en la reunión del
// 16/12/2026): modal con un gráfico de barras de lo VENDIDO y lo COBRADO, y
// los totales, configurable por semana, mes, semestre o año. El gráfico es
// un SVG propio (sin librería): la app es offline y así se controla la letra
// grande y el contraste que necesita el dueño. El padre lo monta SOLO cuando
// hay que mostrarlo (`{abierto && <ModalDashboardVentas .../>}`).

import { useEffect, useState } from 'react'
import { Modal } from './Modal'
import { ventasApi } from '../api/ventas'
import type { PeriodoResumen, ResumenVentas } from '../api/types'

const PERIODOS: { id: PeriodoResumen; texto: string; detalle: string }[] = [
  { id: 'semana', texto: 'Semana', detalle: 'Últimos 7 días' },
  { id: 'mes', texto: 'Mes', detalle: 'Últimos 30 días' },
  { id: 'semestre', texto: 'Semestre', detalle: 'Últimos 6 meses' },
  { id: 'anio', texto: 'Año', detalle: 'Últimos 12 meses' }
]

// Número con punto de miles (regla 2 del dueño): 1200000 -> "1.200.000".
const gs = (n: number): string => Math.round(n).toLocaleString('es-PY')

// Tope "redondo" del eje vertical (1, 2, 2.5, 5 o 10 por una potencia de 10)
// para que las líneas guía caigan en números fáciles de leer.
function topeRedondo(max: number): number {
  if (!Number.isFinite(max) || max <= 0) return 1
  const potencia = Math.pow(10, Math.floor(Math.log10(max)))
  for (const m of [1, 2, 2.5, 5, 10]) {
    if (m * potencia >= max) return m * potencia
  }
  return 10 * potencia
}

// Etiqueta del eje horizontal: 'DD/MM' por día, 'MM/AA' por mes.
function etiquetaX(clave: string, porMes: boolean): string {
  const [anio, mes, dia] = clave.split('-')
  return porMes ? `${mes}/${anio.slice(2)}` : `${dia}/${mes}`
}

function Grafico({ datos }: { datos: ResumenVentas }): React.JSX.Element {
  const W = 800
  const H = 320
  const MI = 104 // margen izquierdo: números del eje
  const MD = 12
  const MS = 12
  const MB = 34 // margen inferior: fechas
  const ancho = W - MI - MD
  const alto = H - MS - MB
  const porMes = datos.granularidad === 'mes'
  const n = datos.serie.length

  const max = Math.max(0, ...datos.serie.flatMap((p) => [p.vendido, p.cobrado]))
  const tope = topeRedondo(max)
  const anchoGrupo = ancho / n
  const anchoBarra = Math.max(2, Math.min(28, anchoGrupo * 0.4))
  const yDe = (v: number): number => MS + alto - (v / tope) * alto
  const pasoEtiquetas = Math.ceil(n / 10) // como mucho ~10 fechas visibles
  const guias = [0, 1, 2, 3, 4].map((i) => (tope * i) / 4)

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Gráfico de ventas: vendido y cobrado, ${datos.serie.length} ${porMes ? 'meses' : 'días'}`}
      style={{ width: '100%', height: 'auto', display: 'block' }}
    >
      {/* Líneas guía horizontales con su monto */}
      {guias.map((g) => (
        <g key={g}>
          <line
            x1={MI}
            x2={W - MD}
            y1={yDe(g)}
            y2={yDe(g)}
            stroke="var(--color-border)"
            strokeWidth={g === 0 ? 2 : 1}
          />
          <text
            x={MI - 8}
            y={yDe(g) + 5}
            textAnchor="end"
            fontSize={14}
            fill="var(--color-text)"
          >
            {gs(g)}
          </text>
        </g>
      ))}

      {datos.serie.map((p, i) => {
        const xCentro = MI + anchoGrupo * (i + 0.5)
        const hVendido = (p.vendido / tope) * alto
        const hCobrado = (p.cobrado / tope) * alto
        return (
          <g key={p.clave}>
            {/* <title> = texto al pasar el mouse con los montos exactos */}
            <title>
              {`${etiquetaX(p.clave, porMes)} — Vendido: ${gs(p.vendido)} Gs. · Cobrado: ${gs(p.cobrado)} Gs. · ${p.cantidad} ${p.cantidad === 1 ? 'venta' : 'ventas'}`}
            </title>
            <rect
              x={xCentro - anchoBarra - 1}
              y={yDe(p.vendido)}
              width={anchoBarra}
              height={hVendido}
              fill="var(--color-accent)"
            />
            <rect
              x={xCentro + 1}
              y={yDe(p.cobrado)}
              width={anchoBarra}
              height={hCobrado}
              fill="var(--color-ok)"
            />
            {i % pasoEtiquetas === 0 && (
              <text
                x={xCentro}
                y={H - 10}
                textAnchor="middle"
                fontSize={14}
                fill="var(--color-text)"
              >
                {etiquetaX(p.clave, porMes)}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

function Tarjeta({
  titulo,
  valor,
  sub
}: {
  titulo: string
  valor: string
  sub?: string
}): React.JSX.Element {
  return (
    <div
      style={{
        flex: '1 1 180px',
        border: '2px solid var(--color-border)',
        borderRadius: 'var(--radius)',
        padding: '8px 14px',
        background: 'var(--color-surface)'
      }}
    >
      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text-muted)' }}>
        {titulo}
      </div>
      <div className="font-data" style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.2 }}>
        {valor}
      </div>
      {sub && <div style={{ fontSize: 14, color: 'var(--color-text-muted)' }}>{sub}</div>}
    </div>
  )
}

export function ModalDashboardVentas({
  token,
  onCerrar
}: {
  token: string | null
  onCerrar: () => void
}): React.JSX.Element {
  const [periodo, setPeriodo] = useState<PeriodoResumen>('mes')
  // La respuesta guarda a qué período corresponde; así "cargando" se deduce
  // (periodo elegido !== periodo de la respuesta) sin hacer setState síncrono
  // dentro del efecto (regla react-hooks/set-state-in-effect).
  const [respuesta, setRespuesta] = useState<{
    periodo: PeriodoResumen
    r: Awaited<ReturnType<typeof ventasApi.resumen>>
  } | null>(null)

  useEffect(() => {
    let cancelado = false
    ventasApi.resumen(token, periodo).then((r) => {
      if (!cancelado) setRespuesta({ periodo, r })
    })
    return () => {
      cancelado = true // se cambió de período (o se cerró) mientras esperaba
    }
  }, [token, periodo])

  const actual = respuesta && respuesta.periodo === periodo ? respuesta.r : null
  const datos = actual && actual.ok ? actual.data : null
  const sinMovimiento = datos !== null && datos.totalVendido === 0 && datos.totalCobrado === 0

  return (
    <Modal titulo="Ventas por período" ancho={860} onCerrar={onCerrar}>
      {/* Botones de período (grandes, el elegido queda resaltado) */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        {PERIODOS.map((p) => {
          const elegido = p.id === periodo
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={elegido}
              onClick={() => setPeriodo(p.id)}
              style={{
                minHeight: 44,
                padding: '6px 18px',
                fontSize: 16,
                fontWeight: 600,
                borderRadius: 'var(--radius)',
                cursor: 'pointer',
                border: '2px solid var(--color-accent)',
                background: elegido ? 'var(--color-accent)' : 'var(--color-surface)',
                color: elegido ? 'var(--color-on-accent)' : 'var(--color-accent)'
              }}
            >
              {p.texto}
              <span style={{ fontWeight: 400, fontSize: 13, marginLeft: 8 }}>{p.detalle}</span>
            </button>
          )
        })}
      </div>

      {actual && !actual.ok && (
        <p role="alert" style={{ color: 'var(--color-alert)', fontWeight: 600 }}>
          No se pudo cargar el resumen: {actual.error.message}
        </p>
      )}
      {!actual && <p>Cargando…</p>}

      {datos && (
        <>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
            <Tarjeta titulo="Total vendido" valor={`${gs(datos.totalVendido)} Gs.`} />
            <Tarjeta titulo="Total cobrado" valor={`${gs(datos.totalCobrado)} Gs.`} />
            <Tarjeta
              titulo="Ventas registradas"
              valor={String(datos.cantidadVentas)}
              sub={`Del ${datos.desde.split('-').reverse().join('/')} al ${datos.hasta.split('-').reverse().join('/')}`}
            />
          </div>

          {sinMovimiento ? (
            <p>No hay ventas ni cobros en este período.</p>
          ) : (
            <>
              <div style={{ display: 'flex', gap: 18, marginBottom: 6, fontSize: 15 }}>
                <span>
                  <span style={{ color: 'var(--color-accent)', fontSize: 18 }}>■</span> Vendido
                </span>
                <span>
                  <span style={{ color: 'var(--color-ok)', fontSize: 18 }}>■</span> Cobrado
                </span>
                <span style={{ color: 'var(--color-text-muted)' }}>
                  Pasá el mouse por una barra para ver los montos exactos.
                </span>
              </div>
              <Grafico datos={datos} />
              <p style={{ fontSize: 14, color: 'var(--color-text-muted)', marginBottom: 0 }}>
                «Vendido» suma el total de cada venta (aunque quede a crédito). «Cobrado» suma lo
                efectivamente pagado en esos días, incluidas las cuotas de ventas anteriores. No
                incluye órdenes de servicio.
              </p>
            </>
          )}
        </>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
        <button
          type="button"
          onClick={onCerrar}
          style={{
            minHeight: 44,
            padding: '6px 20px',
            fontSize: 16,
            fontWeight: 600,
            borderRadius: 'var(--radius)',
            cursor: 'pointer',
            border: '2px solid var(--color-accent)',
            background: 'var(--color-surface)',
            color: 'var(--color-accent)'
          }}
        >
          Cerrar
        </button>
      </div>
    </Modal>
  )
}