// src/renderer/src/screens/VentasScreen.tsx
//
// Historial de ventas registradas (GET /api/ventas, GET /api/ventas/:id).
// Visible para Administrador y Empleado por igual: la restricción de rol de
// Ventas es solo sobre REGISTRAR (HU-17.1, ver services/ventas.ts), no sobre
// consultar lo ya vendido — routes/ventas.ts no exige `requireRole` acá.
//
// Patrón de carga: el listado trae clienteNombre/cantidadItems ya
// resueltos (ver services/ventas.ts, VentaListado) para no pedir el detalle
// de cada venta solo para mostrar la tabla. El detalle completo (ítems,
// saldo pendiente de la venta) se pide recién al expandir una fila, y queda en
// caché — mismo criterio que StockScreen.tsx con los lotes de un producto.
//
// Paginación (acordada el 02/11/2026): el servidor devuelve DÍAS CALENDARIO
// COMPLETOS, no una cantidad fija de ventas (ver services/ventas.ts,
// listarVentas) — así nunca se corta a la mitad un día en esta vista
// agrupada por día. Todos los filtros (cliente, método de pago, rango de
// fechas, solo con saldo pendiente) se mandan al servidor: tienen que
// aplicarse ANTES de paginar, porque filtrar en el cliente después de traer
// un bloque llevaría a perderse ventas viejas que cumplen el filtro pero
// todavía no se pidieron. "Cargar semana anterior" pide el siguiente bloque
// con el cursor `antesDe` que devolvió el bloque anterior, y lo suma a lo
// ya mostrado (nunca reemplaza ni duplica).
//
// Sprint 5, punto 3: hover en los dos niveles del listado (fila de día y,
// dentro de un día expandido, cada venta). Se usa `.tarjeta-clickeable`
// (main.css) en vez de fijar el `background` inline como antes, para poder
// expresar el `:hover` en CSS. El `border: 'none'` de estos botones sigue
// inline a propósito (acá el borde visible es el del contenedor que los
// envuelve, no el del botón): como un valor inline siempre gana sobre la
// clase, el `border` que trae `.tarjeta-clickeable` para el caso de
// CompraScreen.tsx queda sin efecto acá, sin necesidad de otra clase.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../data/AuthContext'
import { ventasApi } from '../api/ventas'
import { useClientes } from '../api/hooks'
import { ModalDashboardVentas } from '../components/ModalDashboardVentas'
import { SelectorBuscable } from '../components/SelectorBuscable'
import { CobroCredito } from '../components/CobroCredito'
import type { ItemVentaDetalle, VentaDetalle, VentaListado } from '../api/types'

const METODOS_PAGO_FILTRO = ['Todos', 'Efectivo', 'Tarjeta', 'Transferencia', 'QR'] as const
// Mismas 4 opciones, sin 'Todos' — para el formulario de cobro (ver CobroCredito).

