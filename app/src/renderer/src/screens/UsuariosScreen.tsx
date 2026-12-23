// src/renderer/src/screens/UsuariosScreen.tsx
//
// Gestión de usuarios del sistema (A.1, sprint 6). Solo la ve el
// Administrador (ver Sidebar.tsx); el servidor valida el rol igual
// (routes/usuarios.ts). Permite crear usuarios (Empleado o Administrador),
// editar nombre/usuario de login/rol, cambiar la contraseña y eliminar —
// nunca al propio usuario logueado, y nunca al último Administrador (lo
// bloquea el servidor; ver plan-gestion-usuarios.md).
//
// Consistencia con Categorías/Marcas/Proveedores/Tipos de servicio (ajuste
// 23/12/2026): el alta se hace en un modal que se abre con un botón arriba
// ("+ Nuevo usuario"), en vez de un formulario siempre visible, y la tabla
// de "Otros usuarios" limita su alto a 12 filas visibles antes de
// scrollear (mismo cálculo que esas pantallas, ver CategoriaScreen.tsx).

import { useState } from 'react'
import type { Usuario } from '../data/AuthContext'
import { useAuth } from '../data/AuthContext'
import { useUsuarios } from '../api/hooks'
import { usuariosApi, type DatosUsuario } from '../api/usuarios'
import type { Rol } from '../components/Sidebar'
import { Modal } from '../components/Modal'
import { ModalConfirmarBaja } from '../components/ModalConfirmarBaja'
import { useNavegacionConEnter } from './useNavegacionConEnter'
import {
  Campo,
  MensajeError,
  estiloBotonPeligro,
  estiloBotonPrincipal,
  estiloBotonSecundario,
  estiloInput
} from '../components/formularioBase'

// Panel local con soporte de `style` (para el maxHeight/overflow de la
// tabla de "Otros usuarios"), igual que en CategoriaScreen.tsx,
// TiposServicioScreen.tsx, MarcaScreen.tsx y ProveedorScreen.tsx. El Panel
// de formularioBase.tsx no acepta `style`, así que cada una de esas
// pantallas define el suyo — se replica el mismo patrón acá.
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
// que CategoriaScreen.tsx/ProveedorScreen.tsx (misma estructura de tabla:
// <td> con padding: 8 y fontSize: 13).
const ALTO_THEAD = 35
const ALTO_FILA = 39
const ALTO_MAX_LISTADO = ALTO_THEAD + ALTO_FILA * 12

const estiloSelect: React.CSSProperties = { ...estiloInput, width: '100%', boxSizing: 'border-box' }

// Ejecuta una llamada y devuelve el mensaje de error, o null si salió bien.
async function mensajeDe(
  llamada: Promise<{ ok: boolean; error?: { message: string } }>
): Promise<string | null> {
  const r = await llamada
  return r.ok ? null : (r.error?.message ?? 'Ocurrió un error inesperado.')
}

function SelectorRol({
  value,
  onChange,
  disabled
}: {
  value: Rol
  onChange: (rol: Rol) => void
  disabled?: boolean
}): React.JSX.Element {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as Rol)}
      disabled={disabled}
      style={estiloSelect}
    >
      <option value="Empleado">Empleado</option>
      <option value="Administrador">Administrador</option>
    </select>
  )
}

