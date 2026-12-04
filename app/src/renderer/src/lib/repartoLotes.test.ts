// src/renderer/src/lib/repartoLotes.test.ts
//
// Tests del algoritmo de reparto automático editable entre lotes (ver
// repartoLotes.ts y context/03-gestion-proyecto/plan-tecnico-reparto-lotes.md,
// secciones 5 y 6). Es la lógica con más riesgo de bugs sutiles de este
// punto del sprint — ver stack-tecnologico.md, sección 4, sobre Vitest para
// "la lógica de negocio más sensible".

import { describe, expect, it } from 'vitest'
import {
  aplicarCambioDeLote,
  calcularAsignacionFIFO,
  reasignarLoteEnFila,
  type LoteDisponible
} from './repartoLotes'

// Mismos lotes de ejemplo en los tres tests principales: más antiguo primero
// (#140), luego #182, luego #219 — igual orden que el prototipo aprobado
// (baterías con tres proveedores distintos).
const LOTES: LoteDisponible[] = [
  { id: 219, fecha: '2026-11-10', cantidadDisponible: 1, garantiaProveedor: 24 },
  { id: 140, fecha: '2026-06-05', cantidadDisponible: 3, garantiaProveedor: 18 },
  { id: 182, fecha: '2026-09-22', cantidadDisponible: 3, garantiaProveedor: 12 }
]

describe('calcularAsignacionFIFO', () => {
  it('reparte todo desde un único lote cuando alcanza (el más antiguo)', () => {
    const { asignaciones, faltante } = calcularAsignacionFIFO(LOTES, 2)
    expect(faltante).toBe(0)
    expect(asignaciones).toEqual([{ loteId: 140, cantidad: 2 }])
  })

  it('reparte entre varios lotes en orden FIFO cuando la cantidad supera el primero', () => {
    // Lote 140 tiene 3 disponibles; se piden 5 -> 3 de #140 + 2 de #182.
    const { asignaciones, faltante } = calcularAsignacionFIFO(LOTES, 5)
    expect(faltante).toBe(0)
    expect(asignaciones).toEqual([
      { loteId: 140, cantidad: 3 },
      { loteId: 182, cantidad: 2 }
    ])
  })

  it('devuelve faltante cuando el stock total de los lotes no alcanza', () => {
    // Stock total: 3 + 3 + 1 = 7. Se piden 10.
    const { asignaciones, faltante } = calcularAsignacionFIFO(LOTES, 10)
    expect(faltante).toBe(3)
    expect(asignaciones).toEqual([
      { loteId: 140, cantidad: 3 },
      { loteId: 182, cantidad: 3 },
      { loteId: 219, cantidad: 1 }
    ])
  })

  it('ignora lotes sin cantidad disponible', () => {
    const lotesConUnoAgotado: LoteDisponible[] = [
      { id: 1, fecha: '2026-01-01', cantidadDisponible: 0, garantiaProveedor: null },
      { id: 2, fecha: '2026-02-01', cantidadDisponible: 5, garantiaProveedor: null }
    ]
    const { asignaciones, faltante } = calcularAsignacionFIFO(lotesConUnoAgotado, 3)
    expect(faltante).toBe(0)
    expect(asignaciones).toEqual([{ loteId: 2, cantidad: 3 }])
  })

  it('cantidad 0 o negativa no asigna nada', () => {
    expect(calcularAsignacionFIFO(LOTES, 0)).toEqual({ asignaciones: [], faltante: 0 })
    expect(calcularAsignacionFIFO(LOTES, -5)).toEqual({ asignaciones: [], faltante: 0 })
  })

  it('respeta una semilla (elección manual previa) y completa el resto en FIFO', () => {
    // El Administrador ya fijó a mano que 1 unidad salga del lote #219 (el
    // más nuevo). Pide un total de 4: la fila manual se respeta, y el resto
    // (3) se completa saltando #219 y empezando por el más antiguo (#140).
    const semilla = [{ loteId: 219, cantidad: 1 }]
    const { asignaciones, faltante } = calcularAsignacionFIFO(LOTES, 4, semilla)
    expect(faltante).toBe(0)
    expect(asignaciones).toEqual([
      { loteId: 219, cantidad: 1 },
      { loteId: 140, cantidad: 3 }
    ])
  })

  it('recorta la semilla si la cantidad total pedida bajó después de fijarla a mano', () => {
    const semilla = [
      { loteId: 140, cantidad: 3 },
      { loteId: 182, cantidad: 3 }
    ]
    const { asignaciones, faltante } = calcularAsignacionFIFO(LOTES, 4, semilla)
    expect(faltante).toBe(0)
    // Se recorta la segunda fila de la semilla a 1 unidad, sin agregar lotes
    // nuevos (ya cubre los 4).
    expect(asignaciones).toEqual([
      { loteId: 140, cantidad: 3 },
      { loteId: 182, cantidad: 1 }
    ])
  })

  it('ajusta una fila de la semilla si su lote ya no tiene tanta cantidad disponible', () => {
    // La semilla pide 3 del lote #182, pero ese lote solo tiene 2 disponibles
    // ahora mismo (ej. se descontó en otra operación mientras se armaba esta
    // venta). Se ajusta a lo que queda y el resto se completa en FIFO.
    const lotes: LoteDisponible[] = [
      { id: 140, fecha: '2026-06-05', cantidadDisponible: 3, garantiaProveedor: 18 },
      { id: 182, fecha: '2026-09-22', cantidadDisponible: 2, garantiaProveedor: 12 }
    ]
    const semilla = [{ loteId: 182, cantidad: 3 }]
    const { asignaciones, faltante } = calcularAsignacionFIFO(lotes, 5, semilla)
    expect(faltante).toBe(0)
    expect(asignaciones).toEqual([
      { loteId: 182, cantidad: 2 },
      { loteId: 140, cantidad: 3 }
    ])
  })
})

