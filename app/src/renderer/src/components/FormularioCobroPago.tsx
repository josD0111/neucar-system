// src/renderer/src/components/FormularioCobroPago.tsx
//
// Formulario de cobro de una cuota sobre un crédito (Venta u Orden de
// Servicio). Extraído de CobroCredito.tsx (Sprint 4, punto 7) para que ese
// componente pueda montarlo dentro de un <Modal> en vez de desplegarlo
// inline debajo del botón "Cobrar" — mismo criterio de simplificación visual
// ya aplicado a Productos/Compras (puntos 2 y 3 de este sprint).
//
// CobroCredito.tsx sigue siendo el dueño de la lógica de "cuándo mostrar
// esto" (el botón, el modal, el historial de pagos ya registrados) y del
// cálculo del monto sugerido (necesita `pagos`, que vive allá). Este
// componente es solo el formulario en sí: recibe el monto sugerido ya
// calculado, hace la llamada a la API al confirmar, y avisa al padre con el
// Pago resultante o con la cancelación.
//
// Al vivir dentro de un <Modal> (que el padre monta solo mientras está
// abierto — ver Modal.tsx), este componente se monta de cero cada vez que
// se abre, así que no necesita un useEffect para resetear sus campos al
// reabrir (mismo patrón que ModalConfirmarCredito.tsx desde que se migró a
// <Modal> en Sprint 6 — antes de eso reutilizaba un mismo formulario que
// nunca se desmontaba y necesitaba un reseteo manual).
//
// Navegación con Enter (ajuste 05/12/2026): en la primera versión de este
// archivo se reimplementó a mano el mismo patrón "Enter avanza al siguiente
// campo" que ya existe como hook compartido (`useNavegacionConEnter`,
// screens/useNavegacionConEnter.ts) — el mismo que usan todos los demás
// formularios que viven dentro de un Modal (FormularioEdicionLote,
// FormularioEdicionProducto, FormularioProductoNuevo, FormularioCompra).
// Esa reimplementación tenía un bug (Enter en el último campo no hacía
// nada, reportado por el dueño) que el hook compartido ya resolvía de
// origen. Se reemplaza acá por el hook, en vez de mantener una tercera
// copia del mismo patrón en el proyecto.

import { useState } from 'react'
import { pagosApi } from '../api/pagos'
import type { Pago } from '../api/types'
import type { CreditoACobrar } from './CobroCredito'
import { InputMonto } from './InputMonto'
import { useNavegacionConEnter } from '../screens/useNavegacionConEnter'

const METODOS_PAGO_COBRO = ['Efectivo', 'Tarjeta', 'Transferencia', 'QR'] as const

function gs(valor: number | string): string {
  return Number(valor).toLocaleString('es-PY')
}

const estiloInput: React.CSSProperties = {
  padding: 'var(--space-2)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)'
}

const estiloLabel: React.CSSProperties = {
  display: 'block',
  fontSize: 12,
  fontWeight: 500,
  color: 'var(--color-text-muted)',
  marginBottom: 4
}

const estiloBotonSecundario: React.CSSProperties = {
  padding: 'var(--space-2) var(--space-3)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-bg)'
}

