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
import { createPortal } from 'react-dom'
import { ApiClientError } from '../api/client'
import {
  Campo,
  MensajeError,
  estiloBotonPrincipal,
  estiloBotonSecundario,
  estiloInput
} from './formularioBase'
import { Modal } from './Modal'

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
  maxLargoNombre,
  estiloEtiquetaCampo,
  estiloInputCampo
}: {
  items: T[]
  valor: number | ''
  onCambiar: (id: number | '') => void
  // Alta rápida (botón "+ Nuevo" + modal): opcional. Si no se pasan
  // `onCrear` y `etiquetaBotonNuevo`, el selector queda de solo
  // selección/búsqueda, sin botón ni modal (ej. filtro de un historial).
  onCrear?: (nombre: string) => Promise<T>
  onCreado?: () => void
  etiquetaCampo: string
  etiquetaBotonNuevo?: string
  placeholderBuscar: string
  placeholderNuevo?: string
  // Título del modal de alta; si no se pasa, sale del texto del botón.
  tituloAlta?: string
  // Largo máximo del nombre nuevo (el servidor también lo valida).
  maxLargoNombre?: number
  // Override puntual del estilo de la etiqueta (ej. fontSize), pasado tal
  // cual al `Campo` interno. Opcional, no cambia el comportamiento donde no
  // se usa.
  estiloEtiquetaCampo?: React.CSSProperties
  // Override puntual del estilo del input visible (ej. height, para igualar
  // la altura de otros inputs de un mismo formulario). Opcional, no cambia
  // el comportamiento donde no se usa.
  estiloInputCampo?: React.CSSProperties
}): React.JSX.Element {
  const listboxId = useId()
  const contenedorRef = useRef<HTMLDivElement>(null)
  // La lista se dibuja en un portal (ver más abajo), así que ya no es
  // descendiente de `contenedorRef` en el DOM. Se necesita su propia ref
  // para que el cierre por clic afuera (`manejarClicFuera`) no la trate
  // como "afuera" cuando en realidad el clic fue sobre una opción.
  const listaPortalRef = useRef<HTMLUListElement>(null)
  // Caja que envuelve el input: de acá se mide la posición de la lista.
  const cajaRef = useRef<HTMLDivElement>(null)
  // Posición en pantalla de la lista (coordenadas de viewport, por eso la
  // lista usa `position: fixed`). null mientras no se calculó todavía.
  const [posicionLista, setPosicionLista] = useState<{
    top: number
    left: number
    width: number
  } | null>(null)
  // Para devolver el foco al selector al cerrar el modal de alta.
  const inputRef = useRef<HTMLInputElement>(null)
  // Evita que ese foco programático abra la lista desplegable.
  // Arranca en `true` porque, si este selector es el PRIMER campo del
  // formulario, useNavegacionConEnter le da foco automáticamente al
  // montarse el formulario; ese foco programático no debe abrir la lista
  // (ver efecto de abajo, que la vuelve a `false` apenas termina el montaje
  // inicial). Para cualquier foco posterior (clic o tab del usuario), ya
  // está en `false` y la apertura al enfocar funciona como siempre.
  const omitirAperturaAlEnfocar = useRef(true)

  // Al montar, deja pasar un ciclo antes de reactivar la apertura al
  // enfocar. React corre los efectos de los hijos (este) antes que los del
  // padre, así que en el instante del foco automático de
  // useNavegacionConEnter la bandera todavía está en `true`.
  useEffect(() => {
    const id = setTimeout(() => {
      omitirAperturaAlEnfocar.current = false
    }, 0)
    return () => clearTimeout(id)
  }, [])

  // Sin `onCrear` (y sin texto para el botón) no hay alta rápida: ni botón
  // "+ Nuevo" ni modal. Se exigen ambas porque una sin la otra no alcanza
  // (nada que ejecutar, o nada que mostrar en el botón).
  const permiteAlta = Boolean(onCrear && etiquetaBotonNuevo)

  const [alta, setAlta] = useState(false)
  const [nombreNuevo, setNombreNuevo] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const seleccionado = items.find((i) => i.id === valor) ?? null
  const [texto, setTexto] = useState(seleccionado?.nombre ?? '')
  // Id del `setTimeout` de 150ms que arma `manejarBlur` (ver más abajo), para
  // poder cancelarlo si `valor` cambia desde afuera (ej. "Limpiar filtros")
  // antes de que se cumplan los 150ms. Sin esto, ese timeout viejo se
  // ejecuta igual y puede volver a escribir el nombre anterior encima del
  // texto que el efecto de sincronización ya vació — no alcanza con que el
  // timeout lea el texto más actualizado, hay que evitar que corra.
  const blurTimeoutId = useRef<number | null>(null)
  useEffect(() => {
    return () => {
      if (blurTimeoutId.current !== null) window.clearTimeout(blurTimeoutId.current)
    }
  }, [])
  const [abierto, setAbierto] = useState(false)
  const [tecleando, setTecleando] = useState(false)
  // -1 = ninguna opción resaltada (campo vacío al abrir la lista).
  const [indiceActivo, setIndiceActivo] = useState(-1)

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
    // Si había un cierre de blur pendiente (ver `manejarBlur`), se cancela:
    // ya no tiene sentido que corra con el texto viejo, el cambio vino de
    // afuera y ya se sincronizó acá.
    if (blurTimeoutId.current !== null) {
      window.clearTimeout(blurTimeoutId.current)
      blurTimeoutId.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor])

  // Cierra la lista al hacer clic fuera del selector. Comprueba también
  // `listaPortalRef`: la lista vive en un portal en document.body (ver más
  // abajo), así que un clic sobre una opción no está "contenido" dentro de
  // `contenedorRef` aunque visualmente esté pegado al selector.
  useEffect(() => {
    if (!abierto) return
    const manejarClicFuera = (e: MouseEvent): void => {
      const objetivo = e.target as Node
      const dentroDelSelector = contenedorRef.current?.contains(objetivo) ?? false
      const dentroDeLaLista = listaPortalRef.current?.contains(objetivo) ?? false
      if (!dentroDelSelector && !dentroDeLaLista) {
        setAbierto(false)
      }
    }
    document.addEventListener('mousedown', manejarClicFuera)
    return () => document.removeEventListener('mousedown', manejarClicFuera)
  }, [abierto])

  // Calcula dónde debe dibujarse la lista en pantalla, a partir de la
  // posición real de `cajaRef` (coordenadas de viewport, por eso funciona
  // con `position: fixed` sin depender del `overflow` de ningún ancestro).
  const actualizarPosicionLista = (): void => {
    const rect = cajaRef.current?.getBoundingClientRect()
    if (!rect) return
    setPosicionLista({ top: rect.bottom + 2, left: rect.left, width: rect.width })
  }

  // Mientras la lista está abierta, recalcula su posición si el modal (o la
  // ventana) scrollea o cambia de tamaño — si no, al sacar la lista del
  // flujo normal del DOM (portal), quedaría "pegada" en el lugar viejo.
  // `capture: true` en el scroll: el contenedor que scrollea es un
  // ancestro (el `overflowY: auto` del Modal), y el evento `scroll` no
  // burbujea, así que hay que escucharlo en la fase de captura para
  // enterarse igual.
  useEffect(() => {
    if (!abierto) return
    window.addEventListener('scroll', actualizarPosicionLista, true)
    window.addEventListener('resize', actualizarPosicionLista)
    return () => {
      window.removeEventListener('scroll', actualizarPosicionLista, true)
      window.removeEventListener('resize', actualizarPosicionLista)
    }
  }, [abierto])

  const filtrados =
    tecleando && texto.trim()
      ? items.filter((i) => i.nombre.toLowerCase().includes(texto.trim().toLowerCase()))
      : items

  const abrir = (): void => {
    actualizarPosicionLista()
    setAbierto(true)
    setTecleando(false)
    // Si ya hay un valor cargado, se resalta esa misma opción (así, si el
    // usuario no cambia nada, Enter no "elige" otra cosa). Si el campo
    // está vacío, no se resalta nada: Enter sin tocar la lista no debe
    // seleccionar la primera opción porque sí.
    setIndiceActivo(seleccionado ? items.findIndex((i) => i.id === seleccionado.id) : -1)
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
    // Calcula la posición acá también (no solo en `abrir()`): si el usuario
    // empieza tipeando sin haber hecho antes click ni usado las flechas
    // (ej. foco automático al montar el formulario), `posicionLista` nunca
    // se calculó y la lista no se renderiza aunque `abierto` sea true.
    actualizarPosicionLista()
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
    // (onMouseDown) ya haya sido procesado antes de descartarla. Si en ese
    // lapso `valor` cambia desde afuera (ver el efecto de sincronización más
    // arriba), este timeout se cancela antes de llegar a ejecutarse.
    blurTimeoutId.current = window.setTimeout(() => {
      blurTimeoutId.current = null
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
      const item = indiceActivo >= 0 ? filtrados[indiceActivo] : undefined
      // Nada resaltado (campo vacío, recién abierto) o resaltado el mismo
      // valor que ya estaba cargado: este Enter no cambia nada, así que se
      // deja pasar sin `preventDefault` para que la navegación del
      // formulario avance al siguiente campo en el mismo Enter, en vez de
      // "gastarlo" reseleccionando lo mismo.
      if (!item || item.id === valor) {
        setAbierto(false)
        return
      }
      e.preventDefault()
      elegir(item)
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
    // Guard defensivo: en la práctica no se llega acá sin `onCrear`, porque
    // el botón que dispara `abrirAlta` no se renderiza si `!permiteAlta`.
    if (!onCrear) return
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
      onCreado?.()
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
      <Campo label={etiquetaCampo} estiloEtiqueta={estiloEtiquetaCampo}>
        <div ref={contenedorRef} style={{ display: 'flex', gap: 4 }}>
          <div ref={cajaRef} style={{ position: 'relative', width: 220 }}>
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
                fontSize: 14,
                paddingRight: texto ? 22 : estiloInput.padding,
                ...estiloInputCampo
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
            {abierto &&
              posicionLista &&
              createPortal(
                // Portal a document.body: `Modal.tsx` tiene `overflowY: auto`
                // en su contenedor, y un `position: absolute` normal queda
                // recortado por ese scroll aunque esté "por encima" en
                // z-index. Al vivir en document.body, la lista ya no es
                // descendiente del contenedor que recorta. `position: fixed`
                // + coordenadas de `getBoundingClientRect()` en vez de
                // `absolute`, porque ahora se posiciona respecto al viewport,
                // no respecto a un ancestro. zIndex 70: por encima del Modal
                // (zIndex 60 en Modal.tsx), para no quedar tapada por él.
                <ul
                  ref={listaPortalRef}
                  id={listboxId}
                  role="listbox"
                  style={{
                    position: 'fixed',
                    top: posicionLista.top,
                    left: posicionLista.left,
                    width: posicionLista.width,
                    margin: 0,
                    padding: 4,
                    listStyle: 'none',
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius)',
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
                    maxHeight: ALTO_MAXIMO_LISTA,
                    overflowY: 'auto',
                    zIndex: 70
                  }}
                >
                  {filtrados.length === 0 ? (
                    <li
                      style={{
                        padding: '6px 8px',
                        fontSize: 12,
                        color: 'var(--color-text-muted)'
                      }}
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
                          // Punto 5, Sprint 5: antes usaba --color-bg, que
                          // casi no contrastaba contra --color-surface
                          // (fondo de la lista). Se reemplaza por
                          // --color-border, mismo token ya usado como hover
                          // en StockScreen/CompraScreen/VentasScreen (ver
                          // main.css), para mantener consistencia y no
                          // sumar un color nuevo. Lógica sin cambios.
                          background: i === indiceActivo ? 'var(--color-border)' : 'transparent',
                          fontWeight: item.id === valor ? 600 : 400
                        }}
                      >
                        {item.nombre}
                      </li>
                    ))
                  )}
                </ul>,
                document.body
              )}
          </div>
          {permiteAlta && (
            <button
              type="button"
              onClick={abrirAlta}
              // Intento anterior (descartado): un `height` en píxeles fijos.
              // La app aplica un zoom global de 1.15 vía
              // `webContents.setZoomFactor()` (ver comentario en
              // tokens.css), así que cualquier píxel que se fije acá se
              // termina viendo multiplicado x1.15 en pantalla — perseguir
              // un número fijo es frágil (y encima ese factor es ajustable).
              //
              // El fix real: no fijar una altura, dejar que el botón la
              // calcule exactamente igual que el input de al lado. Ambos
              // son controles de formulario, así que a ambos Chromium les
              // fuerza el mismo `line-height: normal !important` desde su
              // hoja de estilos nativa (ver appearance más abajo) — con el
              // mismo borde (1px) y el mismo padding vertical, dan
              // exactamente la misma altura sin necesidad de ningún número
              // mágico. Lo único que sobraba era el padding vertical de
              // estiloBotonSecundario (6px, contra los 4px de estiloInput):
              // esos 2px de más por lado (4px en total) eran toda la
              // diferencia. Se pisa el padding vertical a 4px, igual que el
              // input, y se deja el horizontal (14px) como estaba.
              //
              // `appearance: none` sigue haciendo falta: sin esto, el botón
              // se dibuja con el chrome nativo del sistema operativo, que
              // trae su propio padding/alto interno y rompe esta igualdad
              // aunque el padding de acá esté bien calculado.
              style={{
                ...estiloBotonSecundario,
                boxSizing: 'border-box',
                fontSize: 14,
                padding: '4px 14px',
                WebkitAppearance: 'none',
                appearance: 'none'
              }}
              title={etiquetaBotonNuevo}
            >
              {etiquetaBotonNuevo}
            </button>
          )}
        </div>
      </Campo>
      {alta && permiteAlta && (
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
            titulo={tituloAlta ?? (etiquetaBotonNuevo ?? '').replace(/^\+\s*/, '')}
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