describe('aplicarCambioDeLote (regresión: lote reasignado no debe quedar topeado por la cantidad vieja de la fila)', () => {
  it('la fila reasignada toma todo lo que necesita del lote nuevo, sin resucitar el lote descartado', () => {
    // Producto con 3 lotes: lote1 (disp. 4), lote2 (disp. 4), lote3 (disp. 5).
    const lotes: LoteDisponible[] = [
      { id: 1, fecha: '2026-01-01', cantidadDisponible: 4, garantiaProveedor: null },
      { id: 2, fecha: '2026-02-01', cantidadDisponible: 4, garantiaProveedor: null },
      { id: 3, fecha: '2026-03-01', cantidadDisponible: 5, garantiaProveedor: null }
    ]

    // 1. Cantidad = 9 -> reparto automático da: lote1:4, lote2:4, lote3:1.
    const inicial = calcularAsignacionFIFO(lotes, 9)
    expect(inicial.faltante).toBe(0)
    expect(inicial.asignaciones).toEqual([
      { loteId: 1, cantidad: 4 },
      { loteId: 2, cantidad: 4 },
      { loteId: 3, cantidad: 1 }
    ])

    // 2-3. El Administrador cambia la fila 1 (hoy lote2) a lote3. Como
    // lote3 estaba en una fila posterior (la 2), esa fila se descarta y la
    // fila 1 pasa a usar lote3, conservando su cantidad vieja (4) en la
    // semilla intermedia -- pero esa cantidad vieja NO debe topear lo que
    // la fila puede tomar del lote3 (que tiene 5 disponibles).
    const resultado = aplicarCambioDeLote(lotes, 9, inicial.asignaciones, 1, 3)

    // 4. Resultado esperado: lote1:4, lote3:5 (2 filas, suma 9). El lote2
    // descartado no debe "resucitar".
    expect(resultado.faltante).toBe(0)
    expect(resultado.asignaciones).toEqual([
      { loteId: 1, cantidad: 4 },
      { loteId: 3, cantidad: 5 }
    ])
  })
})

