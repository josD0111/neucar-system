// src/renderer/src/components/FormularioEdicionProveedor.tsx
//
// Edición de un proveedor dentro de un Modal (Sprint 5, punto 2), mismo
// patrón que FormularioEdicionProducto (Sprint 4, punto 2).

import { useState } from 'react'
import { proveedoresApi } from '../api/proveedores'
import { ApiClientError } from '../api/client'
import { useAuth } from '../data/AuthContext'
import type { Proveedor } from '../api/types'
import { useNavegacionConEnter } from '../screens/useNavegacionConEnter'
import {
  Campo,
  MensajeError,
  estiloBotonPrincipal,
  estiloBotonSecundario,
  estiloInput
} from './formularioBase'

export function FormularioEdicionProveedor({
  proveedor,
  onCerrar,
  onGuardado
}: {
  proveedor: Proveedor
  onCerrar: () => void
  onGuardado: () => void
}): React.JSX.Element {
  const { token } = useAuth()
  const [nombre, setNombre] = useState(proveedor.nombre)
  const [contacto, setContacto] = useState(proveedor.contacto ?? '')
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
      await proveedoresApi.editar(
        proveedor.id,
        { nombre: nombre.trim(), contacto: contacto.trim() || null },
        token
      )
      onGuardado()
      onCerrar()
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo guardar.')
    } finally {
      setGuardando(false)
    }
  }

  // Foco inicial en el primer campo; Enter avanza y en el último guarda.
  const nav = useNavegacionConEnter(() => {
    if (!guardando) void guardar()
  })

  return (
    <div>
      <div
        {...nav}
        style={{
          display: 'flex',
          gap: 'var(--space-2)',
          alignItems: 'flex-end',
          flexWrap: 'wrap'
        }}
      >
        <Campo label="Nombre" estiloEtiqueta={{ fontSize: 14, fontWeight: 600 }}>
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            style={{ ...estiloInput, width: 220 }}
          />
        </Campo>
        <Campo label="Contacto (opcional)" estiloEtiqueta={{ fontSize: 14, fontWeight: 600 }}>
          <input
            value={contacto}
            onChange={(e) => setContacto(e.target.value)}
            placeholder="Teléfono, email..."
            style={{ ...estiloInput, width: 200 }}
          />
        </Campo>
        <button onClick={guardar} disabled={guardando} style={estiloBotonPrincipal}>
          Guardar cambios
        </button>
        <button onClick={onCerrar} style={estiloBotonSecundario}>
          Cancelar
        </button>
      </div>
      <MensajeError mensaje={error} />
    </div>
  )
}
