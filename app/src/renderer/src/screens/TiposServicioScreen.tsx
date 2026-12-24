// src/renderer/src/screens/TiposServicioScreen.tsx
//
// Catálogo de tipos de servicio (alineación, balanceo, mantenimiento, etc.).
// Solo el Administrador lo gestiona. Cada tipo tiene un monto base opcional y un
// indicador "se cobra por rueda": si está activo, al cargar ese servicio en una
// orden se pide la cantidad de ruedas y el precio se calcula como base × ruedas.
// También se marca cuáles son de "mantenimiento" (HU-41): solo en las órdenes que
// incluyen uno, el Administrador puede cargar a mano el próximo mantenimiento.
// Los tipos no se borran: se deshabilitan, para no romper las órdenes anteriores.
//
// Alta y edición en modales, mismo patrón que Categorías/Marcas/Proveedores:
// el alta reutiliza el diseño vertical de campos del modal de edición, y el
// listado limita su alto a 12 filas visibles antes de scrollear.

import { useState } from 'react'
import { useTiposServicio } from '../api/hooks'
import { tiposServicioApi } from '../api/tiposServicio'
import type { TipoServicio } from '../api/types'
import { InputLimpiable } from '../components/InputLimpiable'
import { InputMonto } from '../components/InputMonto'
import { Modal } from '../components/Modal'
import { useAuth } from '../data/AuthContext'
import { useNavegacionConEnter } from './useNavegacionConEnter'

// Formato de guaraníes: 150000 → "150.000".
const gs = (n: number): string => n.toLocaleString('es-PY')

// Interpreta el campo "Monto base" (ya validado por InputMonto como entero):
//   - '' → null (el servicio no tiene precio fijo)
//   - entero > 0 → ese número
//   - 0 → undefined (inválido; InputMonto no deja escribir negativos, pero sí "0")
function leerMontoBase(valor: number | ''): number | null | undefined {
  if (valor === '') return null
  return valor > 0 ? valor : undefined
}

const MENSAJE_MONTO_INVALIDO =
  'El monto base debe ser un número entero mayor a cero, o quedar vacío.'

function descripcionMonto(t: TipoServicio): string {
  if (t.montoBase === null) return 'Sin precio fijo'
  const base = `Gs. ${gs(Number(t.montoBase))}`
  return t.requiereRuedas ? `${base} por rueda` : base
}

function Panel({
  children,
  title,
  style
}: {
  children: React.ReactNode
  title?: string
  style?: React.CSSProperties
}): React.JSX.Element {
  return (
    <div
      style={{
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius)',
        padding: 'var(--space-4)',
        marginBottom: 'var(--space-3)',
        ...style
      }}
    >
      {title && (
        <h3 style={{ margin: '0 0 var(--space-3) 0', fontSize: 14, fontWeight: 600 }}>{title}</h3>
      )}
      {children}
    </div>
  )
}

// Alto aproximado de 12 filas visibles antes de scrollear. Mismos valores
// ajustados ya en Categorías/Marcas/Proveedores (ver CategoriaScreen.tsx
// para el detalle del cálculo).
const ALTO_THEAD = 35
const ALTO_FILA = 39
const ALTO_MAX_LISTADO = ALTO_THEAD + ALTO_FILA * 12

const estiloInput: React.CSSProperties = {
  padding: 4,
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)'
}

const estiloEtiqueta: React.CSSProperties = {
  fontSize: 12,
  color: 'var(--color-text-muted)',
  display: 'block',
  fontWeight: 600
}

const estiloBotonPrincipal: React.CSSProperties = {
  padding: '6px 14px',
  border: 'none',
  borderRadius: 'var(--radius)',
  background: 'var(--color-accent)',
  color: 'var(--color-on-accent)',
  fontWeight: 600
}

const estiloBotonSecundario: React.CSSProperties = {
  padding: '4px 10px',
  fontSize: 12,
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)'
}

function MensajeError({ mensaje }: { mensaje: string | null }): React.JSX.Element | null {
  if (!mensaje) return null
  return (
    <p style={{ color: 'var(--color-alert)', fontSize: 12, margin: 'var(--space-2) 0 0 0' }}>
      {mensaje}
    </p>
  )
}

