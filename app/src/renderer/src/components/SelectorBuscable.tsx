// src/renderer/src/components/SelectorBuscable.tsx
//
// Combobox con buscador y alta rápida (categoría / proveedor / marca), movido
// desde StockScreen.tsx (Sprint 4, punto 2) sin cambios de lógica, salvo el
// Esc (ver manejarTeclado).
//
// La lista es un <ul> propio con `position: absolute` dentro de un contenedor
// `position: relative`, en vez de <input list> + <datalist>: el datalist lo
// dibuja el navegador anclado a la pantalla (queda flotando si se scrollea) y
// no deja controlar su alto. Al abrir se muestran todas las opciones; al
// tipear se filtra por coincidencia parcial sin distinguir mayúsculas.
// Flechas + Enter/clic para elegir. `useId()` evita que dos selectores
// abiertos a la vez choquen por el mismo id de lista.

import { useEffect, useId, useRef, useState } from 'react'
import { useMarcas } from '../api/hooks'
import { marcasApi } from '../api/marcas'
import { useAuth } from '../data/AuthContext'
import { ApiClientError } from '../api/client'
import type { Marca } from '../api/types'
import {
  Campo,
  MensajeError,
  estiloBotonPrincipal,
  estiloBotonSecundario,
  estiloInput
} from './formularioBase'
import { Modal } from './Modal'

// Marcas para el selector de los formularios (HU-37), con alta rápida. Las
// marcas exigen sesión (apiFetch): si falla, se lanza ApiClientError para que
// SelectorBuscable muestre el mensaje (un Empleado recibe 403 al crear).
export function useMarcasSelector() {
  const { token } = useAuth()
  const marcas = useMarcas(token)
  const crearMarca = async (nombre: string): Promise<Marca> => {
    const r = await marcasApi.crear(token ?? '', nombre)
    if (!r.ok) throw new ApiClientError(r.error.message)
    return r.data
  }
  return { marcas, crearMarca }
}

const ALTO_MAXIMO_LISTA = 220

interface ItemConNombre {
  id: number
  nombre: string
}