function Panel({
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

const estiloInput: React.CSSProperties = {
  padding: 'var(--space-2)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)'
}

const estiloLabel: React.CSSProperties = {
  display: 'block',
  fontSize: 13,
  fontWeight: 500,
  color: 'var(--color-text-muted)',
  marginBottom: 4
}

const estiloBotonSecundario: React.CSSProperties = {
  padding: 'var(--space-2) var(--space-3)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)'
}

function estiloBadge(color: string, fondo: string): React.CSSProperties {
  return {
    display: 'inline-block',
    fontSize: 12,
    fontWeight: 600,
    padding: '2px 8px',
    borderRadius: 999,
    color,
    background: fondo
  }
}

// Clave de agrupación por día, en el calendario LOCAL del usuario (no UTC):
// con `fecha` ya como timestamptz (ver db/schema.ts), `v.fecha` es un
// instante absoluto correcto, pero una venta de las 23:30 en Paraguay cae en
// el día siguiente en UTC. Agrupar o filtrar por el string ISO crudo
// (`v.fecha.slice(0, 10)`) corría el día en esos casos — por eso se arma la
// clave a partir de los componentes locales de un `Date` ya convertido.
function claveFechaLocal(fecha: Date): string {
  const y = fecha.getFullYear()
  const m = String(fecha.getMonth() + 1).padStart(2, '0')
  const d = String(fecha.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

// Etiqueta legible para el encabezado de un grupo de día, con atajos para
// "Hoy"/"Ayer" (lo más común al revisar el historial del taller).
function etiquetaDia(clave: string): string {
  const hoy = claveFechaLocal(new Date())
  const ayer = new Date()
  ayer.setDate(ayer.getDate() - 1)

  const [y, m, d] = clave.split('-').map(Number)
  const fechaLegible = new Date(y, m - 1, d).toLocaleDateString('es-PY', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  })
  const capitalizada = fechaLegible.charAt(0).toUpperCase() + fechaLegible.slice(1)

  if (clave === hoy) return `Hoy · ${capitalizada}`
  if (clave === claveFechaLocal(ayer)) return `Ayer · ${capitalizada}`
  return capitalizada
}

function formatearHora(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit' })
}

function gs(valor: number | string): string {
  return Number(valor).toLocaleString('es-PY')
}

// --- Cobro de una venta a crédito ---
//
// El formulario de cobro se movió a components/CobroCredito.tsx el
// 16/11/2026, unificado con el de Órdenes de Servicio (ver ese archivo para
// el porqué). Se usa en DetalleVenta, más abajo. Desde el 22/11/2026 el
// crédito (tipo de pago, fecha prevista, saldo y cobro) vive a nivel de toda
// la Venta, no de cada ítem — ver entidades-dominio.md, sección 12.

// --- Un ítem dentro del detalle de una venta ------------------------------

function ItemDetalle({ item }: { item: ItemVentaDetalle }): React.JSX.Element {
  const subtotal = Number(item.precioUnitario) * item.cantidad
  const precioModificado = Number(item.precioUnitario) !== Number(item.precioBase)
  return (
    <div
      style={{
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius)',
        padding: 'var(--space-3)',
        // Blanco, no el gris de la bandeja que lo contiene (ItemDetalle se
        // dibuja dentro del `<div>` gris de DetalleVenta/VentasScreen): con
        // el mismo gris de fondo, la tarjeta del ítem quedaba invisible
        // contra su contenedor.
        background: 'var(--color-surface)',
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.04)'
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 'var(--space-2)',
          flexWrap: 'wrap'
        }}
      >
        <div>
          <div style={{ fontWeight: 600 }}>{item.productoNombre}</div>
          <div className="font-data" style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
            {item.cantidad} × Gs. {gs(item.precioUnitario)}
            {precioModificado && ` (base: Gs. ${gs(item.precioBase)})`}
            {' = '}
            <strong style={{ color: 'var(--color-text)' }}>Gs. {gs(subtotal)}</strong>
          </div>
        </div>

        {item.garantiaOfrecida != null && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span style={estiloBadge('var(--color-info)', 'var(--color-info-bg)')}>
              {item.garantiaOfrecida}m garantía
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

// --- Detalle de una venta (ítems), cargado a demanda al expandir --------

function DetalleVenta({
  venta,
  token,
  onPagoRegistrado
}: {
  venta: VentaDetalle
  token: string | null
  onPagoRegistrado: () => void
}): React.JSX.Element {
  // Comprobante de venta en PDF (HU-21). Deshabilitar el botón mientras se
  // arma el PDF (fetch + conversión a base64 + viaje por IPC). Desde
  // Sprint 5, punto 1, se muestra con el visor integrado de Electron
  // (ventasApi.abrirComprobante → visualizarPdf en api/client.ts) en vez
  // del lector externo del sistema; ClienteScreen.tsx/descargarComprobante
  // (saldo de cliente) todavía usa el mecanismo viejo.
  const [generandoComprobante, setGenerandoComprobante] = useState(false)
  const [errorComprobante, setErrorComprobante] = useState<string | null>(null)

  const abrirComprobante = async (): Promise<void> => {
    setGenerandoComprobante(true)
    setErrorComprobante(null)
    const r = await ventasApi.abrirComprobante(token, venta.id)
    setGenerandoComprobante(false)
    if (!r.ok) setErrorComprobante(r.mensaje)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 'var(--space-2)'
        }}
      >
        <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
          Registrada por{' '}
          <span style={{ color: 'var(--color-text)', fontWeight: 500 }}>{venta.usuarioNombre}</span>
          {venta.tipoComprobante && ` · ${venta.tipoComprobante}`}
        </div>
        <button
          type="button"
          onClick={abrirComprobante}
          disabled={generandoComprobante}
          style={{
            ...estiloBotonSecundario,
            fontSize: 13,
            fontWeight: 600,
            opacity: generandoComprobante ? 0.6 : 1
          }}
        >
          {generandoComprobante ? 'Generando…' : 'Comprobante (PDF)'}
        </button>
      </div>

      {errorComprobante && (
        <div style={{ fontSize: 13, color: 'var(--color-alert)' }}>{errorComprobante}</div>
      )}

      {venta.items.map((item) => (
        <ItemDetalle key={item.id} item={item} />
      ))}

      {/* Condición de pago de TODA la venta (antes era por ítem). */}
      <div
        style={{
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius)',
          padding: 'var(--space-3)',
          background: 'var(--color-surface)'
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 'var(--space-2)',
            flexWrap: 'wrap'
          }}
        >
          <span
            style={estiloBadge(
              venta.tipoPago === 'Crédito' ? 'var(--color-alert)' : 'var(--color-ok)',
              venta.tipoPago === 'Crédito' ? 'var(--color-alert-bg)' : 'var(--color-ok-bg)'
            )}
          >
            {venta.tipoPago}
          </span>
          <span className="font-data" style={{ fontWeight: 600 }}>
            Total: Gs. {gs(venta.montoTotal)}
          </span>
        </div>

        {venta.tipoPago === 'Crédito' && (
          <>
            <div
              style={{
                marginTop: 'var(--space-2)',
                fontSize: 13,
                display: 'flex',
                gap: 'var(--space-3)',
                flexWrap: 'wrap'
              }}
            >
              {venta.fechaPagoPrevista && (
                <span style={{ color: 'var(--color-text)' }}>
                  Pago previsto:{' '}
                  <span className="font-data" style={{ fontWeight: 600 }}>
                    {venta.fechaPagoPrevista}
                  </span>
                </span>
              )}
              <span
                className="font-data"
                style={{
                  fontWeight: 600,
                  color: venta.saldoPendiente > 0 ? 'var(--color-alert)' : 'var(--color-ok)'
                }}
              >
                {venta.saldoPendiente > 0
                  ? `Saldo pendiente: Gs. ${gs(venta.saldoPendiente)}`
                  : 'Pagado'}
              </span>
            </div>

            <CobroCredito
              credito={{
                origen: 'venta',
                ventaId: venta.id,
                montoOriginal: Number(venta.montoTotal),
                saldoPendiente: venta.saldoPendiente,
                fechaPagoPrevista: venta.fechaPagoPrevista
              }}
              token={token}
              onPagoRegistrado={() => onPagoRegistrado()}
            />
          </>
        )}
      </div>
    </div>
  )
}

// --- Pantalla principal ---------------------------------------------------

const DIAS_POR_PAGINA = 7

export function VentasScreen({
  ventaIdInicial,
  onSeguir
}: {
  ventaIdInicial?: number // viene del seguimiento: muestra solo esa venta
  onSeguir?: (productoId: number) => void
}): React.JSX.Element {
  const { token } = useAuth()

  // --- Filtros: se mandan al servidor (ver nota al principio del archivo).
  // El texto de cliente se debounce (400ms) para no disparar un pedido por
  // cada tecla; los demás filtros son controles discretos (select,
  // checkbox, date picker) y disparan al cambiar, sin debounce.
  // Selectores: '' = sin filtro; -1 = "Cliente casual"
  const [clienteId, setClienteId] = useState<number | ''>('')
  const [productoId, setProductoId] = useState<number | ''>('')
  const [ventaId, setVentaId] = useState<number | ''>(ventaIdInicial ?? '')

  const clientes = useClientes(token)
  const opcionesCliente = [
    { id: -1, nombre: 'Cliente casual' },
    ...clientes.datos.map((c) => ({ id: c.id, nombre: c.nombre }))
  ]
  const [opcionesProducto, setOpcionesProducto] = useState<{ id: number; nombre: string }[]>([])
  useEffect(() => {
    ventasApi.opcionesProducto(token).then((r) => {
      if (r.ok) setOpcionesProducto(r.data)
    })
  }, [token])

  // Lo que se le manda al servidor según lo elegido
  const filtroSeleccion = useMemo(
    () => ({
      clienteId: clienteId !== '' && clienteId > 0 ? clienteId : undefined,
      soloCasual: clienteId === -1 || undefined,
      productoId: productoId || undefined,
      ventaId: ventaId || undefined
    }),
    [clienteId, productoId, ventaId]
  )

  const [metodoPago, setMetodoPago] = useState<(typeof METODOS_PAGO_FILTRO)[number]>('Todos')
  const [fechaDesde, setFechaDesde] = useState('')
  const [fechaHasta, setFechaHasta] = useState('')
  const [soloConSaldoPendiente, setSoloConSaldoPendiente] = useState(false)

  const hayFiltrosActivos =
    clienteId !== '' ||
    productoId !== '' ||
    ventaId !== '' ||
    metodoPago !== 'Todos' ||
    fechaDesde !== '' ||
    fechaHasta !== '' ||
    soloConSaldoPendiente

  const limpiarFiltros = (): void => {
    setClienteId('')
    setProductoId('')
    setVentaId('')
    setMetodoPago('Todos')
    setFechaDesde('')
    setFechaHasta('')
    setSoloConSaldoPendiente(false)
  }

  // --- Datos: `ventas` son los bloques de 7 días ya cargados, acumulados.
  const [ventas, setVentas] = useState<VentaListado[]>([])
  const [cargando, setCargando] = useState(true)
  const [cargandoMas, setCargandoMas] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hayMas, setHayMas] = useState(false)
  const [cursor, setCursor] = useState<string | null>(null)
  // Dispara una recarga del primer bloque sin tocar `cargando` desde afuera
  // (mismo criterio que useRecursoAsync en api/hooks.ts).
  const [tick, setTick] = useState(0)
  // Si el modal "Ventas por período" está abierto
  const [verDashboard, setVerDashboard] = useState(false)

  // --- Día expandido (nivel superior: qué día se ve abierto) ---
  const [diaAbierto, setDiaAbierto] = useState<string | null>(null)
  const alternarDia = (clave: string): void =>
    setDiaAbierto((actual) => (actual === clave ? null : clave))

  // --- Detalle expandido, cargado y cacheado a demanda ---
  const [expandida, setExpandida] = useState<number | null>(null)
  const [detallePorVenta, setDetallePorVenta] = useState<Record<number, VentaDetalle>>({})
  const [cargandoDetalle, setCargandoDetalle] = useState<number | null>(null)
  const [errorDetalle, setErrorDetalle] = useState<string | null>(null)

  // Se incrementa cada vez que cambia algún filtro (o "↻ Actualizar"), para
  // que cargarSemanaAnterior pueda darse cuenta si eso pasó mientras su
  // pedido estaba en vuelo y descartar la respuesta en vez de sumarla a una
  // lista que ya fue reemplazada por otra cosa.
  const generacion = useRef(0)

  // Primer bloque: se vuelve a pedir desde cero cada vez que cambia algún
  // filtro (o se pide "↻ Actualizar"), reemplazando lo que hubiera.
  // `cargando` solo es true en la carga inicial (no se resetea acá dentro
  // del efecto) — mismo criterio que useRecursoAsync en api/hooks.ts, tanto
  // para no violar react-hooks/set-state-in-effect como para no hacer
  // parpadear la lista con un estado de carga cada vez que se toca un
  // filtro: se sigue viendo lo anterior hasta que llega lo nuevo.
  useEffect(() => {
    generacion.current++
    let cancelado = false
    ventasApi
      .listar(token, {
        ...filtroSeleccion,
        metodoPago: metodoPago !== 'Todos' ? metodoPago : undefined,
        fechaDesde: fechaDesde || undefined,
        fechaHasta: fechaHasta || undefined,
        soloConSaldoPendiente: soloConSaldoPendiente || undefined,
        dias: DIAS_POR_PAGINA
      })
      .then((r) => {
        if (cancelado) return
        setCargando(false)
        if (!r.ok) {
          setError(r.error.message)
          return
        }
        setError(null)
        setVentas(r.data.items)
        // Si se llegó desde el seguimiento (una sola venta): se deja abierta
        if (ventaId !== '' && r.data.items.length === 1) {
          const v = r.data.items[0]
          setDiaAbierto(claveFechaLocal(new Date(v.fecha)))
          setExpandida(v.id)
          ventasApi.obtener(token, v.id).then((d) => {
            if (d.ok) setDetallePorVenta((prev) => ({ ...prev, [v.id]: d.data }))
          })
        }
        setHayMas(r.data.hayMas)
        setCursor(r.data.antesDe)
      })
    return () => {
      cancelado = true
    }
  }, [
    token,
    clienteId,
    productoId,
    ventaId,
    filtroSeleccion,
    metodoPago,
    fechaDesde,
    fechaHasta,
    soloConSaldoPendiente,
    tick
  ])

  const cargar = (): void => setTick((t) => t + 1)

  // Bloques siguientes: se suman a lo ya cargado, con el cursor que devolvió
  // el bloque anterior — nunca reemplazan ni vuelven a pedir lo ya visto.
  const cargarSemanaAnterior = (): void => {
    if (!cursor) return
    const generacionAlPedir = generacion.current
    setCargandoMas(true)
    ventasApi
      .listar(token, {
        ...filtroSeleccion,
        metodoPago: metodoPago !== 'Todos' ? metodoPago : undefined,
        fechaDesde: fechaDesde || undefined,
        fechaHasta: fechaHasta || undefined,
        soloConSaldoPendiente: soloConSaldoPendiente || undefined,
        dias: DIAS_POR_PAGINA,
        antesDe: cursor
      })
      .then((r) => {
        setCargandoMas(false)
        if (generacionAlPedir !== generacion.current) return // los filtros cambiaron mientras esperaba
        if (!r.ok) {
          setError(r.error.message)
          return
        }
        setVentas((prev) => [...prev, ...r.data.items])
        setHayMas(r.data.hayMas)
        setCursor(r.data.antesDe)
      })
  }

  // Ventas ya cargadas, agrupadas por día calendario local. `ventas` viene
  // ordenada de más reciente a más antigua (el servidor ordena por fecha
  // desc, y cada bloque nuevo se agrega al final), así que alcanza con abrir
  // un grupo nuevo cada vez que cambia la clave.
  interface GrupoDia {
    clave: string
    ventas: VentaListado[]
    total: number
  }
  const gruposPorDia = useMemo(() => {
    const grupos: GrupoDia[] = []
    for (const v of ventas) {
      const clave = claveFechaLocal(new Date(v.fecha))
      const ultimo = grupos[grupos.length - 1]
      if (ultimo && ultimo.clave === clave) {
        ultimo.ventas.push(v)
        ultimo.total += Number(v.montoTotal)
      } else {
        grupos.push({ clave, ventas: [v], total: Number(v.montoTotal) })
      }
    }
    return grupos
  }, [ventas])

  const alternarExpandida = (id: number): void => {
    if (expandida === id) {
      setExpandida(null)
      return
    }
    setExpandida(id)
    setErrorDetalle(null)
    if (id in detallePorVenta) return
    setCargandoDetalle(id)
    ventasApi.obtener(token, id).then((r) => {
      setCargandoDetalle(null)
      if (!r.ok) {
        setErrorDetalle(r.error.message)
        return
      }
      setDetallePorVenta((prev) => ({ ...prev, [id]: r.data }))
    })
  }

  // Tras registrar un pago (CobroCredito), se vuelve a pedir el detalle de esa
  // venta para que el saldo pendiente/fecha prevista de la venta se actualicen
  // con el valor que calculó el servidor (fuente de verdad), en vez de
  // estimarlo en el cliente. No toca `ventas` (la fila del listado, con
  // `tieneSaldoPendiente`) — para eso todavía hace falta "↻ Actualizar".
  const refrescarDetalleVenta = (id: number): void => {
    ventasApi.obtener(token, id).then((r) => {
      if (r.ok) setDetallePorVenta((prev) => ({ ...prev, [id]: r.data }))
    })
  }

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Historial de ventas</h2>

      {/* Se monta solo al abrirlo, así cada apertura pide datos frescos */}
      {verDashboard && (
        <ModalDashboardVentas token={token} onCerrar={() => setVerDashboard(false)} />
      )}

      <Panel title="Filtros">
        {ventaId !== '' && (
          <p style={{ margin: '0 0 var(--space-3) 0' }}>
            Mostrando solo la venta #{ventaId}{' '}
            <button type="button" onClick={() => setVentaId('')} style={estiloBotonSecundario}>
              Ver todas las ventas
            </button>
          </p>
        )}
        {productoId !== '' && onSeguir && (
          <p style={{ margin: '0 0 var(--space-3) 0' }}>
            <button
              type="button"
              onClick={() => onSeguir(productoId)}
              style={estiloBotonSecundario}
            >
              Ver seguimiento de {opcionesProducto.find((o) => o.id === productoId)?.nombre}
            </button>
          </p>
        )}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 'var(--space-4)',
            alignItems: 'flex-end'
          }}
        >
          <div style={{ flex: '1 1 220px' }}>
            <SelectorBuscable
              items={opcionesCliente}
              valor={clienteId}
              onCambiar={setClienteId}
              etiquetaCampo="Cliente"
              placeholderBuscar="Todos los clientes"
              estiloEtiquetaCampo={estiloLabel}
            />
          </div>

          <div style={{ flex: '1 1 220px' }}>
            <SelectorBuscable
              items={opcionesProducto}
              valor={productoId}
              onCambiar={setProductoId}
              etiquetaCampo="Producto"
              placeholderBuscar="Todos los productos"
              estiloEtiquetaCampo={estiloLabel}
            />
          </div>

          <div>
            <label style={estiloLabel}>Método de pago</label>
            <select
              value={metodoPago}
              onChange={(e) =>
                setMetodoPago(e.target.value as (typeof METODOS_PAGO_FILTRO)[number])
              }
              style={estiloInput}
            >
              {METODOS_PAGO_FILTRO.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={estiloLabel}>Desde</label>
            <input
              type="date"
              value={fechaDesde}
              onChange={(e) => setFechaDesde(e.target.value)}
              className="font-data"
              style={estiloInput}
            />
          </div>

          <div>
            <label style={estiloLabel}>Hasta</label>
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
              className="font-data"
              style={estiloInput}
            />
          </div>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              paddingBottom: 8,
              cursor: 'pointer'
            }}
          >
            <input
              type="checkbox"
              checked={soloConSaldoPendiente}
              onChange={(e) => setSoloConSaldoPendiente(e.target.checked)}
            />
            Solo con saldo pendiente
          </label>

          {hayFiltrosActivos && (
            <button type="button" onClick={limpiarFiltros} style={estiloBotonSecundario}>
              Limpiar filtros
            </button>
          )}

          <div style={{ marginLeft: 'auto', display: 'flex', gap: 'var(--space-3)' }}>
            <button
              type="button"
              onClick={() => setVerDashboard(true)}
              style={estiloBotonSecundario}
            >
              Ventas por período
            </button>
            <button type="button" onClick={cargar} style={estiloBotonSecundario}>
              ↻ Actualizar
            </button>
          </div>
        </div>
      </Panel>

      <Panel>
        {cargando ? (
          <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>Cargando…</p>
        ) : error ? (
          <p style={{ margin: 0, color: 'var(--color-alert)' }}>{error}</p>
        ) : ventas.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>
            {hayFiltrosActivos
              ? 'Ninguna venta coincide con los filtros.'
              : 'Todavía no se registró ninguna venta.'}
          </p>
        ) : (
          <>
            <div
              style={{
                fontSize: 13,
                color: 'var(--color-text-muted)',
                marginBottom: 'var(--space-3)'
              }}
            >
              {ventas.length} venta{ventas.length === 1 ? '' : 's'} cargada
              {ventas.length === 1 ? '' : 's'} en {gruposPorDia.length} día
              {gruposPorDia.length === 1 ? '' : 's'}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {gruposPorDia.map((grupo) => {
                const diaExpandido = diaAbierto === grupo.clave
                return (
                  <div
                    key={grupo.clave}
                    className={`contorno-resaltable${diaExpandido ? ' contorno-abierto' : ''}`}
                    style={{
                      borderRadius: 'var(--radius)',
                      overflow: 'hidden'
                    }}
                  >
                    <button
                      type="button"
                      className={`tarjeta-clickeable${diaExpandido ? ' tarjeta-abierta' : ''}`}
                      onClick={() => alternarDia(grupo.clave)}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 'var(--space-3)',
                        padding: 'var(--space-3)',
                        border: 'none',
                        // Fondo blanco en los dos estados (antes se ponía del
                        // mismo gris que el contenido de abajo al expandir, y
                        // todo el bloque se volvía un solo gris indistinguible).
                        // El límite entre encabezado y contenido se marca con
                        // un borde, no con un cambio de color de fondo. El
                        // blanco en reposo ahora lo pone `.tarjeta-clickeable`
                        // (antes inline acá), para poder oscurecerlo solo en
                        // hover sin tocar este criterio (Sprint 5, punto 3).
                        //
                        // Ajuste 24/12/2026 (mismo criterio que
                        // HistorialServiciosScreen.tsx): día abierto ahora
                        // lleva `.tarjeta-abierta`/`.contorno-abierto` (fondo
                        // teñido de azul + borde oscurecido persistentes, no
                        // solo en hover), y este divisor usa el mismo oscuro
                        // en vez del gris plano de antes.
                        borderBottom: diaExpandido
                          ? '1px solid color-mix(in srgb, var(--color-border), black 45%)'
                          : 'none',
                        textAlign: 'left',
                        cursor: 'pointer'
                      }}
                    >
                      <span style={{ fontSize: 14, width: 14, flexShrink: 0 }}>
                        {diaExpandido ? '▾' : '▸'}
                      </span>

                      <div style={{ flex: '1 1 auto', fontWeight: 600 }}>
                        {etiquetaDia(grupo.clave)}
                      </div>

                      <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
                        {grupo.ventas.length} venta{grupo.ventas.length === 1 ? '' : 's'}
                      </div>

                      <div
                        className="font-data"
                        style={{ fontWeight: 600, fontSize: 16, whiteSpace: 'nowrap' }}
                      >
                        Gs. {gs(grupo.total)}
                      </div>
                    </button>

                    {diaExpandido && (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 'var(--space-2)',
                          padding: 'var(--space-2)',
                          borderTop: '1px solid var(--color-border)',
                          background: 'var(--color-bg)'
                        }}
                      >
                        {grupo.ventas.map((v) => {
                          const abierta = expandida === v.id
                          const detalle = detallePorVenta[v.id]
                          return (
                            <div
                              key={v.id}
                              className={`contorno-resaltable${abierta ? ' contorno-abierto' : ''}`}
                              style={{
                                borderRadius: 'var(--radius)',
                                overflow: 'hidden',
                                background: 'var(--color-surface)'
                              }}
                            >
                              <button
                                type="button"
                                className={`tarjeta-clickeable${abierta ? ' tarjeta-abierta' : ''}`}
                                onClick={() => alternarExpandida(v.id)}
                                style={{
                                  width: '100%',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 'var(--space-3)',
                                  padding: 'var(--space-3)',
                                  border: 'none',
                                  // Mismo criterio que el encabezado de día:
                                  // blanco siempre (ahora vía
                                  // `.tarjeta-clickeable`, Sprint 5 punto 3),
                                  // el límite se marca con un borde (no con
                                  // el gris de la bandeja que está detrás).
                                  // Ajuste 24/12/2026: ver comentario en el
                                  // encabezado de día, mismo criterio acá.
                                  borderBottom: abierta
                                    ? '1px solid color-mix(in srgb, var(--color-border), black 45%)'
                                    : 'none',
                                  textAlign: 'left',
                                  cursor: 'pointer'
                                }}
                              >
                                <span style={{ fontSize: 13, width: 14, flexShrink: 0 }}>
                                  {abierta ? '▾' : '▸'}
                                </span>

                                <div
                                  className="font-data"
                                  style={{
                                    flex: '0 0 72px',
                                    fontSize: 13,
                                    color: 'var(--color-text)'
                                  }}
                                >
                                  {formatearHora(v.fecha)}
                                </div>

                                <div style={{ flex: '2 1 160px', minWidth: 0, fontWeight: 600 }}>
                                  {v.clienteNombre ?? 'Cliente casual'}
                                </div>

                                <div
                                  style={{
                                    flex: '1 1 100px',
                                    fontSize: 13,
                                    color: 'var(--color-text-muted)'
                                  }}
                                >
                                  {v.cantidadItems} ítem{v.cantidadItems === 1 ? '' : 's'}
                                </div>

                                <span
                                  style={estiloBadge('var(--color-info)', 'var(--color-info-bg)')}
                                >
                                  {v.metodoPago}
                                </span>

                                {v.tipoPago === 'Crédito' && (
                                  <span
                                    style={
                                      v.tieneSaldoPendiente
                                        ? estiloBadge('var(--color-alert)', 'var(--color-alert-bg)')
                                        : estiloBadge('var(--color-ok)', 'var(--color-ok-bg)')
                                    }
                                  >
                                    {v.tieneSaldoPendiente
                                      ? 'Crédito · con saldo'
                                      : 'Crédito · pagado'}
                                  </span>
                                )}

                                <div
                                  className="font-data"
                                  style={{
                                    fontWeight: 600,
                                    fontSize: 15,
                                    marginLeft: 'auto',
                                    whiteSpace: 'nowrap'
                                  }}
                                >
                                  Gs. {gs(v.montoTotal)}
                                </div>
                              </button>

                              {abierta && (
                                <div
                                  style={{
                                    padding: 'var(--space-3)',
                                    borderTop: '1px solid var(--color-border)',
                                    background: 'var(--color-bg)'
                                  }}
                                >
                                  {cargandoDetalle === v.id ? (
                                    <p
                                      style={{
                                        margin: 0,
                                        fontSize: 13,
                                        color: 'var(--color-text-muted)'
                                      }}
                                    >
                                      Cargando detalle…
                                    </p>
                                  ) : errorDetalle && !detalle ? (
                                    <p
                                      style={{
                                        margin: 0,
                                        fontSize: 13,
                                        color: 'var(--color-alert)'
                                      }}
                                    >
                                      {errorDetalle}
                                    </p>
                                  ) : detalle ? (
                                    <DetalleVenta
                                      venta={detalle}
                                      token={token}
                                      onPagoRegistrado={() => refrescarDetalleVenta(v.id)}
                                    />
                                  ) : null}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {hayMas && (
              <div style={{ textAlign: 'center', marginTop: 'var(--space-3)' }}>
                <button
                  type="button"
                  onClick={cargarSemanaAnterior}
                  disabled={cargandoMas}
                  style={estiloBotonSecundario}
                >
                  {cargandoMas ? 'Cargando…' : `Cargar ${DIAS_POR_PAGINA} días anteriores`}
                </button>
              </div>
            )}
          </>
        )}
      </Panel>
    </div>
  )
}