// Contenido del alta de tipo de servicio. Se usa dentro de un Modal (ver
// ModalNuevoTipoServicio) — por eso no se envuelve en <Panel> acá. Mismo
// diseño vertical de campos que el modal de edición (ver FilaTipo más
// abajo), para que alta y edición luzcan igual.
function FormularioAlta({
  token,
  onCreado
}: {
  token: string | null
  onCreado: () => void
}): React.JSX.Element {
  const [nombre, setNombre] = useState('')
  const [montoBase, setMontoBase] = useState<number | ''>('')
  const [requiereRuedas, setRequiereRuedas] = useState(false)
  const [esMantenimiento, setEsMantenimiento] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const crear = async (): Promise<void> => {
    if (!nombre.trim()) {
      setError('El nombre es obligatorio.')
      return
    }
    const monto = leerMontoBase(montoBase)
    if (monto === undefined) {
      setError(MENSAJE_MONTO_INVALIDO)
      return
    }
    setGuardando(true)
    setError(null)
    const r = await tiposServicioApi.crear(token, {
      nombre: nombre.trim(),
      montoBase: monto,
      requiereRuedas,
      esMantenimiento
    })
    setGuardando(false)
    if (!r.ok) {
      setError(r.error.message)
      return
    }
    onCreado()
  }

  // Enter navega de campo en campo (Nombre → Monto base) y recién en el
  // último campo de texto dispara crear() — los checkbox quedan afuera de
  // esa navegación (ver useNavegacionConEnter), que es lo mismo que pasaba
  // acá antes "a mano" pero sin el bug: el onKeyDown anterior disparaba
  // crear() con Enter en CUALQUIER input, sin avanzar de campo (reportado
  // 24/12/2026).
  const nav = useNavegacionConEnter(() => void crear())

  return (
    <div
      {...nav}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', textAlign: 'left' }}
    >
      <div>
        <label style={estiloEtiqueta}>Nombre</label>
        <InputLimpiable
          autoFocus
          value={nombre}
          onChange={setNombre}
          placeholder="Ej: Balanceo"
          maxLength={100}
          style={{ ...estiloInput, width: '100%', boxSizing: 'border-box' }}
        />
      </div>
      <div>
        <label style={estiloEtiqueta}>Monto base (Gs., opcional)</label>
        <InputMonto
          valor={montoBase}
          onCambiar={setMontoBase}
          maxLength={15}
          placeholder="Sin precio fijo"
          className="font-data"
          style={{ ...estiloInput, width: 160 }}
        />
      </div>
      <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center' }}>
        <input
          type="checkbox"
          checked={requiereRuedas}
          onChange={(e) => setRequiereRuedas(e.target.checked)}
        />
        Se cobra por rueda (pide la cantidad de ruedas)
      </label>
      <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center' }}>
        <input
          type="checkbox"
          checked={esMantenimiento}
          onChange={(e) => setEsMantenimiento(e.target.checked)}
        />
        Requiere kilometraje
      </label>
      <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-muted)' }}>
        Si se cobra por rueda, el monto base es el precio de UNA rueda. Sin monto base, el precio se
        escribe a mano en cada orden. En las órdenes que requieran un kilometraje, el Administrador
        puede anotar a mano en qué km toca el próximo.
      </p>
      <MensajeError mensaje={error} />
      <div style={{ display: 'flex', gap: 'var(--space-2)', justifyContent: 'flex-end' }}>
        <button onClick={() => void crear()} disabled={guardando} style={estiloBotonPrincipal}>
          Crear
        </button>
      </div>
    </div>
  )
}

// Modal de alta, montado solo al abrirse (mismo patrón que
// ModalNuevaCategoria/ModalNuevoProveedor), así el autoFocus del input
// funciona.
function ModalNuevoTipoServicio({
  token,
  onCreado,
  onCerrar
}: {
  token: string | null
  onCreado: () => void
  onCerrar: () => void
}): React.JSX.Element {
  return (
    <Modal titulo="Nuevo tipo de servicio" ancho={460} onCerrar={onCerrar}>
      <FormularioAlta
        token={token}
        onCreado={() => {
          onCreado()
          onCerrar()
        }}
      />
    </Modal>
  )
}

