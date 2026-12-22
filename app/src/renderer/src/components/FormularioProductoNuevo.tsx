// src/renderer/src/components/FormularioProductoNuevo.tsx
//
// Alta de producto nuevo, siempre junto a su primera compra. Movido desde
// StockScreen.tsx (Sprint 4, punto 2). Lo usan CompraScreen (inline, dentro
// de un Panel) y StockScreen (en un Modal: `enModal` evita el Panel, porque
// el Modal ya trae su marco y su título).
//
// Orden deliberado (ajustado el 20/10/2026 a pedido del dueño): primero lo
// mínimo para identificar el producto (nombre, categoría, marca), después los
// datos del lote que se compra ahora, y al final el precio de venta y el
// stock mínimo, que son decisiones de catálogo más que de esta compra.

import { useState } from 'react'
import { categoriasApi } from '../api/categorias'
import { marcasApi } from '../api/marcas'
import { proveedoresApi } from '../api/proveedores'
import { comprasApi } from '../api/compras'
import { ApiClientError } from '../api/client'
import { useAuth } from '../data/AuthContext'
import type { Compra, Marca, Proveedor } from '../api/types'
import { useNavegacionConEnter } from '../screens/useNavegacionConEnter'
import { InputMonto } from './InputMonto'
import {
  Campo,
  MensajeError,
  Panel,
  estiloBotonPrincipal,
  estiloBotonSecundario,
  estiloInput
} from './formularioBase'
import { SelectorBuscable } from './SelectorBuscable'

