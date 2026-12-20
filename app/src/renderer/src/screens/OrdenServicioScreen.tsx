// src/renderer/src/screens/OrdenServicioScreen.tsx
//
// Registro de órdenes de servicio (HU-22 a HU-27, sin HU-25), conectado a la
// API real (/api/ordenes-servicio y /api/vehiculos).
//
// Una orden es la VISITA: se elige el cliente (si corresponde), se elige o se da
// de alta su vehículo, se cargan una o más tareas con su precio y se elige
// contado o crédito. El monto total lo calcula el servidor; el que se ve acá
// es solo una cotización informativa (HU-24) que no se guarda.
//
// Precio de cada tarea: el campo muestra el PRECIO BASE del tipo de servicio (por
// rueda, si el tipo pide ruedas) y se puede editar ahí (descuento). El monto de la
// línea es precio × cantidad de ruedas, y la cotización suma esos montos.
//
// Cliente y vehículo:
//   - Un cliente puede tener varios vehículos: al elegir el cliente se ofrecen los suyos.
//   - Un vehículo puede estar registrado sin dueño: si hay un cliente elegido, se puede
//     dejar asignado como su dueño (para poder hacerle servicios a crédito).
//   - Si el vehículo elegido tiene dueño, ese dueño es el cliente de la orden.
//
// Reglas que también valida el servidor (acá solo se anticipan para guiar):
//   - Una orden a crédito exige un cliente registrado (HU-27).
//   - Si el vehículo tiene dueño, la orden es de ese dueño.
//   - Sin cliente = cliente casual (solo posible al contado).
//   - Solo el Administrador puede cambiar el precio de un tipo con precio fijo.

import { useEffect, useState } from 'react'
import { useClientes, useTiposServicio, useVehiculos } from '../api/hooks'
import { ordenesServicioApi } from '../api/ordenesServicio'
import { vehiculosApi } from '../api/vehiculos'
import type { OrdenServicio, TipoPago, TipoServicio, Vehiculo } from '../api/types'
import { useAuth } from '../data/AuthContext'
import { useNavegacionConEnter } from './useNavegacionConEnter'
import { InputLimpiable } from '../components/InputLimpiable'
import { InputMonto } from '../components/InputMonto'
import { Modal } from '../components/Modal'
import { FormularioCliente } from '../components/FormularioCliente'
import { FormularioVehiculo } from '../components/FormularioVehiculo'

// Máximo de resultados que se muestran al buscar (para no llenar la pantalla).
const MAX_RESULTADOS = 6

// Máximo de ruedas por servicio (el servidor aplica el mismo límite).
const MAX_RUEDAS = 20

// Una tarea de la orden.
interface LineaServicio {
  id: number
  tipoServicioId: number | null // tipo elegido del catálogo
  cantidadRuedas: string // texto mientras se escribe; solo cuenta si el tipo requiere ruedas
  // null = se usa el precio base del tipo (o queda vacío, si no hay precio fijo); número =
  // precio editado a mano (por rueda, si el tipo pide ruedas), siempre entero (guaraní sin
  // decimales — Sprint 4, punto 8: unificado con el resto de la app, ver InputMonto). Solo el
  // Administrador puede editarlo si el tipo tiene precio fijo; si no tiene precio fijo, es libre.
  precioManual: number | null
  detalle: string
}

const lineaVacia = (id: number): LineaServicio => ({
  id,
  tipoServicioId: null,
  cantidadRuedas: '',
  precioManual: null,
  detalle: ''
})

const estiloInput = {
  padding: 'var(--space-2)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)'
}

const estiloBotonSecundario = {
  padding: 'var(--space-2) var(--space-3)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-bg)'
}

const estiloEtiqueta = {
  fontSize: 12,
  color: 'var(--color-text-muted)',
  display: 'block',
  marginBottom: 4
}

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

// --- Utilidades ---------------------------------------------------------------

// Formato de guaraníes: 150000 → "150.000".
const gs = (n: number): string => n.toLocaleString('es-PY')

