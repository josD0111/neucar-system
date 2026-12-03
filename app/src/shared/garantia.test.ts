// src/shared/garantia.test.ts
//
// Tests de `mesesRestantesGarantia` / `restanteParaLote` (ver garantia.ts).
// Corrige un defecto pre-existente detectado al implementar el reparto
// automático de Sprint 4: la garantía del proveedor es una duración desde
// la fecha de compra, no un valor estático — ver cabecera de garantia.ts y
// handoff-garantia-restante.md para el contexto completo.

import { describe, expect, it } from 'vitest'
import { mesesRestantesGarantia, restanteParaLote } from './garantia'

describe('mesesRestantesGarantia', () => {
  it('mismo mes calendario: restante = garantía completa', () => {
    expect(mesesRestantesGarantia('2026-11-10', 24, '2026-11-15')).toBe(24)
  })

  it('un mes exacto transcurrido (día de referencia ya alcanzó el día de compra)', () => {
    // Compra el 10/06, referencia el 10/07: el mes se "completó" -> 1 transcurrido.
    expect(mesesRestantesGarantia('2026-06-10', 18, '2026-07-10')).toBe(17)
  })

  it('el mes en curso no cuenta si el día de referencia todavía no alcanzó al día de compra', () => {
    // Compra el 23, referencia el 15 del mes siguiente: ese mes todavía no
    // se "completó" -> no suma al transcurrido (ejemplo citado en el handoff).
    expect(mesesRestantesGarantia('2026-04-23', 25, '2026-05-15')).toBe(25)
  })

  it('transcurrido mayor a la garantía: clamp a 0, nunca negativo', () => {
    expect(mesesRestantesGarantia('2020-01-01', 12, '2026-01-01')).toBe(0)
  })

  it('garantiaProveedorMeses null: la función no aplica tope (devuelve null)', () => {
    expect(mesesRestantesGarantia('2026-04-23', null, '2026-12-03')).toBeNull()
  })

  it('garantiaProveedorMeses undefined: mismo comportamiento que null', () => {
    expect(mesesRestantesGarantia('2026-04-23', undefined, '2026-12-03')).toBeNull()
  })

  it('caso real de la captura: lote 23/04/2026, 25 meses, referencia 03/12/2026 -> 18', () => {
    expect(mesesRestantesGarantia('2026-04-23', 25, '2026-12-03')).toBe(18)
  })

  it('acepta Date además de string ISO, con el mismo resultado', () => {
    const compra = new Date('2026-04-23')
    const referencia = new Date('2026-12-03')
    expect(mesesRestantesGarantia(compra, 25, referencia)).toBe(18)
  })
})

describe('restanteParaLote', () => {
  it('delega en mesesRestantesGarantia usando los campos del lote', () => {
    const lote = { fecha: '2026-04-23', garantiaProveedor: 25 }
    expect(restanteParaLote(lote, '2026-12-03')).toBe(18)
  })

  it('propaga null cuando el lote no tiene garantiaProveedor', () => {
    const lote = { fecha: '2026-04-23', garantiaProveedor: null }
    expect(restanteParaLote(lote, '2026-12-03')).toBeNull()
  })
})