export function FormularioProductoNuevo({
  categorias,
  marcas,
  proveedores,
  onCategoriaCreada,
  onMarcaCreada,
  onProveedorCreado,
  onCerrar,
  onGuardado,
  enModal = false
}: {
  categorias: { id: number; nombre: string }[]
  // Recibidas del padre (StockScreen/CompraScreen ya las cargan arriba) en
  // vez de pedirlas de nuevo acá con useMarcasSelector(): acá no había bug
  // visible (marcaId arranca vacío en un alta), pero igual duplicaba el
  // fetch en cada apertura del formulario — se saca por consistencia con el
  // mismo arreglo en FormularioEdicionProducto.tsx.
  marcas: { id: number; nombre: string }[]
  proveedores: Proveedor[]
  onCategoriaCreada: () => void
  onMarcaCreada: () => void
  onProveedorCreado: () => void
  onCerrar: () => void
  // Devuelve el lote recién creado junto con el nombre del producto y de la
  // marca elegidos en este mismo formulario: CompraScreen no los conoce de
  // otra forma, porque acá es donde se da de alta el producto (a diferencia
  // de FormularioCompra, que compra sobre un producto ya existente).
  onGuardado: (compra: Compra, productoNombre: string, marcaNombre: string | null) => void
  enModal?: boolean
}): React.JSX.Element {
  const { token } = useAuth()
  const [nombre, setNombre] = useState('')
  const [categoriaId, setCategoriaId] = useState<number | ''>('')
  const [marcaId, setMarcaId] = useState<number | ''>('')

  const crearMarca = async (nombre: string): Promise<Marca> => {
    const r = await marcasApi.crear(token ?? '', nombre)
    if (!r.ok) throw new ApiClientError(r.error.message)
    return r.data
  }
  const [proveedorId, setProveedorId] = useState<number | ''>('')
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10))
  const [cantidad, setCantidad] = useState<number | ''>('')
  const [precioCompra, setPrecioCompra] = useState<number | ''>('')
  const [garantia, setGarantia] = useState<number | ''>('')
  const [factura, setFactura] = useState('')
  const [precioBase, setPrecioBase] = useState<number | ''>('')
  const [stockMinimo, setStockMinimo] = useState<number | ''>('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const guardar = async (): Promise<void> => {
    if (!nombre.trim() || !categoriaId) {
      setError('Nombre y categoría del producto son obligatorios.')
      return
    }
    if (!proveedorId) {
      setError('Elegí un proveedor para el primer lote.')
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
    if (precioBase === '') {
      setError('El precio de venta es obligatorio.')
      return
    }
    setGuardando(true)
    setError(null)
    try {
      const compra = await comprasApi.registrar(token, {
        productoNuevo: {
          nombre: nombre.trim(),
          categoriaId,
          marcaId: marcaId || null,
          precioBase,
          stockMinimo: stockMinimo === '' ? null : stockMinimo
        },
        proveedorId,
        fecha,
        cantidad,
        precioCompra: Number(precioCompra),
        garantiaProveedor: garantia === '' ? null : garantia,
        factura: factura.trim() || null
      })
      const marcaNombre = marcaId ? (marcas.find((m) => m.id === marcaId)?.nombre ?? null) : null
      onGuardado(compra, nombre.trim(), marcaNombre)
      onCerrar()
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo registrar el producto.')
    } finally {
      setGuardando(false)
    }
  }

  // Foco inicial en "Nombre del producto" y Enter para avanzar al campo
  // siguiente; en el último campo, Enter guarda.
  const nav = useNavegacionConEnter(() => {
    if (!guardando) void guardar()
  })

  const separador: React.CSSProperties = {
    borderTop: '1px dashed var(--color-border)',
    margin: 'var(--space-3) 0',
    paddingTop: 'var(--space-3)'
  }
  const filaCampos: React.CSSProperties = {
    display: 'flex',
    gap: 'var(--space-2)',
    alignItems: 'flex-end',
    flexWrap: 'wrap'
  }
  const subtitulo: React.CSSProperties = {
    fontSize: 14,
    color: 'var(--color-text-muted)',
    margin: '0 0 var(--space-2) 0'
  }
  // Mismo tamaño para todas las etiquetas de campo de este formulario (antes
  // 11px, el valor por defecto de Campo). Se pasa explícito en cada <Campo>
  // / SelectorBuscable en vez de tocar el default del componente, que es
  // compartido por el resto de los formularios del sistema.
  const estiloEtiquetaCampo: React.CSSProperties = { fontSize: 13 }

  const contenido = (
    <div {...nav}>
      <div style={filaCampos}>
        <Campo label="Nombre del producto" estiloEtiqueta={estiloEtiquetaCampo}>
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            style={{ ...estiloInput, width: 200 }}
          />
        </Campo>
        <SelectorBuscable
          items={categorias}
          valor={categoriaId}
          onCambiar={setCategoriaId}
          onCrear={(nombre) => categoriasApi.crear(nombre, token)}
          onCreado={onCategoriaCreada}
          etiquetaCampo="Categoría"
          etiquetaBotonNuevo="+ Nueva categoría"
          maxLargoNombre={80}
          placeholderBuscar="Buscar categoría..."
          placeholderNuevo="Nombre de la categoría"
          estiloEtiquetaCampo={estiloEtiquetaCampo}
        />
        <SelectorBuscable
          items={marcas}
          valor={marcaId}
          onCambiar={setMarcaId}
          onCrear={crearMarca}
          onCreado={onMarcaCreada}
          etiquetaCampo="Marca (opcional)"
          etiquetaBotonNuevo="+ Nueva marca"
          tituloAlta="Nueva marca"
          placeholderBuscar="Buscar marca..."
          placeholderNuevo="Nombre de la marca"
          estiloEtiquetaCampo={estiloEtiquetaCampo}
        />
      </div>

      <div style={separador}>
        <p style={subtitulo}>Datos del primer lote de compra</p>
        <div style={filaCampos}>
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
            estiloEtiquetaCampo={estiloEtiquetaCampo}
          />
          <Campo label="Fecha" estiloEtiqueta={estiloEtiquetaCampo}>
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="font-data"
              style={estiloInput}
            />
          </Campo>
          <Campo label="Cantidad" estiloEtiqueta={estiloEtiquetaCampo}>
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
          <Campo label="Precio compra (unit.)" estiloEtiqueta={estiloEtiquetaCampo}>
            <InputMonto
              valor={precioCompra}
              onCambiar={setPrecioCompra}
              placeholder="0"
              className="font-data"
              style={{ ...estiloInput, width: 120 }}
            />
          </Campo>
          <Campo label="Garantía proveedor (meses)" estiloEtiqueta={estiloEtiquetaCampo}>
            <input
              type="number"
              value={garantia}
              onChange={(e) => setGarantia(e.target.value === '' ? '' : Number(e.target.value))}
              className="font-data"
              style={{ ...estiloInput, width: 90 }}
            />
          </Campo>
          <Campo label="N° factura (opcional)" estiloEtiqueta={estiloEtiquetaCampo}>
            <input
              value={factura}
              onChange={(e) => setFactura(e.target.value)}
              style={{ ...estiloInput, width: 120 }}
            />
          </Campo>
        </div>
      </div>

      <div style={separador}>
        <p style={subtitulo}>Precio de venta y stock</p>
        <div style={filaCampos}>
          <Campo label="Precio de venta" estiloEtiqueta={estiloEtiquetaCampo}>
            <InputMonto
              valor={precioBase}
              onCambiar={setPrecioBase}
              placeholder="0"
              className="font-data"
              style={{ ...estiloInput, width: 120 }}
            />
          </Campo>
          <Campo label="Stock mínimo (opcional)" estiloEtiqueta={estiloEtiquetaCampo}>
            <input
              type="number"
              value={stockMinimo}
              onChange={(e) => setStockMinimo(e.target.value === '' ? '' : Number(e.target.value))}
              className="font-data"
              style={{ ...estiloInput, width: 90 }}
            />
          </Campo>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
        <button onClick={guardar} disabled={guardando} style={estiloBotonPrincipal}>
          Guardar producto y lote
        </button>
        <button onClick={onCerrar} style={estiloBotonSecundario}>
          Cancelar
        </button>
      </div>
      <MensajeError mensaje={error} />
    </div>
  )

  if (enModal) return contenido
  return <Panel title="Nuevo producto (con su primer lote de compra)">{contenido}</Panel>
}