describe('reasignarLoteEnFila', () => {
  it('no hace nada si se elige el mismo lote que ya tenía la fila', () => {
    const actuales = [{ loteId: 140, cantidad: 3 }]
    expect(reasignarLoteEnFila(actuales, 0, 140)).toBe(actuales)
  })

  it('intercambia lotes si el elegido ya estaba en una fila anterior', () => {
    const actuales = [
      { loteId: 140, cantidad: 3 },
      { loteId: 182, cantidad: 2 }
    ]
    // En la fila 1 (hoy #182), el Administrador elige #140 (ya usado en la fila 0).
    const resultado = reasignarLoteEnFila(actuales, 1, 140)
    expect(resultado).toEqual([
      { loteId: 182, cantidad: 3 },
      { loteId: 140, cantidad: 2 }
    ])
  })

  it('descarta la fila posterior si el lote elegido ya estaba ahí, sin duplicarlo', () => {
    const actuales = [
      { loteId: 140, cantidad: 3 },
      { loteId: 182, cantidad: 2 },
      { loteId: 219, cantidad: 1 }
    ]
    // En la fila 0 (hoy #140), el Administrador elige #219 (usado en la fila 2).
    const resultado = reasignarLoteEnFila(actuales, 0, 219)
    expect(resultado).toEqual([
      { loteId: 219, cantidad: 3 },
      { loteId: 182, cantidad: 2 }
    ])
  })

  it('reemplaza el lote de la fila si el elegido no estaba usado en ninguna otra', () => {
    const actuales = [{ loteId: 140, cantidad: 3 }]
    const resultado = reasignarLoteEnFila(actuales, 0, 182)
    expect(resultado).toEqual([{ loteId: 182, cantidad: 3 }])
  })
})

describe('aplicarCambioDeLote', () => {
  it('recalcula el resto del reparto en FIFO tras una reasignación manual', () => {
    // Pedido total: 6. Reparto inicial FIFO: 3 de #140 + 3 de #182.
    const inicial = calcularAsignacionFIFO(LOTES, 6)
    expect(inicial.asignaciones).toEqual([
      { loteId: 140, cantidad: 3 },
      { loteId: 182, cantidad: 3 }
    ])

    // El Administrador cambia la fila 0 (hoy #140) a #219 (el más nuevo,
    // que solo tiene 1 disponible). El resto se recompleta en FIFO: la fila
    // 1 ya no es semilla (queda después de la fila cambiada), así que se
    // recalcula entera saltando #219 (ya usado) y usando #140 y #182.
    const resultado = aplicarCambioDeLote(LOTES, 6, inicial.asignaciones, 0, 219)
    expect(resultado.faltante).toBe(0)
    expect(resultado.asignaciones).toEqual([
      { loteId: 219, cantidad: 1 },
      { loteId: 140, cantidad: 3 },
      { loteId: 182, cantidad: 2 }
    ])
  })

  it('completa con otro lote si el elegido a mano no alcanza por sí solo', () => {
    // Solo dos lotes, el segundo con 1 solo disponible. Pedido: 4.
    const lotes: LoteDisponible[] = [
      { id: 1, fecha: '2026-01-01', cantidadDisponible: 4, garantiaProveedor: null },
      { id: 2, fecha: '2026-02-01', cantidadDisponible: 1, garantiaProveedor: null }
    ]
    const inicial = calcularAsignacionFIFO(lotes, 4)
    expect(inicial.faltante).toBe(0)
    expect(inicial.asignaciones).toEqual([{ loteId: 1, cantidad: 4 }])

    // El Administrador fuerza la única fila a salir del lote #2, que solo
    // tiene 1 disponible: como queda fuera de la semilla, el resto (3) se
    // completa igual con el otro lote (#1), que sigue teniendo stock.
    const resultado = aplicarCambioDeLote(lotes, 4, inicial.asignaciones, 0, 2)
    expect(resultado.faltante).toBe(0)
    expect(resultado.asignaciones).toEqual([
      { loteId: 2, cantidad: 1 },
      { loteId: 1, cantidad: 3 }
    ])
  })

  it('devuelve faltante si, tras la reasignación, el stock total no alcanza', () => {
    // Dos lotes con 1 disponible cada uno. Pedido: 4.
    const lotes: LoteDisponible[] = [
      { id: 1, fecha: '2026-01-01', cantidadDisponible: 1, garantiaProveedor: null },
      { id: 2, fecha: '2026-02-01', cantidadDisponible: 1, garantiaProveedor: null }
    ]
    const inicial = calcularAsignacionFIFO(lotes, 4)
    expect(inicial.faltante).toBe(2)

    const resultado = aplicarCambioDeLote(lotes, 4, inicial.asignaciones, 0, 2)
    expect(resultado.faltante).toBe(2)
    expect(resultado.asignaciones).toEqual([
      { loteId: 2, cantidad: 1 },
      { loteId: 1, cantidad: 1 }
    ])
  })
})