export function SelectorBuscable<T extends ItemConNombre>({
  items,
  valor,
  onCambiar,
  onCrear,
  onCreado,
  etiquetaCampo,
  etiquetaBotonNuevo,
  placeholderBuscar,
  placeholderNuevo,
  tituloAlta,
  maxLargoNombre
}: {
  items: T[]
  valor: number | ''
  onCambiar: (id: number | '') => void
  onCrear: (nombre: string) => Promise<T>
  onCreado: () => void
  etiquetaCampo: string
  etiquetaBotonNuevo: string
  placeholderBuscar: string
  placeholderNuevo: string
  // Título del modal de alta; si no se pasa, sale del texto del botón.
  tituloAlta?: string
  // Largo máximo del nombre nuevo (el servidor también lo valida).
  maxLargoNombre?: number
}) {
  const listboxId = useId()
  const contenedorRef = useRef<HTMLDivElement>(null)
  // Para devolver el foco al selector al cerrar el modal de alta.
  const inputRef = useRef<HTMLInputElement>(null)
  // Evita que ese foco programático abra la lista desplegable.
  const omitirAperturaAlEnfocar = useRef(false)

  const [alta, setAlta] = useState(false)
  const [nombreNuevo, setNombreNuevo] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const seleccionado = items.find((i) => i.id === valor) ?? null
  const [texto, setTexto] = useState(seleccionado?.nombre ?? '')
  const [abierto, setAbierto] = useState(false)
  const [tecleando, setTecleando] = useState(false)
  const [indiceActivo, setIndiceActivo] = useState(0)

  // Último valor que ESTE selector le pidió al padre a través de
  // `onCambiar`. El efecto de sincronización de abajo lo usa para distinguir
  // un cambio de `valor` originado acá (no hay que pisar `texto`: el usuario
  // puede estar escribiendo) de uno que vino de afuera (ej. se reseteó el
  // formulario).
  const ultimoValorPropio = useRef(valor)

  const notificarCambio = (nuevoValor: number | ''): void => {
    ultimoValorPropio.current = nuevoValor
    onCambiar(nuevoValor)
  }

  // Si `valor` cambia desde afuera, el texto visible se vuelve a sincronizar.
  // Si el cambio lo originamos nosotros, se ignora (bug anterior: "escribo
  // algo después de seleccionar y se borra todo").
  useEffect(() => {
    if (ultimoValorPropio.current === valor) return
    ultimoValorPropio.current = valor
    setTexto(seleccionado?.nombre ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor])

  // Cierra la lista al hacer clic fuera del selector.
  useEffect(() => {
    if (!abierto) return
    const manejarClicFuera = (e: MouseEvent): void => {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target as Node)) {
        setAbierto(false)
      }
    }
    document.addEventListener('mousedown', manejarClicFuera)
    return () => document.removeEventListener('mousedown', manejarClicFuera)
  }, [abierto])

  const filtrados =
    tecleando && texto.trim()
      ? items.filter((i) => i.nombre.toLowerCase().includes(texto.trim().toLowerCase()))
      : items

  const abrir = (): void => {
    setAbierto(true)
    setTecleando(false)
    setIndiceActivo(0)
  }

  const elegir = (item: T): void => {
    notificarCambio(item.id)
    setTexto(item.nombre)
    setAbierto(false)
    setTecleando(false)
  }

  // Quita la selección actual y deja el campo listo para elegir de nuevo.
  // onMouseDown (no onClick) + preventDefault: evita que el input pierda el
  // foco antes de procesar el clic.
  const limpiar = (e: React.MouseEvent): void => {
    e.preventDefault()
    setTexto('')
    setTecleando(false)
    notificarCambio('')
    setAbierto(true)
    setIndiceActivo(0)
  }

  const manejarCambioTexto = (nuevoTexto: string): void => {
    setTexto(nuevoTexto)
    setTecleando(true)
    setAbierto(true)
    setIndiceActivo(0)
    // Si lo tipeado coincide exacto con una opción (ej. se pegó el nombre
    // completo), se toma como seleccionada; si no, se limpia la selección
    // hasta que el usuario elija de la lista o salga del campo.
    const exacto = items.find((i) => i.nombre.toLowerCase() === nuevoTexto.trim().toLowerCase())
    notificarCambio(exacto ? exacto.id : '')
  }

  const manejarBlur = (): void => {
    // El cierre se retrasa un instante para que un clic sobre una opción
    // (onMouseDown) ya haya sido procesado antes de descartarla.
    window.setTimeout(() => {
      setAbierto(false)
      const encontrado = items.find((i) => i.nombre.toLowerCase() === texto.trim().toLowerCase())
      setTexto(encontrado ? encontrado.nombre : '')
      if (!encontrado) notificarCambio('')
    }, 150)
  }

  const manejarTeclado = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    // Esc con la lista abierta: cierra SOLO la lista. stopPropagation evita
    // que el Modal que contiene al selector también se cierre. Va antes del
    // chequeo de "sin resultados" para que Esc funcione también en ese caso.
    if (e.key === 'Escape' && abierto) {
      e.stopPropagation()
      setAbierto(false)
      setTexto(seleccionado?.nombre ?? '')
      return
    }
    if (!abierto && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      abrir()
      return
    }
    if (!abierto || filtrados.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setIndiceActivo((i) => Math.min(i + 1, filtrados.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setIndiceActivo((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const item = filtrados[indiceActivo]
      if (item) elegir(item)
    }
  }

  // Para comparar nombres: Unicode NFC, espacios repetidos colapsados y sin
  // distinguir mayúsculas de minúsculas ("Pirelli" = "pirelli").
  const limpiarNombre = (t: string): string => t.normalize('NFC').trim().replace(/\s+/g, ' ')
  const claveNombre = (t: string): string => limpiarNombre(t).toLowerCase()

  // Abre el modal de alta. Si lo tipeado en el buscador no coincidía con
  // ninguna opción, se lo pasa como nombre inicial para no escribirlo de nuevo.
  const abrirAlta = (): void => {
    setNombreNuevo(seleccionado ? '' : texto.trim())
    setError(null)
    setAlta(true)
  }

  // Cierra el modal y devuelve el foco al selector (sin abrir la lista), así
  // el Enter del formulario de afuera sigue avanzando de campo.
  const cerrarAlta = (): void => {
    setAlta(false)
    setError(null)
    omitirAperturaAlEnfocar.current = true
    window.setTimeout(() => {
      inputRef.current?.focus()
      omitirAperturaAlEnfocar.current = false
    }, 0)
  }

  const crear = async (): Promise<void> => {
    // Mismas reglas que el servidor (que es quien decide): nombre no vacío,
    // sin pasarse del largo de la columna y sin repetir uno existente.
    const limpio = limpiarNombre(nombreNuevo)
    if (!limpio) {
      setError('Escribí un nombre.')
      return
    }
    if (maxLargoNombre !== undefined && limpio.length > maxLargoNombre) {
      setError(`El nombre no puede superar los ${maxLargoNombre} caracteres.`)
      return
    }
    if (items.some((i) => claveNombre(i.nombre) === claveNombre(limpio))) {
      setError(`Ya existe "${limpio}" (mayúsculas y minúsculas cuentan como iguales).`)
      return
    }
    setGuardando(true)
    setError(null)
    try {
      const creado = await onCrear(limpio)
      onCreado()
      notificarCambio(creado.id)
      setTexto(creado.nombre)
      setNombreNuevo('')
      cerrarAlta()
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo crear.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <>
      <Campo label={etiquetaCampo}>
        <div ref={contenedorRef} style={{ display: 'flex', gap: 4 }}>
          <div style={{ position: 'relative', width: 220 }}>
            <input
              ref={inputRef}
              role="combobox"
              aria-expanded={abierto}
              aria-controls={listboxId}
              aria-autocomplete="list"
              autoComplete="off"
              value={texto}
              onChange={(e) => manejarCambioTexto(e.target.value)}
              onFocus={() => {
                // Tras cerrar el alta, el foco vuelve acá sin abrir la lista.
                if (omitirAperturaAlEnfocar.current) return
                abrir()
              }}
              onClick={abrir}
              onBlur={manejarBlur}
              onKeyDown={manejarTeclado}
              placeholder={placeholderBuscar}
              style={{
                ...estiloInput,
                width: '100%',
                paddingRight: texto ? 22 : estiloInput.padding
              }}
            />
            {texto !== '' && (
              <button
                type="button"
                aria-label={`Quitar ${etiquetaCampo.toLowerCase()} seleccionada`}
                title="Quitar selección"
                onMouseDown={limpiar}
                style={{
                  position: 'absolute',
                  right: 2,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  border: 'none',
                  background: 'none',
                  color: 'var(--color-text-muted)',
                  fontSize: 15,
                  lineHeight: 1,
                  padding: '2px 4px',
                  cursor: 'pointer'
                }}
              >
                ×
              </button>
            )}
            {abierto && (
              <ul
                id={listboxId}
                role="listbox"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 2px)',
                  left: 0,
                  right: 0,
                  margin: 0,
                  padding: 4,
                  listStyle: 'none',
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius)',
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
                  maxHeight: ALTO_MAXIMO_LISTA,
                  overflowY: 'auto',
                  zIndex: 20
                }}
              >
                {filtrados.length === 0 ? (
                  <li
                    style={{ padding: '6px 8px', fontSize: 12, color: 'var(--color-text-muted)' }}
                  >
                    Sin resultados.
                  </li>
                ) : (
                  filtrados.map((item, i) => (
                    <li
                      key={item.id}
                      role="option"
                      aria-selected={item.id === valor}
                      // onMouseDown (no onClick) + preventDefault: la opción se
                      // elige ANTES de que el input pierda el foco.
                      onMouseDown={(e) => {
                        e.preventDefault()
                        elegir(item)
                      }}
                      onMouseEnter={() => setIndiceActivo(i)}
                      style={{
                        padding: '6px 8px',
                        borderRadius: 'var(--radius)',
                        fontSize: 13,
                        cursor: 'pointer',
                        background: i === indiceActivo ? 'var(--color-bg)' : 'transparent',
                        fontWeight: item.id === valor ? 600 : 400
                      }}
                    >
                      {item.nombre}
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>
          <button
            type="button"
            onClick={abrirAlta}
            style={estiloBotonSecundario}
            title={etiquetaBotonNuevo}
          >
            {etiquetaBotonNuevo}
          </button>
        </div>
      </Campo>
      {alta && (
        // `display: contents`: este contenedor no ocupa lugar en la fila de campos.
        <div
          style={{ display: 'contents' }}
          onKeyDown={(e) => {
            // Esc cierra SOLO este modal (no el que contiene al selector).
            if (e.key === 'Escape') {
              e.stopPropagation()
              cerrarAlta()
            }
            // Enter acá adentro no debe avanzar de campo en el formulario de afuera.
            if (e.key === 'Enter') e.stopPropagation()
          }}
        >
          <Modal
            titulo={tituloAlta ?? etiquetaBotonNuevo.replace(/^\+\s*/, '')}
            ancho={380}
            onCerrar={cerrarAlta}
          >
            <Campo label="Nombre">
              <input
                autoFocus
                value={nombreNuevo}
                maxLength={maxLargoNombre}
                onChange={(e) => setNombreNuevo(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    if (!guardando) void crear()
                  }
                }}
                placeholder={placeholderNuevo}
                style={{ ...estiloInput, width: '100%' }}
              />
            </Campo>
            <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-3)' }}>
              <button
                type="button"
                onClick={crear}
                disabled={guardando}
                style={estiloBotonPrincipal}
              >
                Agregar
              </button>
              <button type="button" onClick={cerrarAlta} style={estiloBotonSecundario}>
                Cancelar
              </button>
            </div>
            <MensajeError mensaje={error} />
          </Modal>
        </div>
      )}
    </>
  )
}
