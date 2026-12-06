// src/renderer/src/components/FormularioEdicionProducto.tsx
//
// Edición de un producto existente. Antes era `FormularioEdicion` dentro de
// StockScreen.tsx y devolvía una fila de tabla; ahora devuelve un <div> para
// mostrarse dentro de un Modal (Sprint 4, punto 2).

import { useState } from 'react'
import { categoriasApi } from '../api/categorias'
import { productosApi } from '../api/productos'
import { ApiClientError } from '../api/client'
import { useAuth } from '../data/AuthContext'
import type { Producto } from '../api/types'
import { InputMonto } from './InputMonto'
import { useNavegacionConEnter } from '../screens/useNavegacionConEnter'
import {
  Campo,
  MensajeError,
  estiloBotonPrincipal,
  estiloBotonSecundario,
  estiloInput
} from './formularioBase'
import { SelectorBuscable, useMarcasSelector } from './SelectorBuscable'

export function FormularioEdicionProducto({
  producto,
  categorias,
  onCategoriaCreada,
  onCerrar,
  onGuardado
}: {
  producto: Producto
  categorias: { id: number; nombre: string }[]
  onCategoriaCreada: () => void
  onCerrar: () => void
  onGuardado: () => void
}): React.JSX.Element {
  const { token } = useAuth()
  const [nombre, setNombre] = useState(producto.nombre)
  const [categoriaId, setCategoriaId] = useState<number | ''>(producto.categoriaId)
  const [marcaId, setMarcaId] = useState<number | ''>(producto.marcaId ?? '')
  const { marcas, crearMarca } = useMarcasSelector()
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
      setError('El precio base es obligatorio.')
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
          items={marcas.datos}
          valor={marcaId}
          onCambiar={setMarcaId}
          onCrear={crearMarca}
          onCreado={marcas.refrescar}
          etiquetaCampo="Marca (opcional)"
          etiquetaBotonNuevo="+ Nueva marca"
          tituloAlta="Nueva marca"
          placeholderBuscar="Buscar marca..."
          placeholderNuevo="Nombre de la marca"
        />
        <Campo label="Precio base">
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