// Contenido del alta de usuario. Se usa dentro de un Modal (ver
// ModalNuevoUsuario) — por eso no se envuelve en <Panel> acá, mismo
// criterio que FormularioAlta de CategoriaScreen.tsx.
function FormularioAlta({
  token,
  onCreado
}: {
  token: string
  onCreado: () => void
}): React.JSX.Element {
  const [nombre, setNombre] = useState('')
  const [usuarioLogin, setUsuarioLogin] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [rol, setRol] = useState<Rol>('Empleado')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const crear = async (): Promise<void> => {
    if (!nombre.trim() || !usuarioLogin.trim() || !contrasena) {
      setError('Completá nombre, usuario y contraseña.')
      return
    }
    setGuardando(true)
    setError(null)
    const err = await mensajeDe(
      usuariosApi.crear(token, {
        nombre: nombre.trim(),
        usuarioLogin: usuarioLogin.trim(),
        contrasena,
        rol
      })
    )
    setGuardando(false)
    if (err) {
      setError(err)
      return
    }
    onCreado()
  }

  const nav = useNavegacionConEnter(() => void crear())

  return (
    <div {...nav} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <Campo label="Nombre completo">
        <input
          autoFocus
          value={nombre}
          maxLength={100}
          onChange={(e) => setNombre(e.target.value)}
          style={estiloSelect}
        />
      </Campo>
      <Campo label="Usuario para iniciar sesión">
        <input
          value={usuarioLogin}
          maxLength={50}
          onChange={(e) => setUsuarioLogin(e.target.value)}
          style={estiloSelect}
        />
      </Campo>
      <Campo label="Contraseña">
        <input
          type="password"
          value={contrasena}
          maxLength={200}
          onChange={(e) => setContrasena(e.target.value)}
          style={estiloSelect}
        />
      </Campo>
      <Campo label="Rol">
        <SelectorRol value={rol} onChange={setRol} />
      </Campo>
      <MensajeError mensaje={error} />
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          marginTop: 'var(--space-2)'
        }}
      >
        <button onClick={crear} disabled={guardando} style={estiloBotonPrincipal}>
          Crear
        </button>
      </div>
    </div>
  )
}

