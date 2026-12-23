// src/renderer/src/screens/ProveedorScreen.tsx
//
// CRUD de Proveedores (HU-14, HU-15, ver sprint-1-backlog.md, punto 3).
// Sprint 5, punto 2: editar y eliminar se hacen en modales, igual que en
// Productos (Sprint 4, punto 2). El borrado usa el mismo criterio que
// categorías: si hay compras que usan el proveedor, el servidor lo rechaza
// por violación de FK (ver routes/proveedores.ts) y el modal muestra el
// mensaje.

import { useState } from 'react'
import { useProveedores } from '../api/hooks'
import { proveedoresApi } from '../api/proveedores'
import { ApiClientError } from '../api/client'
import { useAuth } from '../data/AuthContext'
import type { Proveedor } from '../api/types'
import { Modal } from '../components/Modal'
import { FormularioEdicionProveedor } from '../components/FormularioEdicionProveedor'
import { ModalConfirmarBaja } from '../components/ModalConfirmarBaja'
import { useNavegacionConEnter } from './useNavegacionConEnter'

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
// ajustados ya en Categorías/Marcas (ver CategoriaScreen.tsx para el
// detalle del cálculo).
const ALTO_THEAD = 35
const ALTO_FILA = 39
const ALTO_MAX_LISTADO = ALTO_THEAD + ALTO_FILA * 12

const estiloInput: React.CSSProperties = {
  padding: 4,
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)'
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

const estiloBotonPeligro: React.CSSProperties = {
  ...estiloBotonSecundario,
  border: '1px solid var(--color-alert)',
  background: 'var(--color-alert-bg)',
  color: 'var(--color-alert)'
}

function MensajeError({ mensaje }: { mensaje: string | null }): React.JSX.Element | null {
  if (!mensaje) return null
  return (
    <p style={{ color: 'var(--color-alert)', fontSize: 12, margin: 'var(--space-2) 0 0 0' }}>
      {mensaje}
    </p>
  )
}

// Contenido del alta de proveedor. Se usa dentro de un Modal (ver
// ModalNuevoProveedor) — por eso no se envuelve en <Panel> acá.
function FormularioAlta({
  token,
  onCreado
}: {
  token: string | null
  onCreado: () => void
}): React.JSX.Element {
  const [nombre, setNombre] = useState('')
  const [contacto, setContacto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const crear = async (): Promise<void> => {
    if (!nombre.trim()) {
      setError('El nombre es obligatorio.')
      return
    }
    setGuardando(true)
    setError(null)
    try {
      await proveedoresApi.crear(nombre.trim(), contacto.trim() || null, token)
      setNombre('')
      setContacto('')
      onCreado()
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo crear el proveedor.')
    } finally {
      setGuardando(false)
    }
  }

  // Foco inicial en el primer campo; Enter avanza al siguiente y en el
  // último crea (mismo hook que FormularioEdicionProveedor y el resto de
  // los formularios de la app).
  const nav = useNavegacionConEnter(() => {
    if (!guardando) void crear()
  })

  return (
    <div>
      <div {...nav}>
        <div>
          <label
            style={{
              fontSize: 13,
              fontWeight: 600,
              textAlign: 'left',
              color: 'var(--color-text-muted)',
              display: 'block'
            }}
          >
            Nombre
          </label>
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej: Distribuidora Acumsa"
            style={{ ...estiloInput, width: '100%', boxSizing: 'border-box' }}
          />
        </div>
        <div style={{ marginTop: 'var(--space-2)' }}>
          <label
            style={{
              fontSize: 13,
              fontWeight: 600,
              textAlign: 'left',
              color: 'var(--color-text-muted)',
              display: 'block'
            }}
          >
            Contacto (opcional)
          </label>
          <input
            value={contacto}
            onChange={(e) => setContacto(e.target.value)}
            placeholder="Teléfono, email..."
            style={{ ...estiloInput, width: '100%', boxSizing: 'border-box' }}
          />
        </div>
      </div>
      <MensajeError mensaje={error} />
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          marginTop: 'var(--space-3)'
        }}
      >
        <button onClick={crear} disabled={guardando} style={estiloBotonPrincipal}>
          Crear
        </button>
      </div>
    </div>
  )
}

