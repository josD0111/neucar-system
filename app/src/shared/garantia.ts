// src/shared/garantia.ts
//
// Primer uso de `src/shared/` en el proyecto: carpeta compartida entre
// `src/main` (servidor) y `src/renderer` (cliente), para funciones puras que
// ambos lados necesitan calcular de la misma forma. Hasta ahora el proyecto
// no tenía este patrón — se deja bien comentado como precedente para el
// próximo caso que lo necesite. Recordatorio: si se agrega otro archivo acá,
// hay que sumarlo también al `include` de `tsconfig.web.json` y
// `tsconfig.node.json` (ya se hizo para este archivo).
//
// Corrige un defecto pre-existente (no es parte del reparto automático de
// Sprint 4, aunque el reparto lo hizo mucho más visible): `compra.garantiaProveedor`
// es una DURACIÓN EN MESES CONTADA DESDE `compra.fecha`, no un valor estático
// comparable directo. HU-06 (`context/01-analisis/historias-usuario.md`,
// línea ~55) pide comparar la garantía ofrecida contra la garantía RESTANTE
// del proveedor a la fecha de venta, descontando el tiempo ya transcurrido
// desde la compra — no contra el valor crudo. Ver también
// `entidades-dominio.md`, sección 14, y `desiciones-alcance.md` (entrada de
// corrección de hoy).
//
// Fórmula acordada con el usuario (no volver a discutir):
//  - Meses transcurridos por MES CALENDARIO:
//      transcurrido = (refY - compraY) * 12 + (refM - compraM)
//    con un -1 adicional si el día de `fechaReferencia` todavía no alcanzó al
//    día de `fechaCompra` dentro del mes en curso (ej.: compra el 23,
//    referencia el 15 del mes correspondiente → ese mes todavía no se
//    "completó", no cuenta).
//  - restante = Math.max(0, garantiaProveedorMeses - transcurrido)
//  - Si `garantiaProveedorMeses` es null/undefined, la función no aplica tope
//    (devuelve null) — igual que el comportamiento actual sin garantía
//    informada.

/**
 * Meses calendario transcurridos entre `fechaCompra` y `fechaReferencia`,
 * contando un mes como completo solo cuando el día de `fechaReferencia` ya
 * alcanzó (o pasó) el día de `fechaCompra` dentro del mes en curso.
 *
 * No exportada: es un paso intermedio de `mesesRestantesGarantia`. Si en el
 * futuro hace falta el transcurrido "pelado" (sin descontar de una garantía),
 * exportarla por separado en vez de reusar esta con un truco.
 */
function mesesTranscurridos(fechaCompra: Date, fechaReferencia: Date): number {
  let transcurrido =
    (fechaReferencia.getFullYear() - fechaCompra.getFullYear()) * 12 +
    (fechaReferencia.getMonth() - fechaCompra.getMonth())

  if (fechaReferencia.getDate() < fechaCompra.getDate()) {
    transcurrido -= 1
  }

  return transcurrido
}

/**
 * Garantía restante del proveedor (en meses) para un lote comprado en
 * `fechaCompra`, con una garantía original de `garantiaProveedorMeses` meses,
 * evaluada a `fechaReferencia` (normalmente la fecha de venta / "ahora").
 *
 * Devuelve `null` cuando `garantiaProveedorMeses` es `null` o `undefined`
 * (sin garantía informada → sin tope, igual que el comportamiento actual).
 * Nunca devuelve un número negativo: si ya venció, el restante es 0.
 *
 * `fechaCompra` y `fechaReferencia` aceptan `Date` o un string parseable por
 * `new Date(...)` (p. ej. el ISO de `Compra.fecha`), para no obligar a quien
 * llama a convertir antes.
 */
export function mesesRestantesGarantia(
  fechaCompra: Date | string,
  garantiaProveedorMeses: number | null | undefined,
  fechaReferencia: Date | string
): number | null {
  if (garantiaProveedorMeses === null || garantiaProveedorMeses === undefined) {
    return null
  }

  const compra = fechaCompra instanceof Date ? fechaCompra : new Date(fechaCompra)
  const referencia = fechaReferencia instanceof Date ? fechaReferencia : new Date(fechaReferencia)

  const transcurrido = mesesTranscurridos(compra, referencia)
  return Math.max(0, garantiaProveedorMeses - transcurrido)
}

/**
 * Helper de conveniencia para llamar con la forma de objeto que ya usan los
 * lotes (`{ fecha, garantiaProveedor }`, ver `LoteDisponible` en
 * `repartoLotes.ts` y `Compra` en `api/types.ts`), para no desarmar el objeto
 * en cada call site.
 */
export function restanteParaLote(
  lote: { fecha: Date | string; garantiaProveedor: number | null | undefined },
  fechaReferencia: Date | string
): number | null {
  return mesesRestantesGarantia(lote.fecha, lote.garantiaProveedor, fechaReferencia)
}
