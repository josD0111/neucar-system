// src/renderer/src/data/EscalaContext.tsx
//
// Tamaño de letra/interfaz configurable (`feature/responsividad`, Paso 3 de
// plan-responsividad-pantallas.md). Antes era una constante fija
// (`const ESCALA = 1.15` en App.tsx, pedido del dueño en Sprint 2); ahora se
// guarda localmente en el equipo (localStorage), NO por cuenta de usuario
// (decisión 1.3 del plan, Opción A): así no hace falta tocar la tabla
// `usuarios` ni ninguna migración de base de datos. Si en el futuro hace
// falta que sea por cuenta, se migra este valor desde acá.
//
// Solo 3 valores posibles (Pequeña/Normal/Grande), nunca un slider continuo
// a propósito: muchos menos casos para probar visualmente en distintas
// pantallas, y ya cubre el pedido original sin sumar complejidad de UI.
// El control que lo cambia vive en Sidebar.tsx (ícono de ajustes, junto al
// título "Neucar").

import { createContext, useContext, useState, type ReactNode } from 'react'

export type TamanoInterfaz = 'pequena' | 'normal' | 'grande'

// 1.15 sigue siendo "Normal" a propósito: es el valor que ya venía usando
// todo el mundo, así que nadie nota un cambio de tamaño al actualizar la
// app si no toca el control.
const ESCALA_POR_TAMANO: Record<TamanoInterfaz, number> = {
  pequena: 1,
  normal: 1.15,
  grande: 1.3
}

const TAMANO_POR_DEFECTO: TamanoInterfaz = 'normal'
const CLAVE_STORAGE = 'neucar:tamano-interfaz'

function esTamanoValido(valor: string | null): valor is TamanoInterfaz {
  return valor === 'pequena' || valor === 'normal' || valor === 'grande'
}

function leerTamanoGuardado(): TamanoInterfaz {
  // Nunca confiar ciegamente en localStorage: puede estar vacío (primera
  // vez), corrupto, o editado a mano con un valor que ya no existe. Si no
  // es exactamente uno de los 3 válidos, se vuelve al default en vez de
  // romper el render de toda la app.
  try {
    const valor = localStorage.getItem(CLAVE_STORAGE)
    return esTamanoValido(valor) ? valor : TAMANO_POR_DEFECTO
  } catch {
    // localStorage puede no estar disponible en algunos contextos; no es
    // motivo para que la app deje de arrancar.
    return TAMANO_POR_DEFECTO
  }
}

interface EscalaContextValue {
  tamano: TamanoInterfaz
  escala: number
  setTamano: (t: TamanoInterfaz) => void
}

const EscalaContext = createContext<EscalaContextValue | null>(null)

export function EscalaProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [tamano, setTamanoState] = useState<TamanoInterfaz>(leerTamanoGuardado)

  const setTamano = (t: TamanoInterfaz): void => {
    try {
      localStorage.setItem(CLAVE_STORAGE, t)
    } catch {
      // Si no se puede persistir (ej. almacenamiento lleno o bloqueado),
      // igual se aplica para lo que dure esta sesión — mejor eso que no
      // aplicar nada y que el botón parezca no hacer nada.
    }
    setTamanoState(t)
  }

  return (
    <EscalaContext.Provider value={{ tamano, escala: ESCALA_POR_TAMANO[tamano], setTamano }}>
      {children}
    </EscalaContext.Provider>
  )
}

// El hook va pegado a su Provider a propósito (mismo criterio que
// useStockAlert en StockAlertContext.tsx).
// eslint-disable-next-line react-refresh/only-export-components
export function useEscala(): EscalaContextValue {
  const ctx = useContext(EscalaContext)
  if (!ctx) throw new Error('useEscala debe usarse dentro de <EscalaProvider>')
  return ctx
}
