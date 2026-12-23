// src/renderer/src/screens/CategoriaScreen.tsx
//
// CRUD de Categorías (HU-01.1, ver sprint-1-backlog.md, punto 2). El
// Administrador gestiona libremente las categorías; no hay una lista fija.
// Antes de esta pantalla, el alta rápida de categoría vivía únicamente
// inline en los formularios de StockScreen (quick-add) — eso se mantiene
// como atajo para no interrumpir el registro de una compra, pero editar o
// eliminar una categoría ya creada se hace acá.
//
// Sprint 5, punto 2: editar y eliminar se hacen en modales, igual que en
// Productos (Sprint 4, punto 2). Si hay productos que usan la categoría, el
// servidor rechaza el borrado por FK y el modal muestra el mensaje.

import { useState } from 'react'
import { useCategorias } from '../api/hooks'
import { categoriasApi } from '../api/categorias'
import { ApiClientError } from '../api/client'
import { useAuth } from '../data/AuthContext'
import type { Categoria } from '../api/types'
import { Modal } from '../components/Modal'
import { ModalConfirmarBaja } from '../components/ModalConfirmarBaja'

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

// Alto aproximado de 12 filas visibles antes de scrollear. Cada <td> usa
// padding: 8 (16px total) + fontSize: 13 (line-height ~16px) = ~36px real
// por fila (con el borde superior de 1px, 37px), más el <thead> (fontSize
// 14 + paddingBottom 8 + el propio texto ≈ 30px). No es un número de
// píxeles arbitrario: corresponde a "12 filas" con el tamaño real que ya
// usa esta tabla.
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

