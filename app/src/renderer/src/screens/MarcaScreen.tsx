// src/renderer/src/screens/MarcaScreen.tsx
//
// CRUD de Marcas (HU-37). Solo la ve el Administrador (ver Sidebar.tsx);
// el servidor valida el rol igual (routes/marcas.ts).
//
// Sprint 5, punto 2: editar y eliminar se hacen en modales, igual que en
// Productos (Sprint 4, punto 2). Si hay productos que usan la marca, el
// servidor rechaza el borrado y el modal muestra el mensaje.

import { useState } from 'react'
import { useMarcas } from '../api/hooks'
import { marcasApi } from '../api/marcas'
import { useAuth } from '../data/AuthContext'
import type { ApiFail, ApiOk } from '../api/client'
import type { Marca } from '../api/types'
import { Modal } from '../components/Modal'
import { ModalConfirmarBaja } from '../components/ModalConfirmarBaja'

const panel: React.CSSProperties = {
  background: 'var(--color-surface)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  padding: 'var(--space-4)',
  marginBottom: 'var(--space-3)'
}

// Alto aproximado de 12 filas visibles antes de scrollear (ver mismo
// cálculo y comentario en CategoriaScreen.tsx).
const ALTO_THEAD = 35
const ALTO_FILA = 39
const ALTO_MAX_LISTADO = ALTO_THEAD + ALTO_FILA * 12
const panelListado: React.CSSProperties = {
  ...panel,
  maxHeight: ALTO_MAX_LISTADO,
  overflowY: 'auto'
}

const input: React.CSSProperties = {
  padding: 4,
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  width: 220
}
const botonPrincipal: React.CSSProperties = {
  padding: '4px 12px',
  border: 'none',
  borderRadius: 'var(--radius)',
  background: 'var(--color-accent)',
  color: 'var(--color-on-accent)',
  fontWeight: 600
}
const botonSecundario: React.CSSProperties = {
  padding: '4px 10px',
  fontSize: 12,
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)'
}
const botonPeligro: React.CSSProperties = {
  ...botonSecundario,
  border: '1px solid var(--color-alert)',
  background: 'var(--color-alert-bg)',
  color: 'var(--color-alert)'
}

// Ejecuta una llamada a la API y devuelve el mensaje de error, o null si salió bien.
async function mensajeDe(llamada: Promise<ApiOk<unknown> | ApiFail>): Promise<string | null> {
  const r = await llamada
  return r.ok ? null : r.error.message
}

function Error_({ mensaje }: { mensaje: string | null }): React.JSX.Element | null {
  if (!mensaje) return null
  return <p style={{ color: 'var(--color-alert)', fontSize: 12, margin: '4px 0 0 0' }}>{mensaje}</p>
}

// Contenido del alta de marca. Se usa dentro de un Modal (ver
// ModalNuevaMarca) — por eso no se envuelve en el estilo `panel` acá.
function FormularioAlta({
  token,
  onCreada
}: {
  token: string
  onCreada: () => void
}): React.JSX.Element {
  const [nombre, setNombre] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const crear = async (): Promise<void> => {
    if (!nombre.trim()) {
      setError('El nombre es obligatorio.')
      return
    }
    setGuardando(true)
    const err = await mensajeDe(marcasApi.crear(token, nombre.trim()))
    setGuardando(false)
    setError(err)
    if (!err) {
      setNombre('')
      onCreada()
    }
  }

  return (
    <div>
      <label
        style={{
          fontSize: 14,
          fontWeight: 600,
          color: 'var(--color-text-muted)',
          display: 'block'
        }}
      >
        Nombre
      </label>
      <input
        autoFocus
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !guardando && crear()}
        placeholder="Ej: Michelin"
        style={{ ...input, width: '100%', boxSizing: 'border-box' }}
      />
      <Error_ mensaje={error} />
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          marginTop: 'var(--space-3)'
        }}
      >
        <button onClick={crear} disabled={guardando} style={botonPrincipal}>
          Crear
        </button>
      </div>
    </div>
  )
}

// Modal de alta, montado solo al abrirse (igual que ModalEditarMarca) así
// el autoFocus del input funciona.
function ModalNuevaMarca({
  token,
  onCreada,
  onCerrar
}: {
  token: string
  onCreada: () => void
  onCerrar: () => void
}): React.JSX.Element {
  return (
    <Modal titulo="Nueva marca" ancho={460} onCerrar={onCerrar}>
      <FormularioAlta
        token={token}
        onCreada={() => {
          onCreada()
          onCerrar()
        }}
      />
    </Modal>
  )
}