function FilaTipo({
  tipo,
  token,
  onCambio
}: {
  tipo: TipoServicio
  token: string | null
  onCambio: () => void
}): React.JSX.Element {
  const [editando, setEditando] = useState(false)
  const [nombre, setNombre] = useState(tipo.nombre)
  const [montoBase, setMontoBase] = useState<number | ''>(
    tipo.montoBase === null ? '' : Number(tipo.montoBase)
  )
  const [requiereRuedas, setRequiereRuedas] = useState(tipo.requiereRuedas)
  const [esMantenimiento, setEsMantenimiento] = useState(tipo.esMantenimiento)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const empezarEdicion = (): void => {
    setNombre(tipo.nombre)
    setMontoBase(tipo.montoBase === null ? '' : Number(tipo.montoBase))
    setRequiereRuedas(tipo.requiereRuedas)
    setEsMantenimiento(tipo.esMantenimiento)
    setError(null)
    setEditando(true)
  }

  const guardar = async (): Promise<void> => {
    if (!nombre.trim()) {
      setError('El nombre no puede quedar vacío.')
      return
    }
    const monto = leerMontoBase(montoBase)
    if (monto === undefined) {
      setError(MENSAJE_MONTO_INVALIDO)
      return
    }
    setGuardando(true)
    setError(null)
    const r = await tiposServicioApi.editar(token, tipo.id, {
      nombre: nombre.trim(),
      montoBase: monto,
      requiereRuedas,
      esMantenimiento
    })
    setGuardando(false)
    if (!r.ok) {
      setError(r.error.message)
      return
    }
    setEditando(false)
    onCambio()
  }

  const cambiarActivo = async (): Promise<void> => {
    setGuardando(true)
    setError(null)
    const r = await tiposServicioApi.editar(token, tipo.id, { activo: !tipo.activo })
    setGuardando(false)
    if (!r.ok) {
      setError(r.error.message)
      return
    }
    onCambio()
  }

  return (
    <tr
      style={{
        borderTop: '1px solid var(--color-border)',
        opacity: tipo.activo || editando ? 1 : 0.55
      }}
    >
      <td style={{ padding: 8 }}>
        {tipo.nombre}
        {!tipo.activo && (
          <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}> (deshabilitado)</span>
        )}
      </td>
      <td style={{ padding: 8 }} className="font-data">
        {descripcionMonto(tipo)}
      </td>
      <td style={{ padding: 8 }}>{tipo.requiereRuedas ? 'Pide ruedas' : '—'}</td>
      <td style={{ padding: 8 }}>{tipo.esMantenimiento ? 'Sí' : '—'}</td>
      <td style={{ padding: 8, textAlign: 'right' }}>
        <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
          <button onClick={empezarEdicion} style={estiloBotonSecundario}>
            Editar
          </button>
          <button
            onClick={() => void cambiarActivo()}
            disabled={guardando}
            style={estiloBotonSecundario}
          >
            {tipo.activo ? 'Deshabilitar' : 'Habilitar'}
          </button>
        </div>
        {/* Los errores de Habilitar/Deshabilitar se ven en la fila */}
        {!editando && <MensajeError mensaje={error} />}

        {editando && (
          <Modal
            titulo={`Editar tipo de servicio: ${tipo.nombre}`}
            ancho={460}
            onCerrar={() => setEditando(false)}
          >
            <FormularioEdicion
              nombre={nombre}
              setNombre={setNombre}
              montoBase={montoBase}
              setMontoBase={setMontoBase}
              requiereRuedas={requiereRuedas}
              setRequiereRuedas={setRequiereRuedas}
              esMantenimiento={esMantenimiento}
              setEsMantenimiento={setEsMantenimiento}
              error={error}
              guardando={guardando}
              guardar={guardar}
              cancelar={() => setEditando(false)}
            />
          </Modal>
        )}
      </td>
    </tr>
  )
}