// Contenido del alta de categoría. Se usa dentro de un Modal (ver
// ModalNuevaCategoria) — por eso no se envuelve en <Panel> acá.
function FormularioAlta({
  token,
  onCreada
}: {
  token: string | null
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
    setError(null)
    try {
      await categoriasApi.crear(nombre.trim(), token)
      setNombre('')
      onCreada()
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo crear la categoría.')
    } finally {
      setGuardando(false)
    }
  }

  return (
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
        autoFocus
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !guardando && void crear()}
        placeholder="Ej: Frenos"
        style={{ ...estiloInput, width: '100%', boxSizing: 'border-box' }}
      />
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

// Modal de alta, montado solo al abrirse (igual que ModalEditarCategoria)
// así el autoFocus del input funciona.
function ModalNuevaCategoria({
  token,
  onCreada,
  onCerrar
}: {
  token: string | null
  onCreada: () => void
  onCerrar: () => void
}): React.JSX.Element {
  return (
    <Modal titulo="Nueva categoría" ancho={460} onCerrar={onCerrar}>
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
function ModalEditarCategoria({
  categoria,
  token,
  onCambio,
  onCerrar
}: {
  categoria: Categoria
  token: string | null
  onCambio: () => void
  onCerrar: () => void
}): React.JSX.Element {
  const [nombre, setNombre] = useState(categoria.nombre)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const guardar = async (): Promise<void> => {
    if (!nombre.trim()) {
      setError('El nombre no puede quedar vacío.')
      return
    }
    setGuardando(true)
    setError(null)
    try {
      await categoriasApi.editar(categoria.id, nombre.trim(), token)
      onCambio()
      onCerrar()
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo guardar.')
      setGuardando(false)
    }
  }

  return (
    <Modal titulo={`Editar categoría: ${categoria.nombre}`} ancho={460} onCerrar={onCerrar}>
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
        autoFocus
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !guardando && void guardar()}
        style={{ ...estiloInput, width: '100%', boxSizing: 'border-box' }}
      />
      <MensajeError mensaje={error} />
      <div
        style={{
          display: 'flex',
          gap: 'var(--space-2)',
          justifyContent: 'flex-end',
          marginTop: 'var(--space-3)'
        }}
      >
        <button onClick={onCerrar} style={estiloBotonSecundario}>
          Cancelar
        </button>
        <button onClick={guardar} disabled={guardando} style={estiloBotonPrincipal}>
          Guardar cambios
        </button>
      </div>
    </Modal>
  )
}

function FilaCategoria({
  categoria,
  token,
  onCambio
}: {
  categoria: Categoria
  token: string | null
  onCambio: () => void
}): React.JSX.Element {
  const [editando, setEditando] = useState(false)
  const [confirmandoBaja, setConfirmandoBaja] = useState(false)

  // Devuelve el mensaje de error (para mostrarlo en el modal) o null si salió bien.
  const eliminar = async (): Promise<string | null> => {
    try {
      await categoriasApi.eliminar(categoria.id, token)
      onCambio()
      return null
    } catch (err) {
      return err instanceof ApiClientError ? err.message : 'No se pudo eliminar la categoría.'
    }
  }

  return (
    <tr style={{ borderTop: '1px solid var(--color-border)' }}>
      <td style={{ padding: 8 }}>{categoria.nombre}</td>
      <td style={{ padding: 8 }}>
        <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
          <button onClick={() => setEditando(true)} style={estiloBotonSecundario}>
            Editar
          </button>
          <button onClick={() => setConfirmandoBaja(true)} style={estiloBotonPeligro}>
            Eliminar
          </button>
        </div>
        {/* Los modales van dentro de la celda porque un <div> no puede ser
            hijo directo de <tr>. */}
        {editando && (
          <ModalEditarCategoria
            categoria={categoria}
            token={token}
            onCambio={onCambio}
            onCerrar={() => setEditando(false)}
          />
        )}
        {confirmandoBaja && (
          <ModalConfirmarBaja
            titulo="Eliminar categoría"
            pregunta={`¿Eliminar la categoría “${categoria.nombre}”?`}
            onConfirmar={eliminar}
            onCerrar={() => setConfirmandoBaja(false)}
          />
        )}
      </td>
    </tr>
  )
}

export function CategoriaScreen(): React.JSX.Element {
  const { token, usuario } = useAuth()
  const esAdmin = usuario?.rol === 'Administrador'
  // Segunda barrera (además de que el ítem de menú ya está oculto para
  // Empleado en Sidebar.tsx, y de que el servidor ya exige rol Administrador
  // en escritura — ver desiciones-alcance.md, sección 7.15): sin permiso no
  // se pide nada, el servidor igual lo rechazaría en caso de llegar acá por
  // otra vía (por ejemplo, un enlace directo).
  const categorias = useCategorias(esAdmin ? token : null)
  const [modalAbierto, setModalAbierto] = useState(false)

  if (!esAdmin) {
    return (
      <div>
        <h2 style={{ marginTop: 0 }}>Categorías</h2>
        <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
          Solo el Administrador puede gestionar las categorías.
        </p>
      </div>
    )
  }

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Categorías</h2>
      <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: -8 }}>
        Se usan para clasificar y filtrar productos. No hay una lista fija: el Administrador las
        define según el catálogo del taller.
      </p>

      <div style={{ margin: 'var(--space-2) 0' }}>
        <button onClick={() => setModalAbierto(true)} style={estiloBotonPrincipal}>
          + Nueva categoría
        </button>
      </div>

      {categorias.cargando || categorias.error || categorias.datos.length === 0 ? (
        // Sin tabla (cargando, error o lista vacía): el Panel se achica al
        // contenido, sin maxHeight ni scrollbar fantasma.
        <Panel>
          {categorias.cargando ? (
            <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>Cargando categorías…</p>
          ) : categorias.error ? (
            <MensajeError mensaje={categorias.error} />
          ) : (
            <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
              Todavía no hay categorías cargadas.
            </p>
          )}
        </Panel>
      ) : (
        <Panel style={{ maxHeight: ALTO_MAX_LISTADO, overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--color-text-muted)', fontSize: 12 }}>
                <th style={{ paddingBottom: 8, fontSize: 14, fontWeight: 600 }}>Nombre</th>
                <th style={{ paddingBottom: 8 }} />
              </tr>
            </thead>
            <tbody>
              {categorias.datos.map((c) => (
                <FilaCategoria
                  key={c.id}
                  categoria={c}
                  token={token}
                  onCambio={categorias.refrescar}
                />
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {modalAbierto && (
        <ModalNuevaCategoria
          token={token}
          onCreada={categorias.refrescar}
          onCerrar={() => setModalAbierto(false)}
        />
      )}
    </div>
  )
}
