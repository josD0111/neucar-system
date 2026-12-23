// src/renderer/src/screens/ClienteScreen.tsx
//
// Gestión de clientes (HU-09), conectada a la API real (/api/clientes).
// Permite buscar, crear, editar y deshabilitar/habilitar clientes.
// Los clientes no se borran: se deshabilitan para conservar su historial.
//
// Saldo pendiente, detalle de deudas y créditos vencidos (HU-10.2, HU-11,
// HU-12) ya están conectados a la API real (ver api/creditos.ts). El saldo
// mezcla Ventas y Órdenes de Servicio a crédito (ver
// src/main/services/saldoClientes.ts). Desde el 16/11/2026, las dos se
// pueden cobrar directamente acá mismo, en la tabla de "Saldo pendiente"
// (ver CobroCredito — componente compartido también con VentasScreen.tsx e
// HistorialServiciosScreen.tsx).

import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../api/client'
import { creditosApi } from '../api/creditos'
import type { CreditoVencido, SaldoCliente } from '../api/types'
import { useAuth } from '../data/AuthContext'
import { CobroCredito } from '../components/CobroCredito'
import { ModalHistorialCliente } from '../components/ModalHistorialCliente'
import { Modal } from '../components/Modal'
import { FormularioCliente, type ClienteGuardado } from '../components/FormularioCliente'
// Forma de un cliente tal como lo devuelve la API.
interface Cliente {
  id: number
  nombre: string
  cedula: string | null
  celular: string | null
  ruc: string | null
  activo: boolean
}

// Estilo compartido por los campos de texto.
const estiloInput = {
  padding: 'var(--space-2)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)'
}

// Contenedor visual con título opcional (misma apariencia que el prototipo).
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