// Modal de alta, montado solo al abrirse (igual que ModalEditarUsuario) así
// el autoFocus del input funciona. Mismo patrón que ModalNuevaCategoria.
function ModalNuevoUsuario({
  token,
  onCreado,
  onCerrar
}: {
  token: string
  onCreado: () => void
  onCerrar: () => void
}): React.JSX.Element {
  return (
    <Modal titulo="Nuevo usuario" ancho={420} onCerrar={onCerrar}>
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

// Edita nombre, usuario de login y rol. Se monta solo al abrirse (ver
// Modal.tsx), así el autoFocus funciona.
function ModalEditarUsuario({
  usuario,
  token,
  onCambio,
  onCerrar
}: {
  usuario: Usuario
  token: string
  onCambio: () => void
  onCerrar: () => void
}): React.JSX.Element {
  const [nombre, setNombre] = useState(usuario.nombre)
  const [usuarioLogin, setUsuarioLogin] = useState(usuario.usuarioLogin)
  const [rol, setRol] = useState<Rol>(usuario.rol)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { usuario: usuarioLogueado, actualizarUsuarioActual } = useAuth()
  // Un Administrador no puede bajarse su propio rol a Empleado (el servidor
  // lo rechaza igual, pero mostrar el selector habilitado para terminar en
  // error no tiene sentido): se deshabilita acá directamente.
  const esPropio = usuarioLogueado?.id === usuario.id

  const guardar = async (): Promise<void> => {
    if (!nombre.trim() || !usuarioLogin.trim()) {
      setError('El nombre y el usuario no pueden quedar vacíos.')
      return
    }
    setGuardando(true)
    setError(null)
    const datos: DatosUsuario = { nombre: nombre.trim(), usuarioLogin: usuarioLogin.trim(), rol }
    const err = await mensajeDe(usuariosApi.editar(token, usuario.id, datos))
    if (err) {
      setError(err)
      setGuardando(false)
      return
    }
    // Si se editó al propio usuario logueado, el estado de AuthContext (del
    // que lee el Sidebar) no se entera solo: hay que avisarle acá.
    if (esPropio) {
      actualizarUsuarioActual(datos)
    }
    onCambio()
    onCerrar()
  }

  const nav = useNavegacionConEnter(() => void guardar())

  return (
    <Modal titulo={`Editar usuario: ${usuario.nombre}`} ancho={420} onCerrar={onCerrar}>
      <div {...nav} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        <Campo label="Nombre completo">
          <input
            value={nombre}
            maxLength={100}
            onChange={(e) => setNombre(e.target.value)}
            style={estiloSelect}
          />
        </Campo>
        <Campo label="Usuario para iniciar sesión">
          <input
            value={usuarioLogin}
            maxLength={50}
            onChange={(e) => setUsuarioLogin(e.target.value)}
            style={estiloSelect}
          />
        </Campo>
        <Campo label="Rol">
          <SelectorRol value={rol} onChange={setRol} disabled={esPropio} />
        </Campo>
        {esPropio && (
          <p style={{ color: 'var(--color-text-muted)', fontSize: 12, margin: 0 }}>
            No podés cambiar tu propio rol de Administrador a Empleado.
          </p>
        )}
      </div>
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

// Cambia solo la contraseña (ruta separada del resto de la edición, mismo
// criterio que el backend — ver services/auth.ts).
function ModalCambiarContrasena({
  usuario,
  token,
  onCerrar
}: {
  usuario: Usuario
  token: string
  onCerrar: () => void
}): React.JSX.Element {
  const [contrasena, setContrasena] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const guardar = async (): Promise<void> => {
    if (contrasena !== confirmacion) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setGuardando(true)
    setError(null)
    const err = await mensajeDe(usuariosApi.cambiarContrasena(token, usuario.id, contrasena))
    setGuardando(false)
    if (err) {
      setError(err)
      return
    }
    onCerrar()
  }

  const nav = useNavegacionConEnter(() => void guardar())

  return (
    <Modal titulo={`Cambiar contraseña: ${usuario.nombre}`} ancho={380} onCerrar={onCerrar}>
      <div {...nav} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        <Campo label="Contraseña nueva">
          <input
            type="password"
            value={contrasena}
            maxLength={200}
            onChange={(e) => setContrasena(e.target.value)}
            style={estiloSelect}
          />
        </Campo>
        <Campo label="Confirmar contraseña">
          <input
            type="password"
            value={confirmacion}
            maxLength={200}
            onChange={(e) => setConfirmacion(e.target.value)}
            style={estiloSelect}
          />
        </Campo>
      </div>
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
          Guardar contraseña
        </button>
      </div>
    </Modal>
  )
}

function FilaUsuario({
  fila,
  token,
  onCambio
}: {
  fila: Usuario
  token: string
  onCambio: () => void
}): React.JSX.Element {
  const [editando, setEditando] = useState(false)
  const [cambiandoContrasena, setCambiandoContrasena] = useState(false)
  const [confirmandoBaja, setConfirmandoBaja] = useState(false)

  const eliminar = async (): Promise<string | null> => {
    const err = await mensajeDe(usuariosApi.eliminar(token, fila.id))
    if (!err) onCambio()
    return err
  }

  return (
    <tr style={{ borderTop: '1px solid var(--color-border)' }}>
      <td style={{ padding: 8 }}>{fila.nombre}</td>
      <td style={{ padding: 8 }}>{fila.usuarioLogin}</td>
      <td style={{ padding: 8 }}>{fila.rol}</td>
      <td style={{ padding: 8 }}>
        <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button onClick={() => setEditando(true)} style={estiloBotonSecundario}>
            Editar
          </button>
          <button onClick={() => setCambiandoContrasena(true)} style={estiloBotonSecundario}>
            Cambiar contraseña
          </button>
          {/* El propio usuario logueado ya no aparece en esta tabla (ver
              "Tu usuario" / "Otros usuarios" en UsuariosScreen), así que acá
              siempre se puede ofrecer Eliminar sin chequear nada. */}
          <button onClick={() => setConfirmandoBaja(true)} style={estiloBotonPeligro}>
            Eliminar
          </button>
        </div>
        {/* Los modales van dentro de la celda porque un <div> no puede ser
            hijo directo de <tr>. */}
        {editando && (
          <ModalEditarUsuario
            usuario={fila}
            token={token}
            onCambio={onCambio}
            onCerrar={() => setEditando(false)}
          />
        )}
        {cambiandoContrasena && (
          <ModalCambiarContrasena
            usuario={fila}
            token={token}
            onCerrar={() => setCambiandoContrasena(false)}
          />
        )}
        {confirmandoBaja && (
          <ModalConfirmarBaja
            titulo="Eliminar usuario"
            pregunta={`¿Eliminar al usuario “${fila.nombre}” (${fila.usuarioLogin})?`}
            onConfirmar={eliminar}
            onCerrar={() => setConfirmandoBaja(false)}
          />
        )}
      </td>
    </tr>
  )
}

// Panel "Tu usuario": separado de la tabla de "Otros usuarios" (punto 4).
// Solo permite Editar y Cambiar contraseña — eliminar al propio usuario
// nunca está permitido, así que ese botón directamente no se ofrece.
function PanelUsuarioPropio({
  propio,
  token,
  onCambio
}: {
  propio: Usuario
  token: string
  onCambio: () => void
}): React.JSX.Element {
  const [editando, setEditando] = useState(false)
  const [cambiandoContrasena, setCambiandoContrasena] = useState(false)

  return (
    <Panel title="Tu usuario">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 'var(--space-2)'
        }}
      >
        <div style={{ fontSize: 13 }}>
          <strong>{propio.nombre}</strong>{' '}
          <span style={{ color: 'var(--color-text-muted)' }}>
            ({propio.usuarioLogin} · {propio.rol})
          </span>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button onClick={() => setEditando(true)} style={estiloBotonSecundario}>
            Editar
          </button>
          <button onClick={() => setCambiandoContrasena(true)} style={estiloBotonSecundario}>
            Cambiar contraseña
          </button>
        </div>
      </div>
      {editando && (
        <ModalEditarUsuario
          usuario={propio}
          token={token}
          onCambio={onCambio}
          onCerrar={() => setEditando(false)}
        />
      )}
      {cambiandoContrasena && (
        <ModalCambiarContrasena
          usuario={propio}
          token={token}
          onCerrar={() => setCambiandoContrasena(false)}
        />
      )}
    </Panel>
  )
}

export function UsuariosScreen(): React.JSX.Element {
  const { token, usuario } = useAuth()
  const usuarios = useUsuarios(token)
  const [modalAbierto, setModalAbierto] = useState(false)

  if (!token) return <p>Iniciá sesión para ver los usuarios.</p>

  // Separamos al propio usuario logueado del resto (punto 4): se muestra en
  // su propio Panel arriba, no en la tabla de "Otros usuarios".
  const propio = usuarios.datos.find((u) => u.id === usuario?.id) ?? null
  const resto = usuarios.datos.filter((u) => u.id !== usuario?.id)

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Usuarios</h2>
      <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: -8 }}>
        Siempre debe quedar al menos un Administrador activo: el sistema rechaza eliminar o degradar
        al último.
      </p>

      <div style={{ margin: 'var(--space-2) 0' }}>
        <button onClick={() => setModalAbierto(true)} style={estiloBotonPrincipal}>
          + Nuevo usuario
        </button>
      </div>

      {usuarios.cargando ? (
        <Panel>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>Cargando usuarios…</p>
        </Panel>
      ) : usuarios.error ? (
        <Panel>
          <MensajeError mensaje={usuarios.error} />
        </Panel>
      ) : (
        <>
          {propio && (
            <PanelUsuarioPropio propio={propio} token={token} onCambio={usuarios.refrescar} />
          )}

          <h3
            style={{ margin: 'var(--space-3) 0 var(--space-2) 0', fontSize: 14, fontWeight: 600 }}
          >
            Otros usuarios
          </h3>
          {resto.length === 0 ? (
            // Sin tabla (lista vacía): el Panel se achica al contenido, sin
            // maxHeight ni scrollbar fantasma. Mismo criterio que
            // CategoriaScreen.tsx/ProveedorScreen.tsx.
            <Panel>
              <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
                Todavía no hay otros usuarios cargados.
              </p>
            </Panel>
          ) : (
            <Panel style={{ maxHeight: ALTO_MAX_LISTADO, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--color-text-muted)', fontSize: 12 }}>
                    <th style={{ paddingBottom: 8, fontWeight: 600 }}>Nombre</th>
                    <th style={{ paddingBottom: 8, fontWeight: 600 }}>Usuario</th>
                    <th style={{ paddingBottom: 8, fontWeight: 600 }}>Rol</th>
                    <th style={{ paddingBottom: 8, fontWeight: 600 }} />
                  </tr>
                </thead>
                <tbody>
                  {resto.map((u) => (
                    <FilaUsuario key={u.id} fila={u} token={token} onCambio={usuarios.refrescar} />
                  ))}
                </tbody>
              </table>
            </Panel>
          )}
        </>
      )}

      {modalAbierto && (
        <ModalNuevoUsuario
          token={token}
          onCreado={usuarios.refrescar}
          onCerrar={() => setModalAbierto(false)}
        />
      )}
    </div>
  )
}