// Modal de alta, montado solo al abrirse (mismo patrón que
// ModalNuevaCategoria/ModalNuevaMarca), así el autoFocus del input funciona.
function ModalNuevoProveedor({
  token,
  onCreado,
  onCerrar
}: {
  token: string | null
  onCreado: () => void
  onCerrar: () => void
}): React.JSX.Element {
  return (
    <Modal titulo="Nuevo proveedor" ancho={460} onCerrar={onCerrar}>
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

function FilaProveedor({
  proveedor,
  token,
  onCambio
}: {
  proveedor: Proveedor
  token: string | null
  onCambio: () => void
}): React.JSX.Element {
  const [editando, setEditando] = useState(false)
  const [confirmandoBaja, setConfirmandoBaja] = useState(false)

  // Devuelve el mensaje de error (para mostrarlo en el modal) o null si salió bien.
  const eliminar = async (): Promise<string | null> => {
    try {
      await proveedoresApi.eliminar(proveedor.id, token)
      onCambio()
      return null
    } catch (err) {
      return err instanceof ApiClientError ? err.message : 'No se pudo eliminar el proveedor.'
    }
  }

  return (
    <tr style={{ borderTop: '1px solid var(--color-border)' }}>
      <td style={{ padding: 8 }}>{proveedor.nombre}</td>
      <td style={{ padding: 8, color: 'var(--color-text-muted)' }}>{proveedor.contacto ?? '—'}</td>
      <td style={{ padding: 8 }}>
        <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
          <button onClick={() => setEditando(true)} style={estiloBotonSecundario}>
            Editar
          </button>
          <button onClick={() => setConfirmandoBaja(true)} style={estiloBotonPeligro}>
            Eliminar
          </button>
        </div>
        {/* Los modales se montan solo al abrirse (ver Modal.tsx). Van dentro de
            la celda porque un <div> no puede ser hijo directo de <tr>. */}
        {editando && (
          <Modal
            titulo={`Editar proveedor: ${proveedor.nombre}`}
            ancho={560}
            onCerrar={() => setEditando(false)}
          >
            <FormularioEdicionProveedor
              proveedor={proveedor}
              onCerrar={() => setEditando(false)}
              onGuardado={onCambio}
            />
          </Modal>
        )}
        {confirmandoBaja && (
          <ModalConfirmarBaja
            titulo="Eliminar proveedor"
            pregunta={`¿Eliminar el proveedor “${proveedor.nombre}”?`}
            onConfirmar={eliminar}
            onCerrar={() => setConfirmandoBaja(false)}
          />
        )}
      </td>
    </tr>
  )
}

export function ProveedorScreen(): React.JSX.Element {
  const { token, usuario } = useAuth()
  const esAdmin = usuario?.rol === 'Administrador'
  // Segunda barrera (además de que el ítem de menú ya está oculto para
  // Empleado en Sidebar.tsx, y de que el servidor ya exige rol Administrador
  // en escritura — ver desiciones-alcance.md, sección 7.15): sin permiso no
  // se pide nada, el servidor igual lo rechazaría en caso de llegar acá por
  // otra vía (por ejemplo, un enlace directo).
  const proveedores = useProveedores(esAdmin ? token : null)
  const [modalAbierto, setModalAbierto] = useState(false)

  if (!esAdmin) {
    return (
      <div>
        <h2 style={{ marginTop: 0 }}>Proveedores</h2>
        <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
          Solo el Administrador puede gestionar los proveedores.
        </p>
      </div>
    )
  }

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Proveedores</h2>
      <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: -8 }}>
        Un mismo producto puede tener varios proveedores, sin uno preferido — se elige al registrar
        cada compra.
      </p>

      <div style={{ margin: 'var(--space-2) 0' }}>
        <button onClick={() => setModalAbierto(true)} style={estiloBotonPrincipal}>
          + Nuevo proveedor
        </button>
      </div>

      {proveedores.cargando || proveedores.error || proveedores.datos.length === 0 ? (
        // Sin tabla (cargando, error o lista vacía): el Panel se achica al
        // contenido, sin maxHeight ni scrollbar fantasma.
        <Panel>
          {proveedores.cargando ? (
            <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>Cargando proveedores…</p>
          ) : proveedores.error ? (
            <MensajeError mensaje={proveedores.error} />
          ) : (
            <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
              Todavía no hay proveedores cargados.
            </p>
          )}
        </Panel>
      ) : (
        <Panel style={{ maxHeight: ALTO_MAX_LISTADO, overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--color-text-muted)', fontSize: 12 }}>
                <th style={{ paddingBottom: 8, fontSize: 14, fontWeight: 600 }}>Nombre</th>
                <th style={{ paddingBottom: 8, fontSize: 14, fontWeight: 600 }}>Contacto</th>
                <th style={{ paddingBottom: 8 }} />
              </tr>
            </thead>
            <tbody>
              {proveedores.datos.map((p) => (
                <FilaProveedor
                  key={p.id}
                  proveedor={p}
                  token={token}
                  onCambio={proveedores.refrescar}
                />
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {modalAbierto && (
        <ModalNuevoProveedor
          token={token}
          onCreado={proveedores.refrescar}
          onCerrar={() => setModalAbierto(false)}
        />
      )}
    </div>
  )
}
