// src/renderer/src/components/FormularioVehiculo.tsx
//
// Alta rápida de un vehículo dentro de un Modal (Sprint 5, punto 4), desde la
// orden de servicio. El vehículo se guarda al confirmar el modal (no al
// registrar la orden), así un error como chapa repetida se ve acá mismo.
// Hace falta al menos la marca o la chapa (el servidor valida igual).

import { useState } from 'react'
import { vehiculosApi } from '../api/vehiculos'
import { useAuth } from '../data/AuthContext'
import type { Vehiculo } from '../api/types'
import { useNavegacionConEnter } from '../screens/useNavegacionConEnter'
import { InputLimpiable } from './InputLimpiable'
import {
  Campo,
  MensajeError,
  estiloBotonPrincipal,
  estiloBotonSecundario,
  estiloInput
} from './formularioBase'

const estiloCampo: React.CSSProperties = {
  ...estiloInput,
  padding: 'var(--space-2)',
  width: '100%',
  boxSizing: 'border-box'
}

export function FormularioVehiculo({
  clienteId,
  clienteNombre,
  onCerrar,
  onGuardado
}: {
  clienteId: number | null // dueño del vehículo nuevo (null = sin dueño)
  clienteNombre: string | null
  onCerrar: () => void
  onGuardado: (v: Vehiculo) => void
}): React.JSX.Element {
  const { token } = useAuth()
  const [marca, setMarca] = useState('')
  const [chapa, setChapa] = useState('')
  const [color, setColor] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const hayDatos = marca.trim() !== '' || chapa.trim() !== ''

  const guardar = async (): Promise<void> => {
    if (!hayDatos) {
      setError('Hace falta al menos la marca o la chapa.')
      return
    }
    setGuardando(true)
    setError(null)
    const r = await vehiculosApi.crear(token, {
      clienteId,
      marca: marca.trim(),
      chapa: chapa.trim(),
      color: color.trim()
    })
    setGuardando(false)
    if (!r.ok) {
      setError(r.error.message) // por ejemplo: chapa repetida para ese cliente
      return
    }
    onGuardado(r.data)
    onCerrar()
  }

  const nav = useNavegacionConEnter(() => {
    if (!guardando) void guardar()
  })

  return (
    // Enter no debe subir al formulario de la orden (ver FormularioCliente).
    <div
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.stopPropagation()
      }}
    >
      <div {...nav} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        <Campo label="Marca">
          <InputLimpiable
            value={marca}
            onChange={setMarca}
            placeholder="Ej. Toyota"
            maxLength={80}
            style={estiloCampo}
          />
        </Campo>
        <Campo label="Chapa">
          <InputLimpiable
            value={chapa}
            onChange={(v) => setChapa(v.toUpperCase())}
            placeholder="Ej. ABC 123"
            maxLength={30}
            className="font-data"
            style={estiloCampo}
          />
        </Campo>
        <Campo label="Color">
          <InputLimpiable
            value={color}
            onChange={setColor}
            placeholder="Ej. Rojo"
            maxLength={40}
            style={estiloCampo}
          />
        </Campo>
        <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-muted)' }}>
          Hace falta al menos la marca o la chapa. El vehículo se registra a nombre de{' '}
          {clienteNombre ?? 'nadie (queda sin dueño; se puede asignar después)'}.
        </p>
        <div style={{ display: 'flex', gap: 'var(--space-2)', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={guardar}
            disabled={guardando || !hayDatos}
            style={{ ...estiloBotonPrincipal, opacity: guardando || !hayDatos ? 0.6 : 1 }}
          >
            {guardando ? 'Guardando…' : 'Guardar vehículo'}
          </button>
          <button type="button" onClick={onCerrar} style={estiloBotonSecundario}>
            Cancelar
          </button>
        </div>
      </div>
      <MensajeError mensaje={error} />
    </div>
  )
}
