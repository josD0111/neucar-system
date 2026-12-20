// src/renderer/src/components/Modal.tsx
//
// Contenedor genérico de modales (Sprint 4, punto 2; desde Sprint 6 también
// usado por ModalConfirmarCredito.tsx, migrado para no duplicar overlay/×/Esc).
// El padre lo monta SOLO cuando hay que mostrarlo
// (`{abierto && <Modal ...>}`), así los formularios de adentro se montan al
// abrir y su foco inicial (useNavegacionConEnter) funciona.
//
// Se cierra con la X o con Esc. A propósito NO se cierra al hacer clic en el
// fondo, para no perder lo tipeado por un clic accidental. Los botones
// Guardar/Cancelar los pone cada formulario.

import { useEffect, useId, useRef } from 'react'

// Pila de modales abiertos (uno por instancia montada), para que Esc cierre
// SOLO el de más arriba cuando hay dos o más apilados (Sprint 5.2, punto
// 6.5: primer caso de dos instancias de Modal una encima de la otra sin
// un interceptor manual como el de SelectorBuscable.tsx — ver ese archivo
// para el caso puntual que ya resolvía esto a mano, antes de esta solución
// general). Vive fuera del componente: es un registro global en memoria del
// proceso de renderer, no estado de React.
const pilaModales: symbol[] = []

export function Modal({
  titulo,
  ancho = 640,
  onCerrar,
  children
}: {
  titulo: string
  ancho?: number
  onCerrar: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const tituloId = useId()
  const idPila = useRef(Symbol(titulo))

  useEffect(() => {
    const id = idPila.current
    pilaModales.push(id)
    return () => {
      const i = pilaModales.indexOf(id)
      if (i !== -1) pilaModales.splice(i, 1)
    }
  }, [])

  // Esc cierra el modal, pero si hay otro Modal apilado encima (más reciente
  // en la pila), Esc cierra SOLO ese de arriba, no este. Los campos con su
  // propio Esc (SelectorBuscable) frenan la propagación antes de llegar acá,
  // así que no cierran el modal de rebote.
  useEffect(() => {
    const manejar = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && pilaModales[pilaModales.length - 1] === idPila.current) onCerrar()
    }
    document.addEventListener('keydown', manejar)
    return () => document.removeEventListener('keydown', manejar)
  }, [onCerrar])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={tituloId}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 60
      }}
    >
      <div
        style={{
          background: 'var(--color-surface)',
          borderRadius: 'var(--radius)',
          padding: 'var(--space-4)',
          width: ancho,
          // Sprint 5.2, punto 6.3 (ajuste — corrección de fondo): acá había
          // `100vw`/`100vh`, pero esta `<div>` vive dentro de <EscalaApp>
          // (App.tsx), que agranda TODA la interfaz con `transform: scale()`.
          // Un `transform` en un ancestro crea un nuevo "containing block"
          // para los descendientes `position: fixed` (este overlay lo es,
          // ver más abajo) — ese overlay ya NO se posiciona respecto a la
          // ventana real, sino respecto a la caja (más chica) de
          // <EscalaApp>. Pero `vh`/`vw` SIEMPRE miden la ventana real, sin
          // importar el `transform` (está documentado en el comentario de
          // ZOOM al principio de App.tsx) — las cuentas no cerraban: el
          // `calc()` se hacía contra la ventana real, pero el modal estaba
          // contenido en una caja más chica (~87% de esa ventana, antes de
          // agrandarse), así que terminaba desbordándola en vez de respetar
          // el margen calculado (se notaba sobre todo en pantallas chicas,
          // ej. 1280x720). `--zoom-ui` (que se usaba para "compensar" esto)
          // tampoco resolvía nada: no está definido en ningún lado del
          // proyecto, resabio de un esquema de zoom anterior (ver el
          // comentario de la Corrección 07/11/2026 en tokens.css).
          //
          // La solución es usar `%` en vez de `vw`/`vh`: el overlay (acá
          // abajo, `position: fixed; inset: 0`) sí tiene un alto y ancho
          // definidos — son los de SU containing block, que es exactamente
          // la caja de <EscalaApp> — así que `%` acá adentro calcula contra
          // ese espacio real, consistente con el resto de la app, que ya
          // sigue esta misma regla (`height: '100%'`, no `100vh`, dentro de
          // <EscalaApp> — ver App.tsx).
          maxWidth: 'calc(100% - 32px)',
          // Tope fijo de 640px (no crece más allá en pantallas grandes) +
          // margen mínimo garantizado de 32px arriba y 32px abajo (este
          // `<div>` se centra verticalmente con `alignItems: 'center'` en
          // el overlay, así que el margen que deja `calc()` se reparte solo,
          // mitad arriba y mitad abajo).
          maxHeight: 'min(640px, calc(100% - 64px))',
          // Sprint 6: el botón de cerrar quedaba fuera de vista al scrollear
          // contenido largo (ej. deudas en Ficha de cliente), obligando a
          // volver hasta arriba para cerrar. Una primera solución con
          // `position: sticky` en el header de abajo se descartó: este
          // `<div>` vive dentro de <EscalaApp> (ver más arriba en este mismo
          // archivo), que agranda la interfaz con `transform: scale()` — un
          // `transform` en un ancestro (no hace falta que sea el scroll
          // container mismo) rompe `position: sticky` en los navegadores
          // basados en Chromium: el header queda mal posicionado, pegado a
          // mitad de camino en vez de fijo arriba (se vio en captura, con
          // contenido tapando el header en lugar de quedar debajo). Mismo
          // tipo de incompatibilidad que ya está documentada acá arriba para
          // `position: fixed`.
          //
          // La solución robusta es no depender de `sticky` en absoluto:
          // este `<div>` pasa a ser un contenedor flex en columna que NO
          // scrollea (se saca `overflowY` de acá), con el header como hijo
          // de alto fijo y un segundo `<div>` interno, más abajo, que es el
          // único que scrollea (`overflowY: auto` ahí, envolviendo solo a
          // `children`). Así el header queda SIEMPRE fuera del área de
          // scroll — no hace falta ningún posicionamiento especial ni
          // zIndex para evitar que el contenido se vea "por debajo".
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 'var(--space-3)',
            flexShrink: 0
          }}
        >
          <h3 id={tituloId} style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>
            {titulo}
          </h3>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            title="Cerrar"
            style={{
              border: 'none',
              background: 'none',
              fontSize: 20,
              lineHeight: 1,
              padding: '0 4px',
              color: 'var(--color-text-muted)',
              cursor: 'pointer'
            }}
          >
            ×
          </button>
        </div>
        {/* Único scroll del modal: antes vivía en el <div> padre (acá arriba),
            ahora queda acotado a este envoltorio para que el header de arriba
            quede siempre fuera del área que se desplaza. `minHeight: 0` es
            necesario: sin eso, un hijo flex no se encoge por debajo del alto
            de su contenido y el `overflowY` nunca llega a activarse. */}
        <div style={{ overflowY: 'auto', minHeight: 0 }}>{children}</div>
      </div>
    </div>
  )
}