export function FormularioCobroPago({
  credito,
  montoSugerido,
  token,
  onConfirmar,
  onCancelar
}: {
  credito: CreditoACobrar
  // Ya calculado por CobroCredito (depende de `pagos`, que vive allá):
  // mitad del total si es la primera cuota, saldo restante completo si no
  // — clamp al saldo pendiente ya aplicado. Editable igual que antes.
  montoSugerido: number
  token: string | null
  onConfirmar: (pago: Pago) => void
  onCancelar: () => void
}): React.JSX.Element {
  const id = credito.origen === 'venta' ? credito.ventaId : credito.ordenServicioId

  const [monto, setMonto] = useState<number | ''>(montoSugerido)
  const [metodoPago, setMetodoPago] = useState<(typeof METODOS_PAGO_COBRO)[number]>('Efectivo')
  const [fechaPagoPrevista, setFechaPagoPrevista] = useState(credito.fechaPagoPrevista ?? '')
  const [enviando, setEnviando] = useState(false)
  const [errorForm, setErrorForm] = useState<string | null>(null)

  const montoNumero = monto === '' ? 0 : monto
  const montoValido = montoNumero > 0
  // Mismo cálculo que hace el servidor (clamp al saldo — ver
  // services/pagos.ts, registrarPagoVenta/registrarPagoOrden).
  const saldoLuegoDelPago = montoValido
    ? Math.max(credito.saldoPendiente - montoNumero, 0)
    : credito.saldoPendiente
  const vuelto = montoValido ? Math.max(montoNumero - credito.saldoPendiente, 0) : 0

  const confirmar = (): void => {
    if (!montoValido) {
      setErrorForm('Ingresá un monto mayor a 0.')
      return
    }
    setEnviando(true)
    setErrorForm(null)
    const registrar =
      credito.origen === 'venta' ? pagosApi.registrarPorVenta : pagosApi.registrarPorOrden
    registrar(token, id, {
      monto: montoNumero,
      metodoPago,
      // Si con este pago queda saldado, no tiene sentido pedir una fecha
      // para una cuota que ya no va a existir.
      fechaPagoPrevista: saldoLuegoDelPago > 0 ? fechaPagoPrevista || null : undefined
    }).then((r) => {
      setEnviando(false)
      if (!r.ok) {
        setErrorForm(r.error.message)
        return
      }
      onConfirmar(r.data)
    })
  }

  // Foco inicial en "Monto recibido" y Enter para avanzar al siguiente
  // campo; en el último campo visible (Próxima cuota, o Método si no
  // corresponde pedir fecha), Enter confirma el cobro — mismo hook que usan
  // los demás formularios de modal (ver useNavegacionConEnter.ts).
  const nav = useNavegacionConEnter(() => {
    if (!enviando) confirmar()
  })

  return (
    <div
      {...nav}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 'var(--space-2)',
        alignItems: 'flex-end'
      }}
    >
      <div>
        <label style={estiloLabel}>Monto recibido</label>
        <InputMonto
          valor={monto}
          onCambiar={setMonto}
          placeholder="0"
          className="font-data"
          style={{ ...estiloInput, width: 130 }}
        />
      </div>

      <div>
        <label style={estiloLabel}>Método</label>
        <select
          value={metodoPago}
          onChange={(e) => setMetodoPago(e.target.value as (typeof METODOS_PAGO_COBRO)[number])}
          style={estiloInput}
        >
          {METODOS_PAGO_COBRO.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      {saldoLuegoDelPago > 0 && (
        <div>
          <label style={estiloLabel}>Próxima cuota</label>
          <input
            type="date"
            value={fechaPagoPrevista}
            onChange={(e) => setFechaPagoPrevista(e.target.value)}
            className="font-data"
            style={estiloInput}
          />
        </div>
      )}

      <div
        className="font-data"
        style={{ fontSize: 13, color: 'var(--color-text)', paddingBottom: 6, width: '100%' }}
      >
        {vuelto > 0 ? (
          <span>
            Se aplican Gs. {gs(credito.saldoPendiente)} al saldo.
            <br />
            <strong style={{ color: 'var(--color-ok)' }}>Vuelto: Gs. {gs(vuelto)}</strong>
          </span>
        ) : (
          saldoLuegoDelPago > 0 && <span>Queda Gs. {gs(saldoLuegoDelPago)} pendiente.</span>
        )}
      </div>

      {errorForm && (
        <div style={{ width: '100%', fontSize: 13, color: 'var(--color-alert)' }}>{errorForm}</div>
      )}

      <div style={{ display: 'flex', gap: 6, width: '100%', justifyContent: 'flex-end' }}>
        <button
          type="button"
          onClick={onCancelar}
          disabled={enviando}
          style={{ ...estiloBotonSecundario, fontSize: 13 }}
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={confirmar}
          disabled={enviando}
          style={{
            ...estiloBotonSecundario,
            fontSize: 13,
            fontWeight: 600,
            background: 'var(--color-ok)',
            color: 'var(--color-on-accent)',
            borderColor: 'var(--color-ok)'
          }}
        >
          {enviando ? 'Guardando…' : 'Confirmar'}
        </button>
      </div>
    </div>
  )
}
