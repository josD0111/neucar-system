// src/renderer/src/components/FormularioCompra.tsx
//
// Alta de un lote de compra sobre un producto existente. Movido desde
// StockScreen.tsx (Sprint 4, punto 2): ya no devuelve una fila de tabla
// (<tr><td>) sino un <div>, así sirve en cualquier contenedor. Hoy lo usa
// solo CompraScreen: el alta de compras vive únicamente ahí.

import { useState } from 'react'
import { proveedoresApi } from '../api/proveedores'
import { comprasApi } from '../api/compras'
import { ApiClientError } from '../api/client'
import { useAuth } from '../data/AuthContext'
import type { Compra, Proveedor } from '../api/types'
import { useNavegacionConEnter } from '../screens/useNavegacionConEnter'
import { InputMonto } from './InputMonto'
import {
  Campo,
  MensajeError,
  estiloBotonPrincipal,
  estiloBotonSecundario,
  estiloInput
} from './formularioBase'
import { SelectorBuscable } from './SelectorBuscable'

export function FormularioCompra({
  productoId,
  proveedores,
  onProveedorCreado,
  onCerrar,
  onGuardado
}: {
  productoId: number
  proveedores: Proveedor[]
  onProveedorCreado: () => void
  onCerrar: () => void
  // Devuelve el lote recién creado (CompraScreen arma con esto el modal de
  // éxito, sumando el nombre del producto y de la marca, que acá no se
  // conocen — este formulario solo recibe `productoId`).
  onGuardado: (compra: Compra) => void
}): React.JSX.Element {
  const { token } = useAuth()
  const [proveedorId, setProveedorId] = useState<number | ''>('')
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10))
  const [cantidad, setCantidad] = useState<number | ''>('')
  const [precioCompra, setPrecioCompra] = useState<number | ''>('')
  const [garantia, setGarantia] = useState<number | ''>('')
  const [factura, setFactura] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const guardar = async (): Promise<void> => {
    if (!proveedorId) {
      setError('Elegí un proveedor.')
      return
    }
    if (cantidad === '' || cantidad <= 0) {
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
      const compra = await comprasApi.registrar(token, {
        productoId,
        proveedorId,
        fecha,
        cantidad,
        precioCompra: Number(precioCompra),
        garantiaProveedor: garantia === '' ? null : garantia,
        factura: factura.trim() || null
      })
      onGuardado(compra)
      onCerrar()
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo registrar la compra.')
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
            placeholder="1"
            onChange={(e) => setCantidad(e.target.value === '' ? '' : Number(e.target.value))}
            className="font-data"
            style={{ ...estiloInput, width: 70 }}
          />
        </Campo>
        <Campo label="Precio compra (unit.)">
          <InputMonto
            valor={precioCompra}
            onCambiar={setPrecioCompra}
            placeholder="0"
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
          Guardar lote
        </button>
        <button onClick={onCerrar} style={estiloBotonSecundario}>
          Cancelar
        </button>
      </div>
      <MensajeError mensaje={error} />
    </div>
  )
}
