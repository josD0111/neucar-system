// src/renderer/src/lib/repartoLotes.ts
//
// Algoritmo de reparto automático editable entre lotes (Sprint 4, punto 1 —
// HU-40 actualizada). Ver `context/03-gestion-proyecto/plan-tecnico-reparto-lotes.md`
// para el diseño completo (secciones 5 y 6).
//
// Funciones puras, sin estado de React ni llamadas a la API: reciben los
// lotes disponibles de un producto (ya cargados por quien las use, ver
// FormularioItemEdicion.tsx) y devuelven el reparto resultante. Esto permite
// testearlas en aislamiento (ver repartoLotes.test.ts) y reutilizarlas desde
// cualquier componente sin acoplarlas a la UI.
//
// Reglas de negocio que implementan (ver desiciones-alcance.md, sección 7.9,
// y entidades-dominio.md, sección 14):
//  - FIFO por antigüedad de lote (más antiguo primero) para completar
//    automáticamente la cantidad solicitada.
//  - El reparto es editable: el Administrador puede elegir, para cualquier
//    fila, un lote distinto al sugerido — `reasignarLoteEnFila` resuelve el
//    intercambio/reemplazo sin duplicar lotes, y `calcularAsignacionFIFO`
//    respeta esa elección como "semilla" al completar el resto.
//  - No se valida acá la garantía ofrecida al cliente contra la garantía de
//    cada lote: esa validación ya existe en el servidor
//    (`services/ventas.ts`, por ítem individual) y alcanza, porque todos los
//    ítems de una misma línea comparten la misma garantía ofrecida (ver
//    sección 2 del documento de diseño).

export interface LoteDisponible {
  id: number
  fecha: string // ISO, igual que Compra.fecha (api/types.ts)
  cantidadDisponible: number
  garantiaProveedor: number | null
}

export interface AsignacionLote {
  loteId: number
  // Cantidad asignada a este lote en el resultado. Cuando esta misma
  // estructura se usa como `semilla` de `calcularAsignacionFIFO`, este campo
  // NO actúa como tope de lo que la fila puede tomar del lote nuevo tras una
  // reasignación manual — solo determina el orden/prioridad de la semilla.
  cantidad: number
}

export interface ResultadoAsignacion {
  asignaciones: AsignacionLote[]
  // Unidades de la cantidad solicitada que no se pudieron cubrir con el
  // stock disponible de los lotes. 0 = reparto completo. Si es mayor a 0,
  // quien use esta función no debe permitir confirmar el ítem (mismo
  // criterio que `stockInsuficiente` en FormularioItemEdicion.tsx, ahora
  // sobre la suma de todos los lotes en vez de uno solo).
  faltante: number
}

// Reparte `cantidadSolicitada` unidades entre `lotesDisponibles`, respetando
// primero las filas ya fijadas en `semilla` (elecciones manuales del
// Administrador, en el orden en que quedaron) y completando el resto en
// orden FIFO (lote más antiguo primero) entre los lotes que no estén ya
// usados en la semilla.
//
// La semilla se recorta/ajusta contra la cantidad y disponibilidad reales
// (nunca se asume que viene ya validada): si el Administrador bajó la
// cantidad total después de fijar lotes a mano, se recorta desde el final de
// la semilla; si un lote de la semilla ya no tiene tanta `cantidadDisponible`
// como la fila pedía (por ejemplo, se vendió en otra operación mientras se
// armaba esta venta), se ajusta a lo que quede.
export function calcularAsignacionFIFO(
  lotesDisponibles: LoteDisponible[],
  cantidadSolicitada: number,
  semilla: AsignacionLote[] = []
): ResultadoAsignacion {
  const cantidadTotal = Math.max(0, Math.trunc(cantidadSolicitada) || 0)
  const lotesPorId = new Map(lotesDisponibles.map((l) => [l.id, l]))

  const asignaciones: AsignacionLote[] = []
  let acumulado = 0

  for (const fila of semilla) {
    if (acumulado >= cantidadTotal) break
    const lote = lotesPorId.get(fila.loteId)
    const disponibleLote = lote ? lote.cantidadDisponible : 0
    // `fila.cantidad` NO es un tope: solo define el orden/prioridad de la
    // semilla (ver comentario de `AsignacionLote` más abajo y el prototipo
    // aprobado, que usa `Math.min(lote.disponibleReal, restante)` sin
    // considerar la cantidad vieja de la fila). Si se reasigna una fila a un
    // lote con más disponibilidad que su cantidad vieja, debe tomar todo lo
    // que necesite de ese lote nuevo, sin dejar que el resto "resucite" el
    // lote recién descartado.
    const cantidad = Math.min(disponibleLote, cantidadTotal - acumulado)
    if (cantidad <= 0) continue
    asignaciones.push({ loteId: fila.loteId, cantidad })
    acumulado += cantidad
  }

  const idsUsados = new Set(asignaciones.map((a) => a.loteId))

  // FIFO: más antiguo primero. Desempate por id (determinismo en tests y en
  // el caso borde de dos lotes con la misma fecha exacta).
  const lotesOrdenados = [...lotesDisponibles].sort((a, b) => {
    const diferenciaFecha = new Date(a.fecha).getTime() - new Date(b.fecha).getTime()
    return diferenciaFecha !== 0 ? diferenciaFecha : a.id - b.id
  })

  for (const lote of lotesOrdenados) {
    if (acumulado >= cantidadTotal) break
    if (idsUsados.has(lote.id)) continue
    if (lote.cantidadDisponible <= 0) continue
    const tomar = Math.min(lote.cantidadDisponible, cantidadTotal - acumulado)
    if (tomar <= 0) continue
    asignaciones.push({ loteId: lote.id, cantidad: tomar })
    idsUsados.add(lote.id)
    acumulado += tomar
  }

  return { asignaciones, faltante: Math.max(0, cantidadTotal - acumulado) }
}

