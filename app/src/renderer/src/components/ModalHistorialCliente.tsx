// src/renderer/src/components/ModalHistorialCliente.tsx
//
// Segundo modal (Sprint 5.2, punto 6.5), apilado sobre el modal de ficha de
// ClienteScreen.tsx (punto 6.3): historial COMPLETO de órdenes de servicio
// del cliente, con filtros de fecha (desde/hasta) que hasta ahora no existían
// en esta vía. El modal de ficha solo deja un botón "Ver historial del
// cliente" que abre esto.
//
// Reutiliza HistorialOrdenes tal cual (mismo componente que antes se mostraba
// siempre expandido, inline, dentro de la ficha) — el filtro de fecha vive
// acá, no en HistorialOrdenes, para no tocar sus otros usos (VehiculoScreen,
// por chapa).
//
// Decisión tomada en el análisis previo (ver plan-punto6-clientes-sprint05.2.md):
// se usa el endpoint SIMPLE (`GET /api/ordenes-servicio`, sin paginar, tope
// 100), extendido con fechaDesde/fechaHasta reutilizando la misma lógica de
// fecha local que ya tenía `/historial` — no el historial paginado por días
// (pensado para todo el taller, no para un solo cliente).
//
// El apilamiento de Modal sobre Modal (Esc cierra solo el de más arriba, ver
// Modal.tsx) ya está resuelto de forma general: este es el primer caso real
// que lo usa.

import { useState } from 'react'
import { Modal } from './Modal'
import { HistorialOrdenes } from './HistorialOrdenes'

interface Props {
  clienteId: number
  clienteNombre: string
  onCerrar: () => void
}

const estiloInput: React.CSSProperties = {
  padding: 'var(--space-2)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)'
}

const estiloBotonLimpiar: React.CSSProperties = {
  border: 'none',
  background: 'none',
  color: 'var(--color-text-muted)',
  cursor: 'pointer',
  fontSize: 13,
  textDecoration: 'underline',
  padding: 0
}

export function ModalHistorialCliente({
  clienteId,
  clienteNombre,
  onCerrar
}: Props): React.JSX.Element {
  // Fechas en texto, tal como las entrega <input type="date"> ('' = sin filtrar).
  // Se pasan a HistorialOrdenes como undefined cuando están vacías (ver abajo),
  // no como '', para no mandarlas en la query string (api/ordenesServicio.ts
  // ya descarta valores falsy, pero mejor no depender de eso acá).
  const [fechaDesde, setFechaDesde] = useState('')
  const [fechaHasta, setFechaHasta] = useState('')
  const hayFiltros = fechaDesde !== '' || fechaHasta !== ''

  return (
    <Modal titulo={`Historial de servicios — ${clienteNombre}`} onCerrar={onCerrar} ancho={760}>
      <div
        style={{
          display: 'flex',
          gap: 'var(--space-3)',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
          marginBottom: 'var(--space-3)'
        }}
      >
        <label
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            fontSize: 13,
            color: 'var(--color-text)'
          }}
        >
          Desde
          <input
            type="date"
            value={fechaDesde}
            max={fechaHasta || undefined}
            onChange={(e) => setFechaDesde(e.target.value)}
            style={estiloInput}
          />
        </label>
        <label
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            fontSize: 13,
            color: 'var(--color-text)'
          }}
        >
          Hasta
          <input
            type="date"
            value={fechaHasta}
            min={fechaDesde || undefined}
            onChange={(e) => setFechaHasta(e.target.value)}
            style={estiloInput}
          />
        </label>
        {hayFiltros && (
          <button
            type="button"
            onClick={() => {
              setFechaDesde('')
              setFechaHasta('')
            }}
            style={estiloBotonLimpiar}
          >
            Limpiar filtros
          </button>
        )}
      </div>

      <HistorialOrdenes
        clienteId={clienteId}
        fechaDesde={fechaDesde || undefined}
        fechaHasta={fechaHasta || undefined}
      />
    </Modal>
  )
}
