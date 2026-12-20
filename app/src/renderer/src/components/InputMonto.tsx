// src/renderer/src/components/InputMonto.tsx
//
// Input de montos en guaraníes con punto de miles mientras se escribe
// (regla 2 del dueño: 200.000 en vez de 200000). Extrae la lógica que ya
// usaba ModalConfirmarCredito.tsx (hoy FormularioConfirmarCredito, mismo
// archivo): solo acepta dígitos, formatea en vivo y
// conserva la posición del cursor. El valor que maneja el padre es un
// número normal (o '' si está vacío); el formato es solo visual.
//
// Solo enteros: el guaraní no usa decimales. MAX_DIGITOS evita números que
// no entrarían en un entero seguro de JavaScript.

import { useRef } from 'react'
import type { ChangeEvent, InputHTMLAttributes } from 'react'
import { gs, posicionTrasNDigitos } from './formatoMoneda'

const MAX_DIGITOS = 12

interface InputMontoProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'type' | 'inputMode'
> {
  valor: number | ''
  onCambiar: (nuevo: number | '') => void
}

export function InputMonto({ valor, onCambiar, ...resto }: InputMontoProps): React.JSX.Element {
  const ref = useRef<HTMLInputElement>(null)

  const cambiar = (e: ChangeEvent<HTMLInputElement>): void => {
    const input = e.target
    const cursor = input.selectionStart ?? input.value.length
    // Dígitos que había antes del cursor en lo que el usuario ve ahora
    // (con la tecla recién tipeada o borrada, todavía sin reformatear).
    const digitosAntesDelCursor = input.value.slice(0, cursor).replace(/\D/g, '').length

    const soloDigitos = input.value.replace(/\D/g, '').slice(0, MAX_DIGITOS)
    const nuevo = soloDigitos === '' ? '' : Number(soloDigitos)
    onCambiar(nuevo)

    // El valor formateado todavía no está en el DOM (React lo pinta en este
    // mismo ciclo): la posición se calcula contra el string nuevo y se aplica
    // después del repintado.
    const formateado = nuevo === '' ? '' : gs(nuevo)
    const posicion = posicionTrasNDigitos(formateado, digitosAntesDelCursor)
    requestAnimationFrame(() => {
      ref.current?.setSelectionRange(posicion, posicion)
    })
  }

  return (
    <input
      {...resto}
      ref={ref}
      type="text"
      inputMode="numeric"
      value={valor === '' ? '' : gs(valor)}
      onChange={cambiar}
    />
  )
}