// Resuelve el cambio de lote de una fila puntual del reparto (el
// Administrador cambió el <select> de la fila `filaIndex` al lote
// `nuevoLoteId`), sin duplicar lotes entre filas — ver sección 6 del
// documento de diseño:
//  - Si el lote elegido ya estaba en una fila ANTERIOR, se intercambian los
//    lotes entre ambas filas (ninguna de las dos desaparece).
//  - Si ya estaba en una fila POSTERIOR (o no estaba usado), esa fila
//    posterior se descarta y la fila `filaIndex` pasa a usar el lote nuevo.
//
// Devuelve el array de asignaciones resultante tal cual (sin recalcular
// cantidades): quien la use debe, después, llamar a `calcularAsignacionFIFO`
// con esto recortado hasta `filaIndex` (inclusive) como semilla, para que el
// resto de filas se complete de nuevo en FIFO — ver `aplicarCambioDeLote`,
// más abajo, que ya hace ambos pasos juntos.
export function reasignarLoteEnFila(
  asignacionesActuales: AsignacionLote[],
  filaIndex: number,
  nuevoLoteId: number
): AsignacionLote[] {
  const filaActual = asignacionesActuales[filaIndex]
  if (!filaActual || filaActual.loteId === nuevoLoteId) {
    return asignacionesActuales
  }

  const indiceExistente = asignacionesActuales.findIndex(
    (a, idx) => idx !== filaIndex && a.loteId === nuevoLoteId
  )

  const siguiente = asignacionesActuales.map((a) => ({ ...a }))

  if (indiceExistente !== -1 && indiceExistente < filaIndex) {
    // El lote elegido estaba en una fila anterior: se intercambian.
    siguiente[indiceExistente] = { ...siguiente[indiceExistente], loteId: filaActual.loteId }
    siguiente[filaIndex] = { ...siguiente[filaIndex], loteId: nuevoLoteId }
  } else {
    // Estaba en una fila posterior (se descarta, no se duplica) o no estaba
    // usado todavía.
    if (indiceExistente !== -1) siguiente.splice(indiceExistente, 1)
    siguiente[filaIndex] = { ...siguiente[filaIndex], loteId: nuevoLoteId }
  }

  return siguiente
}

// Combina `reasignarLoteEnFila` + `calcularAsignacionFIFO`: resuelve el
// cambio de lote de una fila y recalcula el reparto completo, conservando
// como semilla todo lo elegido hasta esa fila (inclusive) y completando el
// resto en FIFO — pensado para llamarse directo desde el `onChange` del
// `<select>` de cada fila en FormularioItemEdicion.tsx.
export function aplicarCambioDeLote(
  lotesDisponibles: LoteDisponible[],
  cantidadSolicitada: number,
  asignacionesActuales: AsignacionLote[],
  filaIndex: number,
  nuevoLoteId: number
): ResultadoAsignacion {
  const reasignadas = reasignarLoteEnFila(asignacionesActuales, filaIndex, nuevoLoteId)
  const semilla = reasignadas.slice(0, filaIndex + 1)
  return calcularAsignacionFIFO(lotesDisponibles, cantidadSolicitada, semilla)
}