// Fecha local en formato AAAA-MM-DD (como espera un <input type="date">).
function fechaLocalISO(d: Date): string {
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mes}-${dia}`
}

// Fecha sugerida para el pago de una orden a crédito: hoy + 1 mes (HU-10.2).
// Si el mes siguiente es más corto (ej. 31 de enero), cae en su último día.
function hoyMasUnMes(): string {
  const hoy = new Date()
  const ultimoDiaMesSiguiente = new Date(hoy.getFullYear(), hoy.getMonth() + 2, 0).getDate()
  const dia = Math.min(hoy.getDate(), ultimoDiaMesSiguiente)
  return fechaLocalISO(new Date(hoy.getFullYear(), hoy.getMonth() + 1, dia))
}

// "2026-12-15" → "15/12/2026" (para mostrar).
function fechaParaMostrar(iso: string): string {
  const [a, m, d] = iso.split('-')
  return `${d}/${m}/${a}`
}

// Un monto es válido si es un entero mayor a cero (el guaraní no usa decimales —
// Sprint 4, punto 8: antes este campo aceptaba hasta 2 decimales por error, ver
// InputMonto/formatoMoneda.ts, que ya se usa en el resto de la app).
function montoValido(valor: number | ''): valor is number {
  return valor !== '' && Number.isInteger(valor) && valor > 0
}

// ¿Es una cantidad de ruedas válida? (entero entre 1 y MAX_RUEDAS)
function ruedasValidas(texto: string): boolean {
  const n = Number(texto)
  return texto.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= MAX_RUEDAS
}
// El kilometraje es opcional: vacío vale; si no, entero entre 0 y 9.999.999 (el servidor valida igual).
function kmValido(texto: string): boolean {
  if (texto.trim() === '') return true
  const n = Number(texto)
  return Number.isInteger(n) && n >= 0 && n <= 9_999_999
}
// Los campos de km guardan solo dígitos y se muestran con punto de miles: "85000" → "85.000".
const soloDigitos = (texto: string): string => texto.replace(/\D/g, '')
const formatearMiles = (digitos: string): string =>
  digitos === '' ? '' : String(Number(digitos)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

// Km hasta el próximo mantenimiento (opcional): vacío vale; si no, entero ≥ 1 y que, sumado al
// km de la visita, no pase de 9.999.999. Sin el km de la visita no se puede calcular.
function intervaloValido(intervalo: string, km: string): boolean {
  if (intervalo.trim() === '') return true
  if (km.trim() === '') return false
  const n = Number(intervalo)
  return Number.isInteger(n) && n >= 1 && Number(km) + n <= 9_999_999
}
// Precio base del tipo (por rueda, si pide ruedas), o null si no tiene precio fijo.
function precioBaseDelTipo(tipo: TipoServicio | undefined): number | null {
  return tipo && tipo.montoBase !== null ? Number(tipo.montoBase) : null
}

// Precio de una tarea tal como se muestra en el campo: el editado a mano o, si no hay,
// el precio base del tipo ('' si no hay ninguno de los dos).
function precioDeLinea(l: LineaServicio, tipo: TipoServicio | undefined): number | '' {
  if (l.precioManual !== null) return l.precioManual
  const base = precioBaseDelTipo(tipo)
  return base === null ? '' : base
}

// Cantidad por la que se multiplica el precio: las ruedas si el tipo las pide, o 1.
// null si todavía falta un dato (tipo sin elegir, o ruedas sin completar).
function cantidadDeLinea(l: LineaServicio, tipo: TipoServicio | undefined): number | null {
  if (!tipo) return null
  if (!tipo.requiereRuedas) return 1
  return ruedasValidas(l.cantidadRuedas) ? Number(l.cantidadRuedas) : null
}

// Monto de la línea = precio × cantidad (ambos enteros, el guaraní no usa decimales).
// null si falta algún dato o el precio no es válido.
function montoDeLinea(l: LineaServicio, tipo: TipoServicio | undefined): number | null {
  const precio = precioDeLinea(l, tipo)
  const cantidad = cantidadDeLinea(l, tipo)
  if (!montoValido(precio) || cantidad === null) return null
  return precio * cantidad
}

// Devuelve el valor con un retraso: evita pedir datos al servidor por cada
// letra que se escribe en un buscador.
function useRetardo<T>(valor: T, ms: number): T {
  const [retardado, setRetardado] = useState(valor)
  useEffect(() => {
    const t = setTimeout(() => setRetardado(valor), ms)
    return () => clearTimeout(t)
  }, [valor, ms])
  return retardado
}

// Descripción corta de un vehículo para mostrar en listas y fichas.
function textoVehiculo(v: Vehiculo): string {
  const partes = [v.chapa ?? 'Sin chapa', v.marca, v.color].filter(Boolean)
  return partes.join(' · ')
}

// --- Formulario ---------------------------------------------------------------

// Se separa de la pantalla para que, al registrar otra orden, el formulario se
// monte de nuevo y useNavegacionConEnter vuelva a poner el cursor en el primer campo.
function FormularioOrden({
  onRegistrada
}: {
  onRegistrada: (o: OrdenServicio) => void
}): React.JSX.Element {
  const { token, usuario } = useAuth()
  const esAdmin = usuario?.rol === 'Administrador'

  // Cliente de la orden (opcional). Si se elige un vehículo con dueño, el cliente pasa a ser ese dueño.
  const [cliente, setCliente] = useState<{ id: number; nombre: string } | null>(null)
  const [busquedaCli, setBusquedaCli] = useState('')
  const [modalCliente, setModalCliente] = useState(false)
  const [avisoCliente, setAvisoCliente] = useState<string | null>(null)

  // Vehículo elegido. Uno nuevo se da de alta desde el modal y queda elegido.
  const [vehiculo, setVehiculo] = useState<Vehiculo | null>(null)
  const [modalVehiculo, setModalVehiculo] = useState(false)
  const [busquedaVeh, setBusquedaVeh] = useState('')
  const [asignando, setAsignando] = useState(false)
  const [errorDueno, setErrorDueno] = useState<string | null>(null)

  // Tareas y pago.
  const [lineas, setLineas] = useState<LineaServicio[]>([lineaVacia(1)])
  const [tipoPago, setTipoPago] = useState<TipoPago>('Contado')
  const [fechaPago, setFechaPago] = useState(hoyMasUnMes) // sugerida, editable
  const [kilometraje, setKilometraje] = useState('')
  const [intervaloKm, setIntervaloKm] = useState('') // km hasta el próximo mantenimiento (solo dígitos); lo carga el Administrador
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  // Búsquedas con retraso de 300 ms.
  const qVeh = useRetardo(busquedaVeh.trim(), 300)
  const qCli = useRetardo(busquedaCli.trim(), 300)
  const { datos: vehiculosEncontrados } = useVehiculos(token, { q: qVeh })
  const { datos: clientesEncontrados } = useClientes(token, qCli)
  // Vehículos del cliente elegido. Sin cliente no se pide nada (token null = lista vacía).
  const { datos: vehiculosDelCliente } = useVehiculos(cliente ? token : null, {
    clienteId: cliente?.id
  })

  // Catálogo de tipos de servicio (solo los activos).
  const { datos: tipos } = useTiposServicio(token)
  const tipoDe = (l: LineaServicio): TipoServicio | undefined =>
    tipos.find((t) => t.id === l.tipoServicioId)

  // --- Tareas ---
  const agregarLinea = (): void => {
    const siguiente = lineas.length ? Math.max(...lineas.map((l) => l.id)) + 1 : 1
    setLineas([...lineas, lineaVacia(siguiente)])
  }
  const actualizarLinea = (id: number, cambios: Partial<LineaServicio>): void =>
    setLineas((prev) => prev.map((l) => (l.id === id ? { ...l, ...cambios } : l)))
  const quitarLinea = (id: number): void => setLineas((prev) => prev.filter((l) => l.id !== id))

  // Al cambiar el tipo se descartan las ruedas y el precio editado de esa tarea.
  const elegirTipo = (id: number, valor: string): void =>
    actualizarLinea(id, {
      tipoServicioId: valor === '' ? null : Number(valor),
      cantidadRuedas: '',
      precioManual: null
    })

  // Cotización (HU-24): una fila por tarea con su monto ya calculado (precio × ruedas).
  // Es solo informativa.
  const filasCotizacion = lineas.flatMap((l) => {
    const tipo = tipoDe(l)
    const monto = montoDeLinea(l, tipo)
    return tipo && monto !== null ? [{ linea: l, tipo, monto }] : []
  })
  const total = filasCotizacion.reduce((suma, f) => suma + f.monto, 0)

  // --- Validaciones de pantalla (el servidor vuelve a validar todo) ---
  const faltaClienteCredito = tipoPago === 'Crédito' && cliente === null
  // El campo de próximo mantenimiento aparece solo para el Administrador y solo si alguna
  // tarea es de un tipo de mantenimiento.
  const hayMantenimiento = lineas.some((l) => tipoDe(l)?.esMantenimiento === true)
  const pideProximoKm = esAdmin && hayMantenimiento
  // Próximo mantenimiento = km de la visita + el intervalo que escribe el Administrador (HU-41).
  const proximoCalculado =
    kilometraje !== '' && intervaloKm !== '' ? Number(kilometraje) + Number(intervaloKm) : null

  // Lo que falta para poder registrar: cada condición tiene su mensaje.
  const faltantes: string[] = []
  if (vehiculo === null) faltantes.push('Elegí o registrá un vehículo.')
  if (lineas.length === 0) faltantes.push('Agregá al menos una tarea.')
  // Se revisa cada tarea por separado para decir cuál está incompleta.
  lineas.forEach((l, i) => {
    const tipo = tipoDe(l)
    if (!tipo) {
      faltantes.push(`Tarea ${i + 1}: elegí el tipo de servicio.`)
      return
    }
    if (tipo.requiereRuedas && !ruedasValidas(l.cantidadRuedas)) {
      faltantes.push(`Tarea ${i + 1} (${tipo.nombre}): cargá las ruedas (de 1 a ${MAX_RUEDAS}).`)
    }
    if (!montoValido(precioDeLinea(l, tipo))) {
      faltantes.push(`Tarea ${i + 1} (${tipo.nombre}): ingresá un precio mayor a 0.`)
    }
  })
  if (faltaClienteCredito) faltantes.push('A crédito se requiere un cliente registrado.')
  if (!kmValido(kilometraje)) {
    faltantes.push('El kilometraje debe ser un número entero de hasta 9.999.999.')
  } else if (pideProximoKm && !intervaloValido(intervaloKm, kilometraje)) {
    faltantes.push(
      kilometraje === ''
        ? 'Cargá el kilometraje para calcular el próximo mantenimiento.'
        : 'Revisá los km hasta el próximo mantenimiento (mínimo 1; la suma no puede pasar de 9.999.999).'
    )
  }
  const puedeRegistrar = faltantes.length === 0 && !guardando
  // --- Acciones: cliente y vehículo ---
  const elegirCliente = (c: { id: number; nombre: string }): void => {
    setCliente(c)
    setBusquedaCli('')
    setAvisoCliente(null)
  }

  // Quitar el cliente. Si el vehículo elegido tiene dueño, también se quita el vehículo:
  // una orden de un vehículo con dueño siempre es de ese dueño.
  const quitarCliente = (): void => {
    setCliente(null)
    setAvisoCliente(null)
    setErrorDueno(null)
    if (vehiculo !== null && vehiculo.clienteId !== null) setVehiculo(null)
  }

  const elegirVehiculo = (v: Vehiculo): void => {
    setVehiculo(v)
    setBusquedaVeh('')
    setErrorDueno(null)
    // Si el vehículo tiene dueño, ese dueño es el cliente de la orden.
    if (v.clienteId !== null) {
      const dueno = { id: v.clienteId, nombre: v.clienteNombre ?? 'Cliente registrado' }
      setAvisoCliente(
        cliente !== null && cliente.id !== dueno.id
          ? `Este vehículo es de ${dueno.nombre}: se usó como cliente de la orden en lugar de ${cliente.nombre}.`
          : null
      )
      setCliente(dueno)
    }
  }

  // Cliente recién guardado desde el modal: queda elegido para la orden.
  const clienteCreado = (c: { id: number; nombre: string }): void =>
    elegirCliente({ id: c.id, nombre: c.nombre })

  // Vehículo recién guardado desde el modal: queda elegido. Su dueño es el
  // cliente de la orden (si hay), así que el cliente no cambia; por si la
  // respuesta no trae el nombre del dueño, se completa con el del cliente.
  const vehiculoCreado = (v: Vehiculo): void => {
    setVehiculo(
      v.clienteId !== null && !v.clienteNombre && cliente
        ? { ...v, clienteNombre: cliente.nombre }
        : v
    )
    setBusquedaVeh('')
    setErrorDueno(null)
  }

  // Deja al cliente elegido como dueño del vehículo (que estaba sin dueño).
  const asignarDueno = async (): Promise<void> => {
    if (vehiculo === null || cliente === null) return
    setAsignando(true)
    setErrorDueno(null)
    const r = await vehiculosApi.asignarDueno(token, vehiculo.id, cliente.id)
    setAsignando(false)
    if (!r.ok) {
      setErrorDueno(r.error.message)
      return
    }
    setVehiculo(r.data)
  }

  const registrar = async (): Promise<void> => {
    if (!puedeRegistrar || vehiculo === null) return
    setError(null)
    setGuardando(true)

    // Se registra la orden. El vehículo ya existe (si era nuevo, se guardó desde
    // el modal). El monto de cada tarea es precio × ruedas; el total lo calcula el servidor.
    const ro = await ordenesServicioApi.registrar(token, {
      vehiculoId: vehiculo.id,
      ...(cliente ? { clienteId: cliente.id } : {}),
      tipoPago,
      kilometraje: kilometraje.trim() === '' ? null : Number(kilometraje),
      proximoMantenimientoKm: pideProximoKm ? proximoCalculado : null,
      servicios: lineas.map((l) => {
        const tipo = tipoDe(l)
        return {
          tipoServicioId: l.tipoServicioId as number, // lineasValidas garantiza que hay tipo
          cantidadRuedas: tipo?.requiereRuedas ? Number(l.cantidadRuedas) : null,
          monto: montoDeLinea(l, tipo) as number, // lineasValidas garantiza que hay monto
          detalle: l.detalle.trim() || null
        }
      })
    })
    setGuardando(false)
    if (!ro.ok) {
      setError(ro.error.message)
      return
    }
    onRegistrada(ro.data)
  }

  // Enter pasa al campo siguiente; en el último campo (la fecha de pago, si es
  // a crédito) registra la orden.
  // Desestructurado (no `nav.ref`/`nav.onKeyDown`): el acceso por punto al
  // retorno del hook, aunque sea el mismo valor en el mismo momento, hace
  // que el linter no pueda rastrearlo y lo marque como lectura de un ref
  // durante el render (react-hooks/refs) — falso positivo verificado con un
  // repro aislado; desestructurar lo resuelve sin tocar comportamiento.
  const { ref, onKeyDown } = useNavegacionConEnter(() => {
    if (puedeRegistrar) void registrar()
  })

  return (
    <div ref={ref} onKeyDown={onKeyDown}>
      <h2 style={{ marginTop: 0 }}>Nueva orden de servicio</h2>
      <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: -8 }}>
        Elegí el cliente (si corresponde) y su vehículo; cada tarea se agrega como una línea aparte.
      </p>

      {/* ---------- Cliente ---------- */}
      <Panel title="Cliente">
        {cliente ? (
          <div>
            <div
              style={{
                display: 'flex',
                gap: 'var(--space-3)',
                alignItems: 'center',
                flexWrap: 'wrap'
              }}
            >
              <span style={{ fontSize: 13 }}>
                Cliente: <strong>{cliente.nombre}</strong>
                {vehiculo !== null && vehiculo.clienteId === cliente.id && (
                  <span style={{ color: 'var(--color-text-muted)' }}> (dueño del vehículo)</span>
                )}
              </span>
              <button type="button" onClick={quitarCliente} style={estiloBotonSecundario}>
                Quitar
              </button>
            </div>
            {avisoCliente && (
              <p
                style={{
                  margin: 'var(--space-2) 0 0 0',
                  fontSize: 12,
                  color: 'var(--color-text-muted)'
                }}
              >
                {avisoCliente}
              </p>
            )}
          </div>
        ) : (
          <div>
            <p
              style={{
                margin: '0 0 var(--space-2) 0',
                fontSize: 13,
                color: 'var(--color-text-muted)'
              }}
            >
              Sin cliente = cliente casual. Para una orden a crédito hace falta un cliente
              registrado.
            </p>
            <InputLimpiable
              value={busquedaCli}
              onChange={setBusquedaCli}
              placeholder="Buscar cliente por nombre, cédula o celular"
              style={{ ...estiloInput, minWidth: 320 }}
            />
            {busquedaCli.trim() !== '' && (
              <div style={{ marginTop: 'var(--space-2)' }}>
                {clientesEncontrados.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)' }}>
                    No hay clientes que coincidan.
                  </p>
                ) : (
                  <>
                    {clientesEncontrados.slice(0, MAX_RESULTADOS).map((c) => (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => elegirCliente({ id: c.id, nombre: c.nombre })}
                        style={{
                          ...estiloBotonSecundario,
                          display: 'block',
                          width: '100%',
                          textAlign: 'left',
                          marginBottom: 4
                        }}
                      >
                        {c.nombre}
                        <span
                          className="font-data"
                          style={{ fontSize: 12, color: 'var(--color-text-muted)' }}
                        >
                          {c.cedula ? `  —  ${c.cedula}` : ''}
                        </span>
                      </button>
                    ))}
                    {clientesEncontrados.length > MAX_RESULTADOS && (
                      <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-muted)' }}>
                        Hay {clientesEncontrados.length - MAX_RESULTADOS} más: afiná la búsqueda.
                      </p>
                    )}
                  </>
                )}
              </div>
            )}
            <div style={{ marginTop: 'var(--space-3)' }}>
              {/* Solo el Administrador da de alta clientes (el servidor también lo exige). */}
              {esAdmin ? (
                <button
                  type="button"
                  onClick={() => setModalCliente(true)}
                  style={estiloBotonSecundario}
                >
                  + Cliente nuevo
                </button>
              ) : (
                <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-muted)' }}>
                  Para registrar un cliente nuevo, pedíselo al Administrador.
                </p>
              )}
              {modalCliente && (
                <Modal titulo="Cliente nuevo" ancho={460} onCerrar={() => setModalCliente(false)}>
                  <FormularioCliente
                    onCerrar={() => setModalCliente(false)}
                    onGuardado={clienteCreado}
                  />
                </Modal>
              )}
            </div>
          </div>
        )}
      </Panel>

      {/* ---------- Vehículo ---------- */}
      <Panel title="Vehículo">
        {vehiculo ? (
          <div>
            <div
              style={{
                display: 'flex',
                gap: 'var(--space-3)',
                alignItems: 'center',
                flexWrap: 'wrap'
              }}
            >
              <span className="font-data">{textoVehiculo(vehiculo)}</span>
              <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                {vehiculo.clienteNombre
                  ? `Dueño: ${vehiculo.clienteNombre}`
                  : 'Sin dueño registrado'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setVehiculo(null)
                  setErrorDueno(null)
                }}
                style={{ ...estiloBotonSecundario, marginLeft: 'auto' }}
              >
                Cambiar vehículo
              </button>
            </div>

            {/* Vehículo sin dueño: con un cliente elegido se puede dejar registrado como su dueño. */}
            {vehiculo.clienteId === null && (
              <div style={{ marginTop: 'var(--space-3)' }}>
                {cliente ? (
                  <button
                    type="button"
                    onClick={() => void asignarDueno()}
                    disabled={asignando}
                    style={{ ...estiloBotonSecundario, opacity: asignando ? 0.6 : 1 }}
                  >
                    {asignando ? 'Asignando…' : `Asignar a ${cliente.nombre} como dueño`}
                  </button>
                ) : (
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-muted)' }}>
                    Este vehículo no tiene dueño. Si elegís un cliente arriba, podés dejarlo
                    registrado como su dueño.
                  </p>
                )}
                {errorDueno && (
                  <div
                    style={{
                      color: 'var(--color-alert)',
                      fontSize: 13,
                      marginTop: 'var(--space-2)'
                    }}
                  >
                    {errorDueno}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div>
            {/* Con un cliente elegido, se ofrecen directamente sus vehículos. */}
            {cliente && (
              <div style={{ marginBottom: 'var(--space-3)' }}>
                <label style={estiloEtiqueta}>Vehículos de {cliente.nombre}</label>
                {vehiculosDelCliente.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)' }}>
                    Todavía no tiene vehículos registrados.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                    {vehiculosDelCliente.map((v) => (
                      <button
                        type="button"
                        key={v.id}
                        onClick={() => elegirVehiculo(v)}
                        className="font-data"
                        style={estiloBotonSecundario}
                      >
                        {textoVehiculo(v)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <label style={estiloEtiqueta}>
              {cliente ? 'Otro vehículo (incluye los que no tienen dueño)' : 'Buscar vehículo'}
            </label>
            <InputLimpiable
              value={busquedaVeh}
              onChange={setBusquedaVeh}
              placeholder="Buscar por chapa, marca o nombre del dueño"
              style={{ ...estiloInput, minWidth: 320 }}
            />
            {busquedaVeh.trim() !== '' && (
              <div style={{ marginTop: 'var(--space-2)' }}>
                {vehiculosEncontrados.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)' }}>
                    No hay vehículos que coincidan.
                  </p>
                ) : (
                  <>
                    {vehiculosEncontrados.slice(0, MAX_RESULTADOS).map((v) => (
                      <button
                        type="button"
                        key={v.id}
                        onClick={() => elegirVehiculo(v)}
                        style={{
                          ...estiloBotonSecundario,
                          display: 'block',
                          width: '100%',
                          textAlign: 'left',
                          marginBottom: 4
                        }}
                      >
                        <span className="font-data">{textoVehiculo(v)}</span>
                        <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                          {v.clienteNombre ? `  —  ${v.clienteNombre}` : '  —  sin dueño'}
                        </span>
                      </button>
                    ))}
                    {vehiculosEncontrados.length > MAX_RESULTADOS && (
                      <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-muted)' }}>
                        Hay {vehiculosEncontrados.length - MAX_RESULTADOS} más: afiná la búsqueda.
                      </p>
                    )}
                  </>
                )}
              </div>
            )}
            <div style={{ marginTop: 'var(--space-3)' }}>
              <button
                type="button"
                onClick={() => setModalVehiculo(true)}
                style={estiloBotonSecundario}
              >
                + Registrar vehículo nuevo{cliente ? ` (de ${cliente.nombre})` : ''}
              </button>
              {modalVehiculo && (
                <Modal titulo="Vehículo nuevo" ancho={460} onCerrar={() => setModalVehiculo(false)}>
                  <FormularioVehiculo
                    clienteId={cliente?.id ?? null}
                    clienteNombre={cliente?.nombre ?? null}
                    onCerrar={() => setModalVehiculo(false)}
                    onGuardado={vehiculoCreado}
                  />
                </Modal>
              )}
            </div>
          </div>
        )}
      </Panel>
      {/* ---------- Kilometraje (HU-41) ---------- */}
      <Panel title="Kilometraje (opcional)">
        <InputLimpiable
          value={formatearMiles(kilometraje)}
          onChange={(v) => setKilometraje(soloDigitos(v))}
          placeholder="Ej. 85.000"
          maxLength={9}
          className="font-data"
          style={{ ...estiloInput, width: 160 }}
        />
        {!kmValido(kilometraje) && (
          <p style={{ color: 'var(--color-alert)', fontSize: 12, margin: 'var(--space-2) 0 0 0' }}>
            Debe ser un número entero entre 0 y 9.999.999.
          </p>
        )}
        <p
          style={{ margin: 'var(--space-2) 0 0 0', fontSize: 12, color: 'var(--color-text-muted)' }}
        >
          Kilometraje del vehículo en esta visita.
        </p>
      </Panel>
      {/* ---------- Tareas ---------- */}
      <Panel title="Tareas realizadas">
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--color-text-muted)', fontSize: 12 }}>
              <th style={{ paddingBottom: 8 }}>Tarea</th>
              <th style={{ paddingBottom: 8 }}>Ruedas</th>
              <th style={{ paddingBottom: 8 }}>Detalle (opcional)</th>
              <th style={{ paddingBottom: 8 }}>Precio base (Gs.)</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lineas.map((l) => {
              const tipo = tipoDe(l)
              const baseTipo = precioBaseDelTipo(tipo)
              const tienePrecioFijo = baseTipo !== null
              // Si el tipo tiene precio fijo, solo el Administrador puede cambiarlo.
              const puedeEditarPrecio = !tienePrecioFijo || esAdmin
              const precio = precioDeLinea(l, tipo)
              const montoLinea = montoDeLinea(l, tipo)
              // ¿El precio editado difiere del base? (descuento o recargo)
              const editado =
                baseTipo !== null &&
                l.precioManual !== null &&
                montoValido(l.precioManual) &&
                l.precioManual !== baseTipo

              return (
                <tr
                  key={l.id}
                  style={{ borderTop: '1px solid var(--color-border)', verticalAlign: 'top' }}
                >
                  <td style={{ padding: '8px 8px 8px 0' }}>
                    <select
                      value={l.tipoServicioId ?? ''}
                      onChange={(e) => elegirTipo(l.id, e.target.value)}
                      style={{ ...estiloInput, width: 210 }}
                    >
                      <option value="">Elegir tarea…</option>
                      {tipos.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nombre}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td style={{ padding: 8 }}>
                    {tipo?.requiereRuedas ? (
                      <InputLimpiable
                        type="number"
                        min={1}
                        max={MAX_RUEDAS}
                        value={l.cantidadRuedas}
                        // El precio por rueda no depende de la cantidad: al cambiarla se conserva el editado.
                        onChange={(v) => actualizarLinea(l.id, { cantidadRuedas: v })}
                        placeholder="Cant."
                        className="font-data"
                        style={{ ...estiloInput, width: 96 }}
                      />
                    ) : (
                      <span style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>—</span>
                    )}
                  </td>
                  <td style={{ padding: 8 }}>
                    <InputLimpiable
                      value={l.detalle}
                      onChange={(v) => actualizarLinea(l.id, { detalle: v })}
                      placeholder="Ej. Tren delantero"
                      maxLength={255}
                      style={{ ...estiloInput, width: 210 }}
                    />
                  </td>
                  <td style={{ padding: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <InputMonto
                        valor={precio}
                        disabled={!puedeEditarPrecio}
                        maxLength={15}
                        // Vaciar el campo vuelve al precio base (si el tipo tiene uno fijo) o
                        // lo deja vacío (si no tiene).
                        onCambiar={(v) =>
                          actualizarLinea(l.id, { precioManual: v === '' ? null : v })
                        }
                        className="font-data"
                        style={{
                          ...estiloInput,
                          width: 120,
                          background: puedeEditarPrecio ? undefined : 'var(--color-bg)',
                          color: puedeEditarPrecio ? undefined : 'var(--color-text-muted)'
                        }}
                      />
                      {tipo?.requiereRuedas && (
                        <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                          por rueda
                        </span>
                      )}
                    </div>
                    {/* Monto de la línea: precio × ruedas */}
                    {tipo?.requiereRuedas && montoLinea !== null && (
                      <div
                        className="font-data"
                        style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2 }}
                      >
                        × {l.cantidadRuedas} = Gs. {gs(montoLinea)}
                      </div>
                    )}
                    {/* Precio editado: se muestra el base como referencia */}
                    {editado && baseTipo !== null && (
                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2 }}>
                        Precio base: Gs. {gs(baseTipo)}{' '}
                        <button
                          type="button"
                          onClick={() => actualizarLinea(l.id, { precioManual: null })}
                          style={{
                            border: 'none',
                            background: 'none',
                            padding: 0,
                            fontSize: 12,
                            color: 'var(--color-accent)',
                            textDecoration: 'underline',
                            cursor: 'pointer'
                          }}
                        >
                          Restablecer
                        </button>
                      </div>
                    )}
                  </td>
                  <td style={{ padding: 8 }}>
                    <button
                      type="button"
                      onClick={() => quitarLinea(l.id)}
                      disabled={lineas.length === 1} // la orden necesita al menos una tarea
                      aria-label="Quitar tarea"
                      style={{
                        border: 'none',
                        background: 'none',
                        color: 'var(--color-alert)',
                        opacity: lineas.length === 1 ? 0.3 : 1
                      }}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <button
          type="button"
          onClick={agregarLinea}
          style={{ ...estiloBotonSecundario, marginTop: 'var(--space-3)' }}
        >
          + Agregar otra tarea a esta visita
        </button>
      </Panel>
      {/* ---------- Próximo mantenimiento (HU-41): solo Administrador, solo con servicio de mantenimiento ---------- */}
      {pideProximoKm && (
        <Panel title="Próximo mantenimiento (opcional)">
          <label style={estiloEtiqueta}>Cada cuántos km (según este vehículo)</label>
          <InputLimpiable
            value={formatearMiles(intervaloKm)}
            onChange={(v) => setIntervaloKm(soloDigitos(v))}
            placeholder="Ej. 5.800"
            maxLength={9}
            className="font-data"
            style={{ ...estiloInput, width: 160 }}
          />
          {kilometraje === '' ? (
            <p
              style={{ margin: 'var(--space-2) 0 0 0', fontSize: 12, color: 'var(--color-alert)' }}
            >
              Anotá primero el kilometraje de la visita: el sistema le suma estos km.
            </p>
          ) : !intervaloValido(intervaloKm, kilometraje) ? (
            <p
              style={{ margin: 'var(--space-2) 0 0 0', fontSize: 12, color: 'var(--color-alert)' }}
            >
              Debe ser un entero mayor a cero, y el total no puede pasar de 9.999.999 km.
            </p>
          ) : proximoCalculado !== null ? (
            <p style={{ margin: 'var(--space-2) 0 0 0', fontSize: 13 }}>
              Próximo mantenimiento:{' '}
              <span className="font-data" style={{ fontWeight: 600 }}>
                {gs(Number(kilometraje))} + {gs(Number(intervaloKm))} = {gs(proximoCalculado)} km
              </span>
            </p>
          ) : (
            <p
              style={{
                margin: 'var(--space-2) 0 0 0',
                fontSize: 12,
                color: 'var(--color-text-muted)'
              }}
            >
              El sistema suma estos km al kilometraje de la visita (5.000, 8.000, 10.000, etc.).
            </p>
          )}
        </Panel>
      )}
      {/* ---------- Cotización previa (HU-24): solo en pantalla ---------- */}
      <Panel title="Cotización previa">
        {filasCotizacion.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)' }}>
            Cargá las tareas con su precio para ver el costo que se le informa al cliente.
          </p>
        ) : (
          <div style={{ fontSize: 13 }}>
            {filasCotizacion.map(({ linea, tipo, monto }) => {
              const extras = [
                tipo.requiereRuedas
                  ? `${linea.cantidadRuedas} ruedas × Gs. ${gs(Number(precioDeLinea(linea, tipo)))}`
                  : null,
                linea.detalle.trim() || null
              ].filter(Boolean)

              return (
                <div
                  key={linea.id}
                  style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}
                >
                  <span>
                    {tipo.nombre}
                    {extras.length > 0 ? ` (${extras.join(' · ')})` : ''}
                  </span>
                  <span className="font-data">Gs. {gs(monto)}</span>
                </div>
              )
            })}
            <div
              className="font-data"
              style={{
                borderTop: '1px solid var(--color-border)',
                marginTop: 6,
                paddingTop: 6,
                fontSize: 18,
                textAlign: 'right'
              }}
            >
              Total: Gs. {gs(total)}
            </div>
          </div>
        )}
        <p
          style={{ margin: 'var(--space-2) 0 0 0', fontSize: 12, color: 'var(--color-text-muted)' }}
        >
          Es solo informativa: no se guarda. El total definitivo lo calcula el sistema al registrar
          la orden.
        </p>
      </Panel>

      {/* ---------- Pago ---------- */}
      <Panel title="Forma de pago de la visita">
        <div
          style={{
            display: 'flex',
            gap: 'var(--space-4)',
            alignItems: 'flex-end',
            flexWrap: 'wrap'
          }}
        >
          <div>
            <label style={estiloEtiqueta}>Forma de pago (aplica a toda la visita)</label>
            <select
              value={tipoPago}
              onChange={(e) => setTipoPago(e.target.value as TipoPago)}
              style={estiloInput}
            >
              <option value="Contado">Contado</option>
              <option value="Crédito">Crédito</option>
            </select>
          </div>
          {tipoPago === 'Crédito' && (
            <div>
              <label style={estiloEtiqueta}>Fecha de pago prevista (sugerida, editable)</label>
              <input
                type="date"
                value={fechaPago}
                onChange={(e) => setFechaPago(e.target.value)}
                className="font-data"
                style={estiloInput}
              />
            </div>
          )}
        </div>
        {error && (
          <div
            style={{
              background: 'var(--color-alert-bg)',
              color: 'var(--color-alert)',
              padding: 'var(--space-2)',
              borderRadius: 'var(--radius)',
              fontSize: 13,
              marginTop: 'var(--space-3)'
            }}
          >
            {error}
          </div>
        )}
        {/* Avisos de lo que falta para habilitar el botón */}
        {faltantes.length > 0 && (
          <div
            style={{
              color: 'var(--color-alert)',
              fontSize: 14,
              marginTop: 'var(--space-3)',
              textAlign: 'right'
            }}
          >
            <strong>Para registrar falta:</strong>
            {faltantes.map((f) => (
              <div key={f}>{f}</div>
            ))}
          </div>
        )}
        <div style={{ marginTop: 'var(--space-4)', textAlign: 'right' }}>
          <button
            type="button"
            disabled={!puedeRegistrar}
            onClick={() => void registrar()}
            style={{
              padding: 'var(--space-2) var(--space-4)',
              border: 'none',
              borderRadius: 'var(--radius)',
              background: puedeRegistrar ? 'var(--color-accent)' : 'var(--color-border)',
              color: 'var(--color-on-accent)',
              fontWeight: 600,
              cursor: puedeRegistrar ? 'pointer' : 'not-allowed'
            }}
          >
            {guardando ? 'Registrando…' : 'Registrar orden de servicio'}
          </button>
        </div>
      </Panel>
    </div>
  )
}

// --- Pantalla -----------------------------------------------------------------

export function OrdenServicioScreen(): React.JSX.Element {
  const [registrada, setRegistrada] = useState<OrdenServicio | null>(null)

  // Enter en la pantalla de confirmación equivale a "Registrar otra orden"
  // (mismo pedido que el de VentaScreen.tsx, 20/12/2026). Esta pantalla no
  // es un formulario con campos (no aplica useNavegacionConEnter) ni usa
  // Modal.tsx (ni siquiera es un overlay: reemplaza el contenido de la
  // pantalla), así que no hereda ningún manejo de teclado propio — se
  // agrega acá un listener puntual, mismo patrón que el de Escape en
  // Modal.tsx.
  useEffect(() => {
    if (!registrada) return
    const manejar = (e: KeyboardEvent): void => {
      if (e.key === 'Enter') setRegistrada(null)
    }
    document.addEventListener('keydown', manejar)
    return () => document.removeEventListener('keydown', manejar)
  }, [registrada])

  if (registrada) {
    const esCredito = registrada.tipoPago === 'Crédito'
    return (
      <div>
        <h2 style={{ marginTop: 0 }}>Nueva orden de servicio</h2>
        <Panel>
          <p style={{ color: 'var(--color-ok)', fontWeight: 600, marginTop: 0 }}>
            ✓ Orden #{registrada.id} registrada por Gs. {gs(Number(registrada.montoTotal))}
            {esCredito ? ' (a crédito).' : '.'}
          </p>
          <p style={{ fontSize: 13, margin: '0 0 var(--space-2) 0' }}>
            Vehículo:{' '}
            <span className="font-data">
              {[registrada.vehiculoChapa, registrada.vehiculoMarca, registrada.vehiculoColor]
                .filter(Boolean)
                .join(' · ')}
            </span>
            {' — '}
            {registrada.clienteNombre ?? 'Cliente casual'}
          </p>
          {esCredito && registrada.fechaPagoPrevista && (
            <p style={{ fontSize: 13, margin: '0 0 var(--space-2) 0' }}>
              Pago previsto: {fechaParaMostrar(registrada.fechaPagoPrevista)}
            </p>
          )}
          {registrada.kilometraje !== null && (
            <p style={{ fontSize: 13, margin: '0 0 var(--space-2) 0' }}>
              Kilometraje:{' '}
              <span className="font-data">{registrada.kilometraje.toLocaleString('es-PY')} km</span>
              {registrada.proximoMantenimientoKm !== null &&
                ` · Próximo mantenimiento: ${registrada.proximoMantenimientoKm.toLocaleString('es-PY')} km`}
            </p>
          )}
          {registrada.aviso && (
            <p
              style={{
                background: 'var(--color-alert-bg)',
                color: 'var(--color-alert)',
                padding: 'var(--space-2)',
                borderRadius: 'var(--radius)',
                fontSize: 13,
                margin: '0 0 var(--space-2) 0'
              }}
            >
              ⚠ {registrada.aviso}
            </p>
          )}
          <button
            type="button"
            onClick={() => setRegistrada(null)}
            style={{
              padding: 'var(--space-2) var(--space-4)',
              border: 'none',
              borderRadius: 'var(--radius)',
              background: 'var(--color-accent)',
              color: 'var(--color-on-accent)',
              fontWeight: 600,
              marginTop: 'var(--space-2)'
            }}
          >
            Registrar otra orden
          </button>
        </Panel>
      </div>
    )
  }

  return <FormularioOrden onRegistrada={setRegistrada} />
}
