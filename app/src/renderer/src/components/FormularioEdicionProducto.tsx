// src/renderer/src/components/FormularioEdicionProducto.tsx
//
// Edición de un producto existente. Antes era `FormularioEdicion` dentro de
// StockScreen.tsx y devolvía una fila de tabla; ahora devuelve un <div> para
// mostrarse dentro de un Modal (Sprint 4, punto 2).

import { useState } from 'react'
import { categoriasApi } from '../api/categorias'
import { marcasApi } from '../api/marcas'
import { productosApi } from '../api/productos'
import { ApiClientError } from '../api/client'
import { useAuth } from '../data/AuthContext'
import type { Marca, Producto } from '../api/types'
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

export function FormularioEdicionProducto({
  producto,
  categorias,
  marcas,
  onCategoriaCreada,
  onMarcaCreada,
  onCerrar,
  onGuardado
}: {
  producto: Producto
  categorias: { id: number; nombre: string }[]
  // Recibidas del padre (StockScreen ya las carga arriba, se usan en el
  // filtro de la tabla) en vez de pedirlas de nuevo acá con
  // useMarcasSelector(): ese fetch propio arrancaba en `[]` y tardaba en
  // responder, así que la marca del producto no se veía precargada al abrir
  // el modal, aunque el valor interno (`marcaId`) sí fuera correcto.
  marcas: { id: number; nombre: string }[]
  onCategoriaCreada: () => void
  onMarcaCreada: () => void
  onCerrar: () => void
  onGuardado: () => void
}): React.JSX.Element {
  const { token } = useAuth()
  const [nombre, setNombre] = useState(producto.nombre)
  const [categoriaId, setCategoriaId] = useState<number | ''>(producto.categoriaId)
  const [marcaId, setMarcaId] = useState<number | ''>(producto.marcaId ?? '')

  // Misma lógica que tenía useMarcasSelector (ver SelectorBuscable.tsx), acá
  // porque `marcas` ahora la pasa el padre y el fetch ya no es cosa de este
  // componente.
  const crearMarca = async (nombre: string): Promise<Marca> => {
    const r = await marcasApi.crear(token ?? '', nombre)
    if (!r.ok) throw new ApiClientError(r.error.message)
    return r.data
  }
  // La API manda el precio como string ("150000.00"); se redondea porque en
  // guaraníes no hay decimales.
  const [precioBase, setPrecioBase] = useState<number | ''>(Math.round(Number(producto.precioBase)))
  const [stockMinimo, setStockMinimo] = useState<number | ''>(producto.stockMinimo ?? '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const guardar = async (): Promise<void> => {
    if (!nombre.trim() || !categoriaId) {
      setError('Nombre y categoría son obligatorios.')
      return
    }
    if (precioBase === '') {
      setError('El precio de venta es obligatorio.')
      return
    }
    setGuardando(true)
    setError(null)
    try {
      await productosApi.editar(token, producto.id, {
        nombre: nombre.trim(),
        categoriaId,
        marcaId: marcaId === '' ? null : marcaId,
        precioBase: Number(precioBase),
        stockMinimo: stockMinimo === '' ? null : stockMinimo
      })
      onGuardado()
      onCerrar()
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo guardar el producto.')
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
        <Campo label="Nombre">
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
        />
        <Campo label="Precio de venta">
          <InputMonto
            valor={precioBase}
            onCambiar={setPrecioBase}
            className="font-data"
            style={{ ...estiloInput, width: 120 }}
          />
        </Campo>
        <Campo label="Stock mínimo (opcional)">
          <input
            type="number"
            value={stockMinimo}
            onChange={(e) => setStockMinimo(e.target.value === '' ? '' : Number(e.target.value))}
            className="font-data"
            style={{ ...estiloInput, width: 90 }}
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
