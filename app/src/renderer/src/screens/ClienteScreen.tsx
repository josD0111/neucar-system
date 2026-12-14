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
import { HistorialOrdenes } from '../components/HistorialOrdenes'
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
function Panel({ children, title }: { children: React.ReactNode; title?: string }) {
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
      {title && <h3 style={{ margin: '0 0 var(--space-3) 0', fontSize: 14, fontWeight: 600 }}>{title}</h3>}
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
    seleccionado !== null && errorSaldo === null && (saldo === null || saldo.clienteId !== seleccionado.id)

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
      existente ?? { id: c.clienteId, nombre: c.clienteNombre, cedula: null, celular: null, ruc: null, activo: true }
    )
  }

  // Cliente guardado desde el modal (alta o edición): se deja abierta su ficha
  // y se vuelve a pedir la lista.
  const clienteGuardado = (c: ClienteGuardado): void => {
    setSeleccionado(c)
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
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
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
                  onClick={() => abrirClientePorCredito(c)}
                  style={{ borderTop: '1px solid var(--color-border)', cursor: 'pointer' }}
                >
                  <td style={{ padding: 8 }}>{c.clienteNombre}</td>
                  <td style={{ padding: 8 }}>{c.tipo === 'venta' ? `Venta` : `Orden de servicio`} #{c.id}</td>
                  <td className="font-data" style={{ padding: 8 }}>{c.fechaPagoPrevista}</td>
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
                  <td className="font-data" style={{ padding: 8 }}>{c.saldoPendiente.toLocaleString('es-PY')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {/* Lista con búsqueda */}
      <Panel>
        <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
          <input
            placeholder="Buscar por nombre, cédula o celular"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ ...estiloInput, minWidth: 280 }}
          />
          <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={verInactivos} onChange={(e) => setVerInactivos(e.target.checked)} />
            Mostrar deshabilitados
          </label>
          {esAdmin && (
            <button
              onClick={() => setModalCliente('nuevo')}
              style={{
                marginLeft: 'auto',
                padding: 'var(--space-2) var(--space-3)',
                border: 'none',
                borderRadius: 'var(--radius)',
                background: 'var(--color-accent)',
                color: '#fff',
                fontWeight: 600
              }}
            >
              Nuevo cliente
            </button>
          )}
        </div>

        {errorLista && (
          <div style={{ color: 'var(--color-alert)', fontSize: 13, marginBottom: 'var(--space-2)' }}>{errorLista}</div>
        )}

        {cargando ? (
          <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>Cargando…</p>
        ) : clientes.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>No hay clientes que coincidan.</p>
        ) : (
          // Altura limitada con scroll propio: con muchos clientes la lista no
          // empuja hacia abajo la ficha ni el saldo. El encabezado queda fijo.
          <div style={{ maxHeight: 360, overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead style={{ position: 'sticky', top: 0, background: 'var(--color-surface)' }}>
              <tr style={{ textAlign: 'left', color: 'var(--color-text-muted)', fontSize: 12 }}>
                <th style={{ paddingBottom: 8 }}>Nombre</th>
                <th style={{ paddingBottom: 8 }}>Cédula</th>
                <th style={{ paddingBottom: 8 }}>Celular</th>
                <th style={{ paddingBottom: 8 }}>RUC</th>
                <th style={{ paddingBottom: 8 }}>Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {clientes.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => setSeleccionado(c)} // clic en la fila = ver la ficha
                  style={{
                    borderTop: '1px solid var(--color-border)',
                    cursor: 'pointer',
                    background: seleccionado?.id === c.id ? 'var(--color-bg)' : 'transparent',
                    opacity: c.activo ? 1 : 0.55 // los deshabilitados se ven atenuados
                  }}
                >
                  <td style={{ padding: 8 }}>{c.nombre}</td>
                  <td className="font-data" style={{ padding: 8 }}>{c.cedula ?? '—'}</td>
                  <td className="font-data" style={{ padding: 8 }}>{c.celular ?? '—'}</td>
                  <td className="font-data" style={{ padding: 8 }}>{c.ruc ?? '—'}</td>
                  <td style={{ padding: 8 }}>{c.activo ? 'Activo' : 'Deshabilitado'}</td>
                  <td style={{ padding: 8, whiteSpace: 'nowrap' }}>
                    {esAdmin && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation() // evita que el clic también seleccione la fila
                          setModalCliente(c)
                        }}
                        style={{ padding: '4px 10px', fontSize: 12, border: '1px solid var(--color-border)', borderRadius: 'var(--radius)', background: 'var(--color-bg)', marginRight: 4 }}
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
                        style={{ padding: '4px 10px', fontSize: 12, border: '1px solid var(--color-border)', borderRadius: 'var(--radius)', background: 'transparent' }}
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

      {/* Modal de alta / edición. `esAdmin` es una segunda barrera: sin los
          botones de arriba el Empleado no debería llegar a `modalCliente !== null`,
          pero el servidor igual rechazaría el guardado. */}
      {modalCliente !== null && esAdmin && (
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

      {/* Ficha del cliente seleccionado */}
      {seleccionado && (
        <>
          <Panel title={`Ficha: ${seleccionado.nombre}`}>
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
            {/* key: al cambiar de cliente, el historial se monta de nuevo */}
            <HistorialOrdenes key={seleccionado.id} clienteId={seleccionado.id} />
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
                    <div style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>Saldo total</div>
                    <div className="font-data" style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-alert)' }}>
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

                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, tableLayout: 'fixed' }}>
                  <thead>
                    <tr style={{ textAlign: 'left', color: 'var(--color-text-muted)', fontSize: 12 }}>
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
                        d.fechaPagoPrevista !== null && d.fechaPagoPrevista < new Date().toISOString().slice(0, 10)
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
        </>
      )}
    </div>
  )
}