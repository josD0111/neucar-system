// src/renderer/src/components/FormularioEdicionLote.tsx
//
// Edición de un lote de compra ya registrado. Antes vivía en StockScreen.tsx
// y devolvía una fila de tabla; ahora devuelve un <div> para mostrarse dentro
// de un Modal (Sprint 4, punto 2).

import { useState } from 'react'
import { proveedoresApi } from '../api/proveedores'
import { comprasApi } from '../api/compras'
import { ApiClientError } from '../api/client'
import { useAuth } from '../data/AuthContext'
import type { LoteDeProducto, Proveedor } from '../api/types'
import { InputMonto } from './InputMonto'
import { useNavegacionConEnter } from '../screens/useNavegacionConEnter'
import {
  Campo,
  MensajeError,
  estiloBotonPrincipal,
  estiloBotonSecundario,
  estiloInput
} from './formularioBase'
import { SelectorBuscable } from './SelectorBuscable'

export function FormularioEdicionLote({
  lote,
  proveedores,
  onProveedorCreado,
  onCerrar,
  onGuardado
}: {
  lote: LoteDeProducto
  proveedores: Proveedor[]
  onProveedorCreado: () => void
  onCerrar: () => void
  onGuardado: () => void
}): React.JSX.Element {
  const { token } = useAuth()
  const [proveedorId, setProveedorId] = useState<number | ''>(lote.proveedorId)
  const [fecha, setFecha] = useState(lote.fecha)
  const [cantidad, setCantidad] = useState(lote.cantidad)
  // La API manda el precio como string ("150000.00"); se redondea porque en
  // guaraníes no hay decimales. precioCompra puede no venir (HU-36, Sprint 4,
  // punto 9: el Empleado no lo recibe) — no debería llegar a abrir este
  // formulario en la práctica, pero si pasara, el campo queda vacío en vez
  // de mostrar NaN.
  const [precioCompra, setPrecioCompra] = useState<number | ''>(
    lote.precioCompra === undefined ? '' : Math.round(Number(lote.precioCompra))
  )
  const [garantia, setGarantia] = useState<number | ''>(lote.garantiaProveedor ?? '')
  const [factura, setFactura] = useState(lote.factura ?? '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const guardar = async (): Promise<void> => {
    if (!proveedorId) {
      setError('Elegí un proveedor.')
      return
    }
    if (cantidad <= 0) {
      setError('La cantidad debe ser mayor a 0.')
      return
    }
    if (precioCompra === '') {
      setError('El precio de compra es obligatorio.')
      return
    }
    setGuardando(true)
    setError(null)
    try {
      await comprasApi.editar(token, lote.id, {
        proveedorId,
        fecha,
        cantidad,
        precioCompra: Number(precioCompra),
        garantiaProveedor: garantia === '' ? null : garantia,
        factura: factura.trim() || null
      })
      onGuardado()
      onCerrar()
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo guardar el lote.')
    } finally {
      setGuardando(false)
    }
  }

  // Foco inicial en el primer campo y Enter para avanzar al siguiente; en el
  // último campo, Enter guarda (ver useNavegacionConEnter.ts).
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
        <SelectorBuscable
          items={proveedores}
          valor={proveedorId}
          onCambiar={setProveedorId}
          onCrear={(nombre) => proveedoresApi.crear(nombre, undefined, token)}
          onCreado={onProveedorCreado}
          etiquetaCampo="Proveedor"
          etiquetaBotonNuevo="+ Nuevo proveedor"
          maxLargoNombre={150}
          placeholderBuscar="Buscar proveedor..."
          placeholderNuevo="Nombre del proveedor"
        />
        <Campo label="Fecha">
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="font-data"
            style={estiloInput}
          />
        </Campo>
        <Campo label="Cantidad">
          <input
            type="number"
            min={1}
            value={cantidad}
            onChange={(e) => setCantidad(Number(e.target.value))}
            className="font-data"
            style={{ ...estiloInput, width: 70 }}
          />
        </Campo>
        <Campo label="Precio compra (unit.)">
          <InputMonto
            valor={precioCompra}
            onCambiar={setPrecioCompra}
            className="font-data"
            style={{ ...estiloInput, width: 120 }}
          />
        </Campo>
        <Campo label="Garantía proveedor (meses)">
          <input
            type="number"
            value={garantia}
            onChange={(e) => setGarantia(e.target.value === '' ? '' : Number(e.target.value))}
            className="font-data"
            style={{ ...estiloInput, width: 90 }}
          />
        </Campo>
        <Campo label="N° factura (opcional)">
          <input
            value={factura}
            onChange={(e) => setFactura(e.target.value)}
            style={{ ...estiloInput, width: 120 }}
          />
        </Campo>
        <button onClick={guardar} disabled={guardando} style={estiloBotonPrincipal}>
          Guardar cambios
        </button>
        <button onClick={onCerrar} style={estiloBotonSecundario}>
          Cancelar
        </button>
      </div>
      <p style={{ fontSize: 11, color: 'var(--color-text-muted)', margin: 'var(--space-2) 0 0 0' }}>
        &ldquo;Cantidad&rdquo; es la cantidad total del lote; si ya se vendió parte, el stock
        disponible se ajusta por la diferencia, no se reemplaza.
      </p>
      <MensajeError mensaje={error} />
    </div>
  )
}