// Campos del modal de edición, separados en su propio componente para poder
// llamar a useNavegacionConEnter en el nivel superior del componente (los
// hooks de React no pueden llamarse adentro de un "if" como estaba antes
// con el JSX condicional de `editando`, ni dentro de un bloque anidado en
// medio de FilaTipo).
function FormularioEdicion({
  nombre,
  setNombre,
  montoBase,
  setMontoBase,
  requiereRuedas,
  setRequiereRuedas,
  esMantenimiento,
  setEsMantenimiento,
  error,
  guardando,
  guardar,
  cancelar
}: {
  nombre: string
  setNombre: (v: string) => void
  montoBase: number | ''
  setMontoBase: (v: number | '') => void
  requiereRuedas: boolean
  setRequiereRuedas: (v: boolean) => void
  esMantenimiento: boolean
  setEsMantenimiento: (v: boolean) => void
  error: string | null
  guardando: boolean
  guardar: () => Promise<void>
  cancelar: () => void
}): React.JSX.Element {
  // Mismo arreglo que en FormularioAlta: Enter navega de campo en campo en
  // vez de guardar directo en cualquier input (bug reportado 24/12/2026).
  const nav = useNavegacionConEnter(() => void guardar())

  return (
    <div
      {...nav}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-3)',
        textAlign: 'left'
      }}
    >
      <div>
        <label style={estiloEtiqueta}>Nombre</label>
        <InputLimpiable
          autoFocus
          value={nombre}
          onChange={setNombre}
          maxLength={100}
          style={{ ...estiloInput, width: 300 }}
        />
      </div>
      <div>
        <label style={estiloEtiqueta}>Monto base (Gs., opcional)</label>
        <InputMonto
          valor={montoBase}
          onCambiar={setMontoBase}
          maxLength={15}
          placeholder="Sin precio fijo"
          className="font-data"
          style={{ ...estiloInput, width: 160 }}
        />
      </div>
      <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center' }}>
        <input
          type="checkbox"
          checked={requiereRuedas}
          onChange={(e) => setRequiereRuedas(e.target.checked)}
        />
        Se cobra por rueda (pide la cantidad de ruedas)
      </label>
      <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center' }}>
        <input
          type="checkbox"
          checked={esMantenimiento}
          onChange={(e) => setEsMantenimiento(e.target.checked)}
        />
        Requiere kilometraje
      </label>
      <MensajeError mensaje={error} />
      <div style={{ display: 'flex', gap: 'var(--space-2)', justifyContent: 'flex-end' }}>
        <button onClick={cancelar} style={estiloBotonSecundario}>
          Cancelar
        </button>
        <button onClick={() => void guardar()} disabled={guardando} style={estiloBotonPrincipal}>
          Guardar cambios
        </button>
      </div>
    </div>
  )
}

export function TiposServicioScreen(): React.JSX.Element {
  const { token, usuario } = useAuth()
  const esAdmin = usuario?.rol === 'Administrador'
  // Sin permiso no se pide nada: el servidor igual lo rechazaría.
  const tipos = useTiposServicio(esAdmin ? token : null, true)
  const [modalAbierto, setModalAbierto] = useState(false)

  if (!esAdmin) {
    return (
      <div>
        <h2 style={{ marginTop: 0 }}>Tipos de servicio</h2>
        <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
          Solo el Administrador puede gestionar los tipos de servicio.
        </p>
      </div>
    )
  }

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Tipos de servicio</h2>
      <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: -8 }}>
        Son los servicios que se pueden elegir al cargar una orden. El monto base se propone al
        cargar la orden y se puede cambiar en cada una; los cambios acá no modifican las órdenes ya
        registradas.
      </p>

      <div style={{ margin: 'var(--space-2) 0' }}>
        <button onClick={() => setModalAbierto(true)} style={estiloBotonPrincipal}>
          + Nuevo tipo de servicio
        </button>
      </div>

      {tipos.cargando || tipos.error || tipos.datos.length === 0 ? (
        // Sin tabla (cargando, error o lista vacía): el Panel se achica al
        // contenido, sin maxHeight ni scrollbar fantasma.
        <Panel>
          {tipos.cargando ? (
            <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>Cargando…</p>
          ) : tipos.error ? (
            <MensajeError mensaje={tipos.error} />
          ) : (
            <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
              Todavía no hay tipos de servicio cargados.
            </p>
          )}
        </Panel>
      ) : (
        <Panel style={{ maxHeight: ALTO_MAX_LISTADO, overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--color-text-muted)', fontSize: 13 }}>
                <th style={{ paddingBottom: 8, fontWeight: 600 }}>Nombre</th>
                <th style={{ paddingBottom: 8, fontWeight: 600 }}>Monto base</th>
                <th style={{ paddingBottom: 8, fontWeight: 600 }}>Ruedas</th>
                <th style={{ paddingBottom: 8, fontWeight: 600 }}>Requiere kilometraje</th>
                <th style={{ paddingBottom: 8, fontWeight: 600 }} />
              </tr>
            </thead>
            <tbody>
              {tipos.datos.map((t) => (
                <FilaTipo key={t.id} tipo={t} token={token} onCambio={tipos.refrescar} />
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {modalAbierto && (
        <ModalNuevoTipoServicio
          token={token}
          onCreado={tipos.refrescar}
          onCerrar={() => setModalAbierto(false)}
        />
      )}
    </div>
  )
}
