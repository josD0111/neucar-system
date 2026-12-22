// src/renderer/src/components/FormularioCliente.tsx
//
// Alta y edición de un cliente dentro de un Modal (Sprint 5, punto 4). Lo usan
// ClienteScreen (alta y edición) y OrdenServicioScreen (alta rápida mientras
// se carga una orden). Solo el nombre es obligatorio; el servidor valida todo
// igual (rol Administrador, formato de celular y RUC, cédula repetida).

import { useState } from 'react'
import { apiFetch } from '../api/client'
import { useAuth } from '../data/AuthContext'
import { useNavegacionConEnter } from '../screens/useNavegacionConEnter'
import { InputLimpiable } from './InputLimpiable'
import {
  Campo,
  MensajeError,
  estiloBotonPrincipal,
  estiloBotonSecundario,
  estiloInput
} from './formularioBase'

// Cliente tal como lo devuelve la API.
export interface ClienteGuardado {
  id: number
  nombre: string
  cedula: string | null
  celular: string | null
  ruc: string | null
  activo: boolean
}

// Campos a todo el ancho del modal y con más aire que el estilo base.
const estiloCampo: React.CSSProperties = {
  ...estiloInput,
  padding: 'var(--space-2)',
  width: '100%',
  boxSizing: 'border-box'
}

export function FormularioCliente({
  cliente,
  onCerrar,
  onGuardado
}: {
  cliente?: ClienteGuardado // sin cliente = alta; con cliente = edición
  onCerrar: () => void
  onGuardado: (c: ClienteGuardado) => void
}): React.JSX.Element {
  const { token } = useAuth()
  const [nombre, setNombre] = useState(cliente?.nombre ?? '')
  const [cedula, setCedula] = useState(cliente?.cedula ?? '')
  const [celular, setCelular] = useState(cliente?.celular ?? '')
  const [ruc, setRuc] = useState(cliente?.ruc ?? '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // POST si es alta, PUT si es edición (el PUT reemplaza los cuatro campos).
  const guardar = async (): Promise<void> => {
    if (!nombre.trim()) {
      setError('El nombre es obligatorio.')
      return
    }
    setGuardando(true)
    setError(null)
    const r = await apiFetch<ClienteGuardado>(
      cliente ? `/api/clientes/${cliente.id}` : '/api/clientes',
      { method: cliente ? 'PUT' : 'POST', body: { nombre, cedula, celular, ruc }, token }
    )
    setGuardando(false)
    if (!r.ok) {
      setError(r.error.message) // por ejemplo: cédula repetida
      return
    }
    onGuardado(r.data)
    onCerrar()
  }

  // Foco inicial en el primer campo; Enter avanza y en el último guarda.
  const nav = useNavegacionConEnter(() => {
    if (!guardando) void guardar()
  })

  return (
    // Enter no debe subir al formulario que contiene al modal (por ejemplo la
    // orden de servicio): ahí avanzaría de campo o registraría la orden. Solo
    // se frena Enter: Esc tiene que llegar al Modal para cerrarlo.
    <div
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.stopPropagation()
      }}
    >
      <div {...nav} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        <Campo label="Nombre (obligatorio)">
          <InputLimpiable value={nombre} onChange={setNombre} maxLength={150} style={estiloCampo} />
        </Campo>
        <Campo label="Cédula">
          <InputLimpiable value={cedula} onChange={setCedula} maxLength={30} style={estiloCampo} />
        </Campo>
        <Campo label="Celular">
          <InputLimpiable
            value={celular}
            // Descarta lo que no sea número, + - ( ) o espacio (también al pegar).
            onChange={(v) => setCelular(v.replace(/[^0-9+\-()\s]/g, ''))}
            inputMode="tel"
            maxLength={30}
            style={estiloCampo}
          />
        </Campo>
        <Campo label="RUC (opcional, para factura electrónica)">
          <InputLimpiable
            value={ruc}
            // Solo números, letras y guion; las letras pasan a mayúscula.
            onChange={(v) => setRuc(v.replace(/[^0-9A-Za-z-]/g, '').toUpperCase())}
            placeholder="Ej.: 80080099-0"
            maxLength={20}
            style={estiloCampo}
          />
        </Campo>
        <div style={{ display: 'flex', gap: 'var(--space-2)', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={guardar}
            disabled={guardando || !nombre.trim()}
            style={{ ...estiloBotonPrincipal, opacity: guardando || !nombre.trim() ? 0.6 : 1 }}
          >
            {guardando ? 'Guardando…' : 'Guardar'}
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