// Edición del nombre dentro de un Modal. Se monta solo al abrirse (ver
// Modal.tsx), así el autoFocus funciona.
function ModalEditarMarca({
  marca,
  token,
  onCambio,
  onCerrar
}: {
  marca: Marca
  token: string
  onCambio: () => void
  onCerrar: () => void
}): React.JSX.Element {
  const [nombre, setNombre] = useState(marca.nombre)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const guardar = async (): Promise<void> => {
    if (!nombre.trim()) {
      setError('El nombre no puede quedar vacío.')
      return
    }
    setGuardando(true)
    setError(null)
    const err = await mensajeDe(marcasApi.editar(token, marca.id, nombre.trim()))
    if (err) {
      setError(err)
      setGuardando(false)
      return
    }
    onCambio()
    onCerrar()
  }

  return (
    <Modal titulo={`Editar marca: ${marca.nombre}`} ancho={460} onCerrar={onCerrar}>
      <label
        style={{
          fontSize: 14,
          fontWeight: 600,
          color: 'var(--color-text-muted)',
          display: 'block'
        }}
      >
        Nombre
      </label>
      <input
        autoFocus
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !guardando && void guardar()}
        style={{ ...input, width: '100%', boxSizing: 'border-box' }}
      />
      <Error_ mensaje={error} />
      <div
        style={{
          display: 'flex',
          gap: 'var(--space-2)',
          justifyContent: 'flex-end',
          marginTop: 'var(--space-3)'
        }}
      >
        <button onClick={onCerrar} style={botonSecundario}>
          Cancelar
        </button>
        <button onClick={guardar} disabled={guardando} style={botonPrincipal}>
          Guardar cambios
        </button>
      </div>
    </Modal>
  )
}

function FilaMarca({
  marca,
  token,
  onCambio
}: {
  marca: Marca
  token: string
  onCambio: () => void
}): React.JSX.Element {
  const [editando, setEditando] = useState(false)
  const [confirmandoBaja, setConfirmandoBaja] = useState(false)

  // Devuelve el mensaje de error (para mostrarlo en el modal) o null si salió bien.
  const eliminar = async (): Promise<string | null> => {
    const err = await mensajeDe(marcasApi.eliminar(token, marca.id))
    if (!err) onCambio()
    return err
  }

  return (
    <tr style={{ borderTop: '1px solid var(--color-border)' }}>
      <td style={{ padding: 8 }}>{marca.nombre}</td>
      <td style={{ padding: 8 }}>
        <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
          <button onClick={() => setEditando(true)} style={botonSecundario}>
            Editar
          </button>
          <button onClick={() => setConfirmandoBaja(true)} style={botonPeligro}>
            Eliminar
          </button>
        </div>
        {/* Los modales van dentro de la celda porque un <div> no puede ser
            hijo directo de <tr>. */}
        {editando && (
          <ModalEditarMarca
            marca={marca}
            token={token}
            onCambio={onCambio}
            onCerrar={() => setEditando(false)}
          />
        )}
        {confirmandoBaja && (
          <ModalConfirmarBaja
            titulo="Eliminar marca"
            pregunta={`¿Eliminar la marca “${marca.nombre}”?`}
            onConfirmar={eliminar}
            onCerrar={() => setConfirmandoBaja(false)}
          />
        )}
      </td>
    </tr>
  )
}

export function MarcaScreen(): React.JSX.Element {
  const { token } = useAuth()
  const marcas = useMarcas(token)
  const [modalAbierto, setModalAbierto] = useState(false)

  if (!token) return <p>Iniciá sesión para ver las marcas.</p>

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Marcas</h2>
      <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: -8 }}>
        Se usan para clasificar y filtrar productos (ej. Michelin, Bosch). La marca de un producto
        es opcional.
      </p>

      <div style={{ margin: 'var(--space-2) 0' }}>
        <button onClick={() => setModalAbierto(true)} style={botonPrincipal}>
          + Nueva marca
        </button>
      </div>

      {marcas.cargando || marcas.error || marcas.datos.length === 0 ? (
        // Sin tabla (cargando, error o lista vacía): el panel se achica al
        // contenido, sin maxHeight ni scrollbar fantasma.
        <div style={panel}>
          {marcas.cargando ? (
            <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>Cargando marcas…</p>
          ) : marcas.error ? (
            <Error_ mensaje={marcas.error} />
          ) : (
            <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
              Todavía no hay marcas cargadas.
            </p>
          )}
        </div>
      ) : (
        <div style={panelListado}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--color-text-muted)', fontSize: 12 }}>
                <th style={{ paddingBottom: 8, fontSize: 14, fontWeight: 600 }}>Nombre</th>
                <th style={{ paddingBottom: 8 }} />
              </tr>
            </thead>
            <tbody>
              {marcas.datos.map((m) => (
                <FilaMarca key={m.id} marca={m} token={token} onCambio={marcas.refrescar} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalAbierto && (
        <ModalNuevaMarca
          token={token}
          onCreada={marcas.refrescar}
          onCerrar={() => setModalAbierto(false)}
        />
      )}
    </div>
  )
}
