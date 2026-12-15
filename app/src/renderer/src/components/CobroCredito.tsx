// src/renderer/src/components/CobroCredito.tsx
//
// Cobro de una cuota sobre un crédito, sea una Venta o una Orden de
// Servicio (ver src/main/services/pagos.ts: registrarPagoVenta /
// registrarPagoOrden — son la misma operación con dos orígenes distintos).
//
// Cambio de alcance (22/11/2026): el crédito pasó de ser por Ítem de Venta a
// ser por Venta completa (ver entidades-dominio.md, sección 12), así que el
// origen 'item' / `itemVentaId` pasó a 'venta' / `ventaId`.
//
// Antes de este archivo existían dos componentes casi idénticos: `CobroItem`
// (vivía dentro de VentasScreen.tsx, cuando el crédito era por ítem) y `CobroOrden` (components/CobroOrden.tsx,
// agregado el 15/11/2026 para la Fase 5). Se unificaron acá porque, con
// Ficha de Cliente ahora cobrando también Ventas (además de Órdenes
// de Servicio, que ya cobraba, y del propio Historial de servicios), iban a
// terminar siendo TRES copias del mismo formulario. `CobroOrden.tsx` queda
// eliminado; donde antes importaban `CobroOrden`, ahora importan
// `CobroCredito` con `credito.origen: 'orden'`.
//
// Se usa desde:
// - VentasScreen.tsx (DetalleVenta), con origen 'venta' — reemplaza al
//   CobroItem que vivía ahí.
// - ClienteScreen.tsx, dentro de la tabla de "Saldo pendiente": origen 'venta'
//   u 'orden' según la fila.
// - HistorialServiciosScreen.tsx (DetalleOrden), origen 'orden'.
//
// Cambio Sprint 4, punto 7: el registro de cobro (el formulario en sí) se
// movió a un modal (`FormularioCobroPago.tsx` dentro de `Modal.tsx`), mismo
// criterio de simplificación visual ya aplicado a Productos/Compras (puntos
// 2 y 3). Este componente sigue siendo el punto de entrada único desde los
// 3 lugares de arriba — su firma pública (`credito`, `token`,
// `onPagoRegistrado`) no cambió, así que ninguno de los 3 llamadores
// necesitó modificarse.
//
// Cambio Sprint 5.2, punto 6.4: el historial de pagos ya registrados, que
// hasta ahora se mostraba siempre inline debajo del botón "Cobrar" (ocupando
// espacio incluso antes de que el usuario lo pidiera), se movió a su propio
// modal ("Ver pagos registrados", al lado de "Cobrar"). El `useEffect` que
// pide los pagos NO se movió: sigue acá, porque `montoSugerido` depende de
// `pagos` y tiene que estar listo antes de abrir "Cobrar", no recién cuando
// se abre "Ver pagos registrados". Los dos modales ("Ver pagos registrados"
// y "Registrar cobro") son mutuamente excluyentes: abrir uno cierra el otro
// si estuviera abierto — son dos `useState` independientes, así que sin esto
// nada impediría tenerlos montados los dos a la vez (el stacking genérico de
// Modal.tsx lo soportaría sin romperse, pero se ven mal superpuestos).

import { useEffect, useState } from 'react'
import { pagosApi } from '../api/pagos'
import type { Pago } from '../api/types'
import { useAuth } from '../data/AuthContext'
import { FormularioCobroPago } from './FormularioCobroPago'
import { Modal } from './Modal'

function gs(valor: number | string): string {
  return Number(valor).toLocaleString('es-PY')
}