export function ClienteScreen(): React.JSX.Element {
  const { usuario, token } = useAuth()
  // Defensa en el cliente (el servidor ya exige rol Administrador en POST/PUT
  // /api/clientes y POST /api/pagos, Sprint 4 punto 9 — ver
  // desiciones-alcance.md, sección 7.14): el Empleado solo tiene lectura de
  // la ficha de clientes (HU-36), no puede crear, editar ni deshabilitar.
  const esAdmin = usuario?.rol === 'Administrador'

  // --- Estado de la lista ---
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [busqueda, setBusqueda] = useState('')
  const [verInactivos, setVerInactivos] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [errorLista, setErrorLista] = useState<string | null>(null)

  // --- Estado de la ficha y del modal de alta / edición ---
  const [seleccionado, setSeleccionado] = useState<Cliente | null>(null)
  // Segundo modal, apilado sobre el de ficha (Sprint 5.2, punto 6.5). Separado
  // de `seleccionado` porque se cierra solo (Esc/×) sin cerrar la ficha, y se
  // cierra también al cerrar la ficha (ver el onCerrar de ese Modal, abajo).
  const [verHistorialCompleto, setVerHistorialCompleto] = useState(false)
  // null = modal cerrado, 'nuevo' = alta, un Cliente = el que se edita
  const [modalCliente, setModalCliente] = useState<Cliente | 'nuevo' | null>(null)

  // --- Saldo del cliente seleccionado (HU-11) ---
  const [saldo, setSaldo] = useState<SaldoCliente | null>(null)
  const [errorSaldo, setErrorSaldo] = useState<string | null>(null)
  const [generandoComprobante, setGenerandoComprobante] = useState(false)
  // "Cargando" se deriva en vez de guardarse aparte: evita tener que pisar
  // el flag a mano al empezar/terminar cada pedido (ver efecto más abajo) y
  // de paso resuelve solo el caso de cambiar de cliente mientras el saldo
  // anterior seguía en pantalla (saldo.clienteId ya no coincide con el
  // seleccionado → sigue "cargando" hasta que llegue el nuevo).
  const cargandoSaldo =
    seleccionado !== null &&
    errorSaldo === null &&
    (saldo === null || saldo.clienteId !== seleccionado.id)

  // --- Créditos vencidos, listado global (HU-10.2) ---
  const [creditosVencidos, setCreditosVencidos] = useState<CreditoVencido[]>([])
  const [cargandoCreditos, setCargandoCreditos] = useState(true)

  // Pide la lista a la API aplicando búsqueda y filtro de deshabilitados.
  const cargar = useCallback(async () => {
    setCargando(true)
    const params = new URLSearchParams()
    if (busqueda.trim()) params.set('q', busqueda.trim())
    if (verInactivos) params.set('inactivos', 'true')
    const r = await apiFetch<Cliente[]>(`/api/clientes?${params.toString()}`, { token })
    if (r.ok) {
      setClientes(r.data)
      setErrorLista(null)
    } else {
      setErrorLista(r.error.message)
    }
    setCargando(false)
  }, [busqueda, verInactivos, token])

  // Recarga cuando cambia la búsqueda o el filtro. La pequeña espera (300 ms)
  // evita hacer una petición por cada letra que se escribe.
  useEffect(() => {
    const espera = setTimeout(cargar, 300)
    return () => clearTimeout(espera)
  }, [cargar])

  // Créditos vencidos (HU-10.2): se cargan una vez al entrar a la pantalla,
  // independientemente de qué cliente esté seleccionado — es un aviso
  // general, no algo que dependa de la ficha abierta. `cargandoCreditos`
  // arranca en `true` (ver useState arriba) y solo se apaga acá, dentro del
  // .then — nunca se prende a mano de nuevo (no hace falta: esta carga es
  // una sola vez por visita a la pantalla, no repetible desde la UI).
  useEffect(() => {
    let cancelado = false
    creditosApi.creditosVencidos(token).then((r) => {
      if (cancelado) return
      if (r.ok) setCreditosVencidos(r.data)
      setCargandoCreditos(false)
    })
    return () => {
      cancelado = true
    }
  }, [token])

  // Saldo del cliente seleccionado (HU-11): se pide cada vez que cambia la
  // ficha abierta. No hace falta "limpiar" el saldo al cerrar la ficha: el
  // panel que lo muestra ya está condicionado a `seleccionado` (ver el
  // render más abajo), así que un saldo viejo en el estado no se llega a
  // ver. Al abrir OTRO cliente, `cargandoSaldo` (derivado arriba) ya queda
  // en true solo porque `saldo.clienteId` no coincide con el nuevo
  // seleccionado, sin necesidad de un setState sincrónico acá.
  useEffect(() => {
    if (!seleccionado) return
    let cancelado = false
    creditosApi.saldoCliente(token, seleccionado.id).then((r) => {
      if (cancelado) return
      if (r.ok) {
        setSaldo(r.data)
        setErrorSaldo(null)
      } else {
        setErrorSaldo(r.error.message)
      }
    })
    // Evita pisar el estado con la respuesta de un cliente que ya se dejó
    // de ver (ej.: clic rápido en dos filas distintas).
    return () => {
      cancelado = true
    }
  }, [seleccionado, token])

  // Vuelve a pedir el saldo del cliente abierto (fuente de verdad: el
  // servidor). Se usa tras registrar un pago sobre un Ítem de Venta o una
  // Orden de Servicio (ver CobroCredito) para que la fila desaparezca o
  // actualice su saldo sin tener que cerrar y reabrir la ficha.
  const recargarSaldo = async (): Promise<void> => {
    if (!seleccionado) return
    const r = await creditosApi.saldoCliente(token, seleccionado.id)
    if (r.ok) {
      setSaldo(r.data)
      setErrorSaldo(null)
    } else {
      setErrorSaldo(r.error.message)
    }
  }

  // Descarga/abre el comprobante de saldo en PDF (HU-12).
  const descargarComprobante = async (): Promise<void> => {
    if (!seleccionado) return
    setGenerandoComprobante(true)
    const r = await creditosApi.abrirComprobanteSaldo(token, seleccionado.id)
    setGenerandoComprobante(false)
    if (!r.ok) setErrorSaldo(r.mensaje)
  }

  // Abre la ficha del cliente indicado por id (usado al hacer clic en una
  // fila del aviso de créditos vencidos). Si todavía no está en la lista
  // cargada (ej.: quedó fuera de la página/búsqueda actual), arma una ficha
  // mínima a partir de lo que ya sabemos por el propio aviso.
  const abrirClientePorCredito = (c: CreditoVencido): void => {
    const existente = clientes.find((cl) => cl.id === c.clienteId)
    setSeleccionado(
      existente ?? {
        id: c.clienteId,
        nombre: c.clienteNombre,
        cedula: null,
        celular: null,
        ruc: null,
        activo: true
      }
    )
  }

  // Cliente guardado desde el modal (alta o edición): si la ficha de ESE
  // cliente ya estaba abierta, se actualiza con los datos nuevos (para que no
  // quede desactualizada). Si no estaba abierta (ej.: "Editar" desde la
  // tabla sin haber abierto la ficha), no se abre sola — antes `setSeleccionado(c)`
  // se llamaba siempre, así que guardar una edición abría la ficha del
  // cliente aunque no se la hubiera pedido.
  const clienteGuardado = (c: ClienteGuardado): void => {
    setSeleccionado((actual) => (actual?.id === c.id ? c : actual))
    cargar()
  }

  // Deshabilita o vuelve a habilitar un cliente (solo Administrador).
  // Es reversible y no borra nada, por eso no pide confirmación.
  const cambiarEstado = async (c: Cliente): Promise<void> => {
    const r = await apiFetch<Cliente>(`/api/clientes/${c.id}/estado`, {
      method: 'PATCH',
      body: { activo: !c.activo },
      token
    })
    if (!r.ok) {
      setErrorLista(r.error.message)
      return
    }
    if (seleccionado?.id === c.id) setSeleccionado(r.data)
    cargar()
  }

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Clientes</h2>

      {/* Aviso de créditos vencidos (HU-10.2): ventas y órdenes de
          servicio a crédito cuya fecha de pago prevista ya pasó. Clic en una
          fila abre la ficha de ese cliente. */}
      {!cargandoCreditos && creditosVencidos.length > 0 && (
        <Panel title={`Créditos vencidos (${creditosVencidos.length})`}>
          {/* Altura limitada con scroll propio (Sprint 5.2, punto 1): mismo
              criterio ya resuelto para el listado de clientes más abajo —
              con muchos créditos vencidos la tabla no empuja el resto de la
              pantalla. Encabezado fijo. */}
          <div style={{ maxHeight: 360, overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead style={{ position: 'sticky', top: 0, background: 'var(--color-surface)' }}>
                <tr style={{ textAlign: 'left', color: 'var(--color-text-muted)', fontSize: 12 }}>
                  <th style={{ paddingBottom: 8 }}>Cliente</th>
                  <th style={{ paddingBottom: 8 }}>Origen</th>
                  <th style={{ paddingBottom: 8 }}>Pago previsto</th>
                  <th style={{ paddingBottom: 8 }}>Días vencido</th>
                  <th style={{ paddingBottom: 8 }}>Saldo (Gs.)</th>
                </tr>
              </thead>
              <tbody>
                {creditosVencidos.map((c) => (
                  <tr
                    key={`${c.tipo}-${c.id}`}
                    className="fila-clickeable"
                    onClick={() => abrirClientePorCredito(c)}
                    style={{ borderTop: '1px solid var(--color-border)' }}
                  >
                    <td style={{ padding: 8 }}>{c.clienteNombre}</td>
                    <td style={{ padding: 8 }}>
                      {c.tipo === 'venta' ? `Venta` : `Orden de servicio`} #{c.id}
                    </td>
                    <td className="font-data" style={{ padding: 8 }}>
                      {c.fechaPagoPrevista}
                    </td>
                    <td style={{ padding: 8 }}>
                      <span
                        style={{
                          background: 'var(--color-alert-bg)',
                          color: 'var(--color-alert)',
                          borderRadius: 'var(--radius)',
                          padding: '2px 8px',
                          fontWeight: 600,
                          fontSize: 12
                        }}
                      >
                        {c.diasVencido} {c.diasVencido === 1 ? 'día' : 'días'}
                      </span>
                    </td>
                    <td className="font-data" style={{ padding: 8 }}>
                      {c.saldoPendiente.toLocaleString('es-PY')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Lista con búsqueda */}
      <Panel>
        <div
          style={{
            display: 'flex',
            gap: 'var(--space-3)',
            alignItems: 'center',
            marginBottom: 'var(--space-3)'
          }}
        >
          <input
            placeholder="Buscar por nombre, cédula o celular"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ ...estiloInput, minWidth: 280 }}
          />
          <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={verInactivos}
              onChange={(e) => setVerInactivos(e.target.checked)}
            />
            Mostrar deshabilitados
          </label>
          {/* Decisión del dueño (20/12/2026, A.3 de sprint-6-backlog.md): el
              alta de cliente ya no es exclusiva de Administrador (editar y
              deshabilitar/habilitar, más abajo, siguen siéndolo). */}
          <button
            onClick={() => setModalCliente('nuevo')}
            style={{
              marginLeft: 'auto',
              padding: 'var(--space-2) var(--space-3)',
              border: 'none',
              borderRadius: 'var(--radius)',
              background: 'var(--color-accent)',
              color: 'var(--color-on-accent)',
              fontWeight: 600
            }}
          >
            Nuevo cliente
          </button>
        </div>

        {errorLista && (
          <div
            style={{ color: 'var(--color-alert)', fontSize: 13, marginBottom: 'var(--space-2)' }}
          >
            {errorLista}
          </div>
        )}

        {cargando ? (
          <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>Cargando…</p>
        ) : clientes.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>
            No hay clientes que coincidan.
          </p>
        ) : (
          // Altura limitada con scroll propio: con muchos clientes la lista no
          // empuja hacia abajo la ficha ni el saldo. El encabezado queda fijo.
          <div style={{ maxHeight: 360, overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead style={{ position: 'sticky', top: 0, background: 'var(--color-surface)' }}>
                <tr style={{ textAlign: 'left', color: 'var(--color-text-muted)', fontSize: 12 }}>
                  <th style={{ paddingBottom: 8, fontWeight: 600 }}>Nombre</th>
                  <th style={{ paddingBottom: 8, fontWeight: 600 }}>Cédula</th>
                  <th style={{ paddingBottom: 8, fontWeight: 600 }}>Celular</th>
                  <th style={{ paddingBottom: 8, fontWeight: 600 }}>RUC</th>
                  <th style={{ paddingBottom: 8, fontWeight: 600 }}>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {clientes.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setSeleccionado(c)} // clic en la fila = ver la ficha
                    // Sprint 5.2, punto 2: `.fila-clickeable` (main.css) solo se
                    // aplica cuando la fila NO está seleccionada — la fila
                    // seleccionada ya se distingue con su propia clase
                    // (`.fila-seleccionada`, main.css) y no necesita hover. Si
                    // se aplicara siempre, el fondo de la fila seleccionada
                    // pisaría el `:hover` de la clase igual, pero además no
                    // tendría sentido resaltar al pasar el mouse una fila que
                    // ya está resaltada como "actual".
                    className={seleccionado?.id === c.id ? 'fila-seleccionada' : 'fila-clickeable'}
                    style={{
                      borderTop: '1px solid var(--color-border)',
                      // `cursor: pointer` queda acá, fijo, porque la fila
                      // seleccionada no recibe la clase `.fila-clickeable`
                      // (ver más arriba) y de otro modo perdería el puntero.
                      cursor: 'pointer',
                      opacity: c.activo ? 1 : 0.55 // los deshabilitados se ven atenuados
                    }}
                  >
                    <td style={{ padding: 8 }}>{c.nombre}</td>
                    <td className="font-data" style={{ padding: 8 }}>
                      {c.cedula ?? '—'}
                    </td>
                    <td className="font-data" style={{ padding: 8 }}>
                      {c.celular ?? '—'}
                    </td>
                    <td className="font-data" style={{ padding: 8 }}>
                      {c.ruc ?? '—'}
                    </td>
                    <td style={{ padding: 8 }}>{c.activo ? 'Activo' : 'Deshabilitado'}</td>
                    <td style={{ padding: 8, whiteSpace: 'nowrap' }}>
                      {esAdmin && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation() // evita que el clic también seleccione la fila
                            setModalCliente(c)
                          }}
                          style={{
                            padding: '4px 10px',
                            fontSize: 12,
                            border: '1px solid var(--color-text-muted)',
                            borderRadius: 'var(--radius)',
                            background: 'var(--color-bg)',
                            marginRight: 4
                          }}
                        >
                          Editar
                        </button>
                      )}
                      {esAdmin && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            cambiarEstado(c)
                          }}
                          // Sprint 5.2, punto 2: antes `background: 'transparent'` —
                          // al no tener fondo propio, se veía el fondo de la fila
                          // por detrás, así que este botón "cambiaba de color" con
                          // el hover/selección de la fila sin tener ningún estilo
                          // propio para eso. Fondo fijo (`--color-surface`, blanco)
                          // para que no dependa de lo que haya debajo, igual que ya
                          // hace "Editar" con `--color-bg`.
                          style={{
                            padding: '4px 10px',
                            fontSize: 12,
                            border: '1px solid var(--color-text-muted)',
                            borderRadius: 'var(--radius)',
                            background: 'var(--color-surface)'
                          }}
                        >
                          {c.activo ? 'Deshabilitar' : 'Habilitar'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Modal de alta / edición. El alta ('nuevo') está habilitada para
          cualquier rol (ver botón de arriba); la edición de un cliente
          existente sigue detrás de `esAdmin` como segunda barrera — sin el
          botón "Editar" (solo Administrador, más arriba) el Empleado no
          debería llegar a `modalCliente` con un objeto cliente, pero el
          servidor igual rechazaría el guardado (PUT /:id). */}
      {modalCliente !== null && (modalCliente === 'nuevo' || esAdmin) && (
        <Modal
          titulo={modalCliente === 'nuevo' ? 'Nuevo cliente' : 'Editar cliente'}
          ancho={460}
          onCerrar={() => setModalCliente(null)}
        >
          <FormularioCliente
            cliente={modalCliente === 'nuevo' ? undefined : modalCliente}
            onCerrar={() => setModalCliente(null)}
            onGuardado={clienteGuardado}
          />
        </Modal>
      )}

      {/* Ficha del cliente seleccionado (Sprint 5.2, punto 6.3): antes estos
          tres Panel se mostraban inline, debajo de la tabla, y hacían crecer
          la pantalla sin límite. Se mueven a un Modal sin tocar su
          contenido (eso es el punto 6.5, que además colapsa el historial) —
          `seleccionado !== null` ya era la condición que controlaba este
          bloque, así que alcanza con usarla también para el Modal, sin
          estado nuevo. Ancho 820 (default de Modal.tsx es 640): la tabla de
          Saldo pendiente tiene 5 columnas y se veía apretada al default. */}
      {seleccionado && (
        <Modal
          titulo={`Ficha: ${seleccionado.nombre}`}
          ancho={820}
          onCerrar={() => {
            setSeleccionado(null)
            // Si quedó abierto el modal de historial (punto 6.5), se cierra
            // junto con la ficha: si no, al reabrir (mismo cliente u otro)
            // aparecería ya abierto, sin que el usuario lo haya pedido.
            setVerHistorialCompleto(false)
          }}
        >
          <Panel title="Datos del cliente">
            <div style={{ display: 'flex', gap: 'var(--space-5)', fontSize: 13 }}>
              <div>
                <div style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>Cédula</div>
                <div className="font-data">{seleccionado.cedula ?? '—'}</div>
              </div>
              <div>
                <div style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>Celular</div>
                <div className="font-data">{seleccionado.celular ?? '—'}</div>
              </div>
              <div>
                <div style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>RUC</div>
                <div className="font-data">{seleccionado.ruc ?? '—'}</div>
              </div>
              <div>
                <div style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>Estado</div>
                <div>{seleccionado.activo ? 'Activo' : 'Deshabilitado'}</div>
              </div>
            </div>
          </Panel>
          <Panel title="Historial de servicios">
            {/* Sprint 5.2, punto 6.5 (resuelto): el listado completo, siempre
                expandido, generaba el mismo problema de alto sin límite que
                motivó el punto 6.3 (ver nota que estaba acá antes). Se
                reemplaza por un solo botón que abre un segundo modal con el
                listado completo y filtros de fecha (ver
                ModalHistorialCliente.tsx) — acá no queda ni siquiera un
                resumen corto: no hay un conteo barato de traer sin pedir el
                listado completo (y pedirlo solo para contar sería el mismo
                costo que mostrarlo directamente). */}
            <button
              type="button"
              onClick={() => setVerHistorialCompleto(true)}
              style={{
                padding: 'var(--space-2) var(--space-3)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius)',
                background: 'var(--color-bg)'
              }}
            >
              Ver historial del cliente
            </button>
          </Panel>
          <Panel title="Saldo pendiente">
            {cargandoSaldo ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)' }}>Cargando…</p>
            ) : errorSaldo ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--color-alert)' }}>{errorSaldo}</p>
            ) : !saldo || saldo.deudas.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)' }}>
                Este cliente no tiene saldo pendiente.
              </p>
            ) : (
              <>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 'var(--space-3)'
                  }}
                >
                  <div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>
                      Saldo total
                    </div>
                    <div
                      className="font-data"
                      style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-alert)' }}
                    >
                      Gs. {saldo.saldoTotal.toLocaleString('es-PY')}
                    </div>
                  </div>
                  <button
                    onClick={descargarComprobante}
                    disabled={generandoComprobante}
                    style={{
                      padding: 'var(--space-2) var(--space-3)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius)',
                      background: 'var(--color-bg)',
                      opacity: generandoComprobante ? 0.6 : 1
                    }}
                  >
                    {generandoComprobante ? 'Generando…' : 'Comprobante de saldo (PDF)'}
                  </button>
                </div>

                {/* Sprint 5.2, punto 6.3: sin scroll propio ni `sticky` acá
                    (igual que en Historial de servicios, arriba) — el modal
                    ya tiene un único scroll para todo su contenido (ver
                    Modal.tsx). */}
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    fontSize: 13,
                    tableLayout: 'fixed'
                  }}
                >
                  <thead>
                    <tr
                      style={{ textAlign: 'left', color: 'var(--color-text-muted)', fontSize: 12 }}
                    >
                      <th style={{ paddingBottom: 8, width: '27%' }}>Origen</th>
                      <th style={{ paddingBottom: 8, width: '13%' }}>Fecha</th>
                      <th style={{ paddingBottom: 8, width: '15%' }}>Pago previsto</th>
                      <th style={{ paddingBottom: 8, width: '17%' }}>Saldo (Gs.)</th>
                      <th style={{ paddingBottom: 8, width: '28%' }}>Cobro</th>
                    </tr>
                  </thead>
                  <tbody>
                    {saldo.deudas.map((d) => {
                      const vencido =
                        d.fechaPagoPrevista !== null &&
                        d.fechaPagoPrevista < new Date().toISOString().slice(0, 10)
                      const clave = `${d.tipo}-${d.tipo === 'venta' ? d.ventaId : d.ordenServicioId}`
                      return (
                        // Una sola fila por deuda (Sprint 4, punto 7): el cobro, ahora
                        // un botón que abre un modal (no un formulario desplegado
                        // inline), ya no necesita todo el ancho de la tabla, así que
                        // entra en su propia columna como cualquier otra celda.
                        <tr key={clave} style={{ borderTop: '1px solid var(--color-border)' }}>
                          <td style={{ padding: 8, verticalAlign: 'top' }}>
                            {d.tipo === 'venta'
                              ? `Venta #${d.ventaId} — ${d.productos.join(', ')}`
                              : `Orden de servicio #${d.ordenServicioId}`}
                          </td>
                          <td className="font-data" style={{ padding: 8, verticalAlign: 'top' }}>
                            {d.fecha.slice(0, 10)}
                          </td>
                          <td
                            className="font-data"
                            style={{
                              padding: 8,
                              verticalAlign: 'top',
                              color: vencido ? 'var(--color-alert)' : undefined,
                              fontWeight: vencido ? 600 : undefined
                            }}
                          >
                            {d.fechaPagoPrevista ?? '—'}
                          </td>
                          <td className="font-data" style={{ padding: 8, verticalAlign: 'top' }}>
                            {d.saldoPendiente.toLocaleString('es-PY')}
                          </td>
                          <td style={{ padding: 8, verticalAlign: 'top' }}>
                            <CobroCredito
                              credito={
                                d.tipo === 'venta'
                                  ? {
                                      origen: 'venta',
                                      ventaId: d.ventaId,
                                      montoOriginal: d.montoTotal,
                                      saldoPendiente: d.saldoPendiente,
                                      fechaPagoPrevista: d.fechaPagoPrevista
                                    }
                                  : {
                                      origen: 'orden',
                                      ordenServicioId: d.ordenServicioId,
                                      montoOriginal: d.montoTotal,
                                      saldoPendiente: d.saldoPendiente,
                                      fechaPagoPrevista: d.fechaPagoPrevista
                                    }
                              }
                              token={token}
                              onPagoRegistrado={() => recargarSaldo()}
                            />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </>
            )}
          </Panel>
        </Modal>
      )}

      {/* Segundo modal, apilado sobre el de ficha (Sprint 5.2, punto 6.5).
          Solo se monta con `seleccionado` presente (no debería poder abrirse
          sin la ficha, pero la condición es defensiva: si por algún cambio
          futuro `verHistorialCompleto` quedara true sin `seleccionado`, esto
          evita un historial "del cliente null"). */}
      {seleccionado && verHistorialCompleto && (
        <ModalHistorialCliente
          clienteId={seleccionado.id}
          clienteNombre={seleccionado.nombre}
          onCerrar={() => setVerHistorialCompleto(false)}
        />
      )}
    </div>
  )
}