function formatearFechaCorta(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('es-PY', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

const estiloBotonSecundario: React.CSSProperties = {
  padding: 'var(--space-2) var(--space-3)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-bg)'
}

// Lo mínimo que este componente necesita del crédito a cobrar, sea cual sea
// su origen. `montoOriginal` es el monto total de esa venta/orden (antes de
// cualquier pago) — se usa solo para sugerir la primera cuota (mitad del
// total), nunca se envía al servidor.
export type CreditoACobrar =
  | {
      origen: 'venta'
      ventaId: number
      montoOriginal: number
      saldoPendiente: number
      fechaPagoPrevista: string | null
    }
  | {
      origen: 'orden'
      ordenServicioId: number
      montoOriginal: number
      saldoPendiente: number
      fechaPagoPrevista: string | null
    }

export function CobroCredito({
  credito,
  token,
  onPagoRegistrado
}: {
  credito: CreditoACobrar
  token: string | null
  // Se llama con el Pago recién registrado (ya con el monto aplicado, clamp
  // del servidor incluido) para que la pantalla que llama actualice lo que
  // tenga que actualizar: el saldo total del cliente, el detalle de una
  // venta puntual, o el saldoPendiente de una fila del historial.
  onPagoRegistrado: (pago: Pago) => void
}): React.JSX.Element {
  // Corrección de seguridad (ver desiciones-alcance.md, sección 7.14): cobrar
  // una cuota es "modificar datos" en el sentido de HU-36, así que queda
  // reservado a Administrador — mismo criterio ya aplicado en
  // routes/pagos.ts (backend) y en ClienteScreen.tsx (Nuevo/Editar cliente).
  // Se centraliza acá, en vez de en los 3 llamadores (ClienteScreen.tsx,
  // VentasScreen.tsx, HistorialServiciosScreen.tsx), porque los tres montan
  // este mismo componente para cobrar. En VentasScreen.tsx el menú ya lo
  // oculta para Empleado (soloAdmin: true en Sidebar.tsx), así que ahí este
  // chequeo es defensa adicional, no corrige un agujero nuevo.
  const { usuario } = useAuth()
  const esAdmin = usuario?.rol === 'Administrador'

  const id = credito.origen === 'venta' ? credito.ventaId : credito.ordenServicioId

  // Historial de pagos ya registrados: se pide siempre (acá solo se llega
  // para créditos — ver cada pantalla que llama), para poder mostrarlo solo
  // si ya tiene pagos y para sugerir el monto de la próxima cuota.
  const [pagos, setPagos] = useState<Pago[] | null>(null)

  useEffect(() => {
    let cancelado = false
    const listar = credito.origen === 'venta' ? pagosApi.listarPorVenta : pagosApi.listarPorOrden
    listar(token, id).then((r) => {
      if (cancelado || !r.ok) return
      setPagos(r.data)
    })
    return () => {
      cancelado = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, credito.origen, id])

  const [modalAbierto, setModalAbierto] = useState(false)
  // Modal de "Ver pagos registrados" (Sprint 5.2, punto 6.4). Mutuamente
  // excluyente con `modalAbierto` (Cobrar) — ver abajo, en los `onClick`.
  const [modalPagosAbierto, setModalPagosAbierto] = useState(false)

  // Monto sugerido (acordado con el dueño): los créditos se pagan
  // mensualmente, como máximo en 2 cuotas, y cada cobro debería ser el
  // total que corresponde a esa cuota — no hay una entidad "Cuota" en el
  // modelo (ver entidades-dominio.md, 12.1), así que esto es una
  // SUGERENCIA editable, no un monto fijo: primera cuota = mitad del
  // total; de la segunda en adelante, se sugiere el saldo restante
  // completo (lo habitual es que sea la última).
  // Se redondea: en guaraníes no hay decimales y FormularioCobroPago/
  // InputMonto solo manejan enteros.
  const montoSugerido =
    !pagos || pagos.length === 0
      ? Math.round(Math.min(credito.montoOriginal / 2, credito.saldoPendiente))
      : Math.round(credito.saldoPendiente)

  const manejarConfirmar = (pago: Pago): void => {
    setModalAbierto(false)
    setPagos((prev) => [pago, ...(prev ?? [])])
    onPagoRegistrado(pago)
  }

  return (
    <div style={{ marginTop: 'var(--space-2)' }}>
      <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
        {pagos && pagos.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setModalPagosAbierto(true)
              setModalAbierto(false) // mutuamente excluyente con "Cobrar" (ver comentario arriba)
            }}
            style={{ ...estiloBotonSecundario, fontSize: 13 }}
          >
            Ver pagos
          </button>
        )}

        {esAdmin && credito.saldoPendiente > 0 && (
          <button
            type="button"
            onClick={() => {
              setModalAbierto(true)
              setModalPagosAbierto(false) // mutuamente excluyente con "Ver pagos registrados"
            }}
            style={{ ...estiloBotonSecundario, fontSize: 13, fontWeight: 600 }}
          >
            Cobrar
          </button>
        )}
      </div>

      {/* Historial de pagos ya registrados (Sprint 5.2, punto 6.4: antes se
          mostraba siempre inline, debajo de este mismo lugar). Mismo JSX
          interno que antes, solo que ahora adentro de un Modal en vez de un
          <div> directo. */}
      {pagos && pagos.length > 0 && modalPagosAbierto && (
        <Modal titulo="Pagos registrados" ancho={420} onCerrar={() => setModalPagosAbierto(false)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
            {pagos.map((p) => (
              // Un solo bloque de texto, no un flex row de 3 ítems (Sprint 4,
              // punto 7, corrección post-modal): en la columna "Cobro" de
              // ClienteScreen.tsx, angosta, un flex row sin wrap hacía que
              // "Gs. {monto}" se partiera entre "Gs." y el número al no entrar
              // en el ancho disponible. Como texto normal, con un espacio
              // irrompible entre "Gs." y el monto, el navegador puede wrapear
              // la línea donde haga falta sin partir nunca el monto en dos.
              // Ya no depende de este motivo acá (el modal tiene su propio
              // ancho fijo, 420), pero se mantiene por si el modal se angosta
              // en pantallas chicas (ver maxWidth de Modal.tsx).
              <div key={p.id} className="font-data" style={{ color: 'var(--color-text)' }}>
                {formatearFechaCorta(p.fecha)}{' '}
                <strong style={{ fontWeight: 600 }}>Gs.&nbsp;{gs(p.monto)}</strong>{' '}
                <span style={{ color: 'var(--color-text-muted)' }}>({p.metodoPago})</span>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {/* Se monta solo al abrir, así FormularioCobroPago toma el foco
          inicial y arranca siempre con los valores sugeridos del momento
          (sin necesitar un useEffect de reseteo — ver Modal.tsx). esAdmin
          es una segunda barrera: sin el botón de arriba no debería poder
          llegar a abrirse, pero si modalAbierto quedara en true por algún
          otro camino, el backend (routes/pagos.ts) igual rechazaría el
          registro del cobro — mismo criterio que en ClienteScreen.tsx. */}
      {esAdmin && modalAbierto && (
        <Modal titulo="Registrar cobro" ancho={420} onCerrar={() => setModalAbierto(false)}>
          <FormularioCobroPago
            credito={credito}
            montoSugerido={montoSugerido}
            token={token}
            onConfirmar={manejarConfirmar}
            onCancelar={() => setModalAbierto(false)}
          />
        </Modal>
      )}
    </div>
  )
}
