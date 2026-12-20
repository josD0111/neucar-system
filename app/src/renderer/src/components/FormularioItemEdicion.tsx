// src/renderer/src/components/FormularioItemEdicion.tsx
//
// Franja B del flujo de Ventas (ver context/03-gestion-proyecto/
// plan-tecnico-reparto-lotes.md): edita el producto que se acaba de elegir
// en A1, o la línea de la Franja C que se haya clickeado (mismo panel sirve
// para ambos casos — `itemEnEdicion` distingue uno de otro). Agrega/
// actualiza una línea en el detalle de la venta; NO llama a ningún endpoint
// de Ventas — eso es responsabilidad de quien ensamble la pantalla.
//
// Reescrito en Sprint 4 (HU-40 actualizada, desiciones-alcance.md sección
// 7.9): reemplaza la selección manual de un único lote por el reparto
// automático editable entre lotes (ver plan-tecnico-reparto-lotes.md,
// secciones 5-7). El algoritmo FIFO vive aparte, en
// src/renderer/src/lib/repartoLotes.ts, como funciones puras testeadas por
// separado (repartoLotes.test.ts) — este componente solo las orquesta.
//
// Reglas de negocio que replica, sin alterarlas:
//  - Reparto automático FIFO (lote más antiguo primero), editable por el
//    Administrador fila por fila (cambiar de qué lote sale cada porción),
//    sin tocar la cantidad total ni duplicar lotes entre filas.
//  - Stock insuficiente BLOQUEA el agregado (HU-20): ahora sobre la suma de
//    todos los lotes del producto, no sobre uno solo — ver `faltante` más
//    abajo.
//  - Garantía ofrecida: UN solo valor por línea de producto (no uno por
//    lote), que se graba igual en cada Ítem de Venta que genera el reparto.
//    La validación de que no supere la garantía del proveedor de cada lote
//    tocado ya existe en el servidor (services/ventas.ts) — ver sección 2
//    de plan-tecnico-reparto-lotes.md.
//  - Rol Empleado (HU-17, calculadora): sin lotes, sin garantía, sin precio
//    editable — solo cantidad, a precio de venta. Mismo criterio que antes.
//
// Carga los lotes del producto por su cuenta (GET /api/productos/:id) al
// cambiar `producto`, igual que BuscadorProductos pide sus propios datos:
// mantiene el componente autónomo y testeable en aislamiento.

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, KeyboardEvent } from 'react'
import { productosApi } from '../api/productos'
import { proveedoresApi } from '../api/proveedores'
import type { LoteDeProducto, Producto, Proveedor } from '../api/types'
import { useAuth } from '../data/AuthContext'
import { gs, posicionTrasNDigitos } from './formatoMoneda'
import {
  aplicarCambioDeLote,
  calcularAsignacionFIFO,
  type AsignacionLote as AsignacionCalculada,
  type LoteDisponible
} from '../lib/repartoLotes'
import { restanteParaLote } from '../../../shared/garantia'

// Mismo criterio de formato que CobroCredito.tsx / VentasScreen.tsx /
// HistorialServiciosScreen.tsx: fecha corta dd/mm/aaaa, para el texto de
// cada lote de compra en los selectores y en el texto guardado por línea.
function formatearFechaCorta(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('es-PY', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

// Disponibilidad neta de un lote para el reparto (sección 5.1 del plan
// técnico): el stock crudo que reporta el servidor, menos lo que ya reservó
// OTRA línea del mismo producto en el carrito sin confirmar. Nunca negativo.
function disponibleNeto(
  cantidadDisponible: number,
  loteId: number,
  reservado?: Map<number, number>
): number {
  const reservadoDeEsteLote = reservado?.get(loteId) ?? 0
  return Math.max(0, cantidadDisponible - reservadoDeEsteLote)
}

// Una porción de la línea que sale de un lote puntual — se traduce 1:1 a un
// Ítem de Venta al confirmar (ver VentaScreen.tsx). `loteTexto` ya resuelto
// acá (este componente es el que tiene los lotes y los proveedores
// cargados), para que la Franja C lo muestre sin tener que recalcularlo.
export interface AsignacionLoteItem {
  compraId: number
  cantidad: number
  loteTexto: string
}

export interface ItemEdicion {
  // Presente solo si se está editando una línea ya agregada al detalle
  // (Franja C) — null si viene de seleccionar un producto nuevo en A1.
  idLinea: number | null
  producto: Producto
  // Cantidad TOTAL de la línea (antes era la cantidad de un único lote).
  cantidad: number
  // Reparto actual entre lotes: 1 o más filas. Vacío para el Empleado
  // (modo calculadora, sin lotes).
  lotes: AsignacionLoteItem[]
  precioUnitario: number | ''
  // Garantía ofrecida al cliente, ÚNICA para toda la línea (no una por
  // lote) — ver nota al principio del archivo.
  garantiaOfrecida: number | ''
}

interface FormularioItemEdicionProps {
  // El producto a configurar: viene de A1 (línea nueva) o de hacer clic en
  // alguna de las filas de C que pertenecen a esa línea (edición). `null` =
  // panel vacío, a la espera.
  itemEnEdicion: ItemEdicion | null
  esAdmin: boolean
  onConfirmar: (item: ItemEdicion) => void
  onCancelarEdicion: () => void
  // Resuelve marcaId -> nombre de marca (o null si no tiene), armado una
  // sola vez en VentaScreen.tsx con useMarcas(token) — mismo patrón que
  // BuscadorProductos.tsx y TablaDetalleVenta.tsx.
  nombreMarca?: (marcaId: number | null) => string | null
  // Cuánto de cada lote (compraId -> cantidad) ya está tomado por OTRAS
  // líneas del mismo producto en la venta sin confirmar (Franja C), calculado
  // en VentaScreen.tsx — ver plan-tecnico-reparto-lotes.md, sección 5.1. Se
  // resta de `cantidadDisponible` de cada lote antes de pasarlo al algoritmo
  // FIFO, para no proponer dos veces el mismo lote entre líneas distintas del
  // mismo producto. Opcional por compatibilidad; de no venir, se asume sin
  // reservas (Map vacío).
  cantidadesReservadas?: Map<number, number>
}

export function FormularioItemEdicion({
  itemEnEdicion,
  esAdmin,
  onConfirmar,
  onCancelarEdicion,
  nombreMarca,
  cantidadesReservadas
}: FormularioItemEdicionProps): React.JSX.Element {
  const { token } = useAuth()
  const [lotesDisponibles, setLotesDisponibles] = useState<LoteDeProducto[]>([])
  const [cargandoLotes, setCargandoLotes] = useState(false)

  // Proveedores, para mostrar su nombre en cada fila de lote (en vez de
  // solo el proveedorId). Se cargan una sola vez: la lista de proveedores
  // del taller es chica y cambia poco, no hace falta recargarla por cada
  // producto elegido.
  const [proveedores, setProveedores] = useState<Proveedor[]>([])
  useEffect(() => {
    let cancelado = false
    // GET /api/proveedores exige sesión desde la corrección de la sección
    // 7.15 (desiciones-alcance.md) — se le pasa el token también acá.
    proveedoresApi.listar(token).then((lista) => {
      if (!cancelado) setProveedores(lista)
    })
    return () => {
      cancelado = true
    }
  }, [token])
  const nombreProveedor = useMemo(() => {
    const mapa = new Map(proveedores.map((p) => [p.id, p.nombre]))
    return (proveedorId: number): string => mapa.get(proveedorId) ?? `Proveedor #${proveedorId}`
  }, [proveedores])

  // Estado editable del formulario, sincronizado con `itemEnEdicion` cada
  // vez que cambia (nuevo producto elegido, o se entra a editar otra línea).
  const [cantidad, setCantidad] = useState<number>(1)
  const [precioUnitario, setPrecioUnitario] = useState<number | ''>('')
  const [garantiaOfrecida, setGarantiaOfrecida] = useState<number | ''>('')

  // Reparto actual entre lotes (algoritmo en lib/repartoLotes.ts) y cuánto
  // de la cantidad pedida todavía no se pudo cubrir con el stock de los
  // lotes (0 = reparto completo).
  const [asignaciones, setAsignaciones] = useState<AsignacionCalculada[]>([])
  const [faltante, setFaltante] = useState(0)

  // Refs para el flujo de navegación con Enter: cantidad -> precio unit. ->
  // garantía -> agregar. El reparto entre lotes ya no requiere elegir nada
  // a mano para poder avanzar (se autocompleta FIFO), así que no hace falta
  // un ref de foco para él — el Administrador entra a cambiar una fila con
  // el mouse o Tab si quiere ajustarla.
  const refCantidad = useRef<HTMLInputElement>(null)
  const refPrecio = useRef<HTMLInputElement>(null)
  const refGarantia = useRef<HTMLInputElement>(null)

  // Foco (y, si corresponde, selección) de Cantidad.
  const enfocarCantidad = (): void => {
    refCantidad.current?.focus()
    refCantidad.current?.select()
  }

  // Lotes disponibles con la forma que pide lib/repartoLotes.ts (solo los
  // campos que el algoritmo necesita, no todo el objeto Compra).
  const lotesParaAlgoritmo = useMemo<LoteDisponible[]>(
    () =>
      lotesDisponibles.map((l) => ({
        id: l.id,
        fecha: l.fecha,
        cantidadDisponible: disponibleNeto(l.cantidadDisponible, l.id, cantidadesReservadas),
        garantiaProveedor: l.garantiaProveedor
      })),
    [lotesDisponibles, cantidadesReservadas]
  )

  useEffect(() => {
    if (!itemEnEdicion) {
      // Panel vacío (recién se agregó/actualizó un ítem, o se canceló la
      // edición): limpiar también los campos editables, para que no quede
      // "pegado" lo último cargado a la vista aunque estén deshabilitados.
      // Este panel (a diferencia de ModalConfirmarCredito.tsx desde Sprint 6)
      // no vive dentro de un <Modal> que se monta/desmonta solo: el panel de
      // edición es parte fija de la Franja B, siempre presente en pantalla,
      // así que nunca se desmonta entre productos — de ahí el reset manual
      // acá en vez de key-remount (evaluado y descartado por el mismo
      // motivo: cambia el ciclo de vida del componente sin que haya un bug
      // real de por medio).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLotesDisponibles([])
      setCantidad(1)
      setPrecioUnitario('')
      setGarantiaOfrecida('')
      setAsignaciones([])
      setFaltante(0)
      return
    }
    setCantidad(itemEnEdicion.cantidad)
    setPrecioUnitario(itemEnEdicion.precioUnitario)
    setGarantiaOfrecida(itemEnEdicion.garantiaOfrecida)

    const esProductoNuevo = itemEnEdicion.idLinea === null

    if (!esAdmin) {
      // El Empleado no ve lotes: foco directo a Cantidad, sin reparto.
      setAsignaciones([])
      setFaltante(0)
      if (esProductoNuevo) window.setTimeout(enfocarCantidad, 0)
      return
    }

    // Semilla para el algoritmo: si se está editando una línea ya agregada,
    // su reparto actual (así no se pisa una elección manual previa al
    // volver a entrar a editarla); si es un producto recién elegido, semilla
    // vacía (reparto FIFO puro).
    const semilla: AsignacionCalculada[] = itemEnEdicion.lotes.map((l) => ({
      loteId: l.compraId,
      cantidad: l.cantidad
    }))

    let cancelado = false
    setCargandoLotes(true)
    productosApi
      .obtener(token, itemEnEdicion.producto.id)
      .then((r) => {
        if (cancelado || !r.ok) return
        const p = r.data
        // Orden por antigüedad (fecha de compra ascendente): el algoritmo
        // FIFO también ordena internamente, pero se mantiene acá además
        // para que las filas se muestren siempre en el mismo orden.
        const disponibles = p.lotes
          .filter((l) => l.cantidadDisponible > 0)
          .sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime())
        setLotesDisponibles(disponibles)

        const lotesAlgoritmo: LoteDisponible[] = disponibles.map((l) => ({
          id: l.id,
          fecha: l.fecha,
          cantidadDisponible: disponibleNeto(l.cantidadDisponible, l.id, cantidadesReservadas),
          garantiaProveedor: l.garantiaProveedor
        }))
        // Recalcular siempre (incluso editando una línea existente) deja
        // que el algoritmo ajuste solo la semilla si algún lote ya no tiene
        // tanta `cantidadDisponible` como cuando se agregó la línea (ver
        // plan-tecnico-reparto-lotes.md, sección 5).
        const resultado = calcularAsignacionFIFO(lotesAlgoritmo, itemEnEdicion.cantidad, semilla)
        setAsignaciones(resultado.asignaciones)
        setFaltante(resultado.faltante)

        if (esProductoNuevo) window.setTimeout(enfocarCantidad, 0)
      })
      .finally(() => {
        if (!cancelado) setCargandoLotes(false)
      })
    return () => {
      cancelado = true
    }
  }, [itemEnEdicion, esAdmin, cantidadesReservadas, token])

  // Cambia la cantidad TOTAL de la línea: recalcula el reparto 100% FIFO
  // desde cero (sin semilla), como dice la sección 5 del plan técnico —
  // "cantidad recién tipeada desde cero: reparte 100% FIFO". La semilla
  // (filas fijadas) es solo para `cambiarLoteDeFila`/`aplicarCambioDeLote`
  // (sección 6, reasignación manual de UNA fila puntual), no para esto:
  // pasar `asignaciones` como semilla acá hacía que cada unidad que se
  // sumaba a la cantidad quedara "congelada" en una fila nueva de a 1,
  // fragmentando el reparto en vez de recalcularlo.
  const cambiarCantidad = (nuevaCantidad: number): void => {
    setCantidad(nuevaCantidad)
    if (!esAdmin) return
    const resultado = calcularAsignacionFIFO(lotesParaAlgoritmo, nuevaCantidad, [])
    setAsignaciones(resultado.asignaciones)
    setFaltante(resultado.faltante)
  }

  // Cambia el lote de una fila puntual del reparto (el Administrador eligió
  // otro lote en el <select> de esa fila) — ver lib/repartoLotes.ts,
  // `aplicarCambioDeLote`, para el detalle del intercambio/reemplazo.
  const cambiarLoteDeFila = (filaIndex: number, nuevoLoteId: number): void => {
    const resultado = aplicarCambioDeLote(
      lotesParaAlgoritmo,
      cantidad,
      asignaciones,
      filaIndex,
      nuevoLoteId
    )
    setAsignaciones(resultado.asignaciones)
    setFaltante(resultado.faltante)
  }

  // Disponible NETO por lote (crudo menos lo reservado por otras líneas, ver
  // sección 5.1 del plan técnico) — el mismo valor que ya usa el algoritmo en
  // `lotesParaAlgoritmo`, expuesto acá como mapa para que la UI (texto del
  // <select>, columna "Disp. lote" y qué opciones se deshabilitan) muestre
  // siempre el número que el algoritmo realmente usa. Mostrar el crudo ahí
  // era la causa de la confusión: un lote con "Disp: 4" en el desplegable
  // podía tener 0 de neto (ya tomado por otra línea sin confirmar) y elegirlo
  // no hacía nada, sin ninguna explicación.
  const disponibleNetoPorLote = useMemo(() => {
    return new Map(lotesParaAlgoritmo.map((l) => [l.id, l.cantidadDisponible]))
  }, [lotesParaAlgoritmo])

  const totalAsignado = asignaciones.reduce((acc, a) => acc + a.cantidad, 0)

  // Garantía máxima que se le puede ofrecer al cliente para esta línea: el
  // mínimo entre las garantías RESTANTES (no crudas) de los lotes YA
  // ASIGNADOS en el reparto actual (no de todos los lotes disponibles del
  // producto, incluya o no el reparto). Un lote sin `garantiaProveedor`
  // (null) no impone techo — mismo criterio que la validación del servidor
  // (`services/ventas.ts`), que solo compara cuando el restante no es null.
  //
  // Corrección de un defecto pre-existente (no es parte del reparto
  // automático en sí, ver `src/shared/garantia.ts`): antes se comparaba
  // contra `garantiaProveedor` crudo, sin descontar el tiempo transcurrido
  // desde `compra.fecha` — HU-06 pide la garantía restante a la fecha de
  // venta.
  const loteMasDebilAsignado = useMemo(() => {
    let minimo: { loteId: number; restante: number } | null = null
    for (const a of asignaciones) {
      const lote = lotesDisponibles.find((l) => l.id === a.loteId)
      if (!lote) continue
      const restante = restanteParaLote(lote, new Date())
      if (restante == null) continue
      if (minimo === null || restante < minimo.restante) {
        minimo = { loteId: lote.id, restante }
      }
    }
    return minimo
  }, [asignaciones, lotesDisponibles])

  const garantiaExcedeLote =
    esAdmin &&
    garantiaOfrecida !== '' &&
    loteMasDebilAsignado !== null &&
    garantiaOfrecida > loteMasDebilAsignado.restante

  // Corrección de bug reportado: el input de Garantía tiene `min={0}`, pero
  // eso no impide tipear un valor negativo (`min` en un <input type="number">
  // solo afecta las flechitas del spinner, no lo que el usuario escribe), y
  // antes nada en `puedeConfirmar` lo bloqueaba — a diferencia de
  // `precioUnitario`, que sí tenía su propio `precioUnitario >= 0`. El
  // servidor (`services/ventas.ts`, `validarForma`) ya rechazaba un valor
  // negativo si llegaba a la API; esto cierra el mismo agujero acá, para que
  // el Administrador reciba el aviso antes de intentar guardar, no recién al
  // fallar la venta completa.
  const garantiaEsNegativa = esAdmin && garantiaOfrecida !== '' && garantiaOfrecida < 0

  const puedeConfirmar =
    itemEnEdicion !== null &&
    cantidad > 0 &&
    (esAdmin
      ? faltante === 0 &&
        asignaciones.length > 0 &&
        precioUnitario !== '' &&
        precioUnitario >= 0 &&
        !garantiaExcedeLote &&
        !garantiaEsNegativa
      : true)

  const confirmar = (e?: FormEvent): void => {
    e?.preventDefault()
    if (!itemEnEdicion || !puedeConfirmar) return

    const lotes: AsignacionLoteItem[] = esAdmin
      ? asignaciones.map((a) => {
          const lote = lotesDisponibles.find((l) => l.id === a.loteId)
          const loteTexto = lote
            ? `#${lote.id} - (${formatearFechaCorta(lote.fecha)}) - ${nombreProveedor(lote.proveedorId)}`
            : `#${a.loteId}`
          return { compraId: a.loteId, cantidad: a.cantidad, loteTexto }
        })
      : []

    onConfirmar({
      ...itemEnEdicion,
      cantidad,
      lotes,
      precioUnitario,
      garantiaOfrecida
    })
  }

  // Enter en Cantidad -> Precio unit. (Administrador) o agrega directo
  // (Empleado, que no tiene precio/garantía editables).
  const onEnterCantidad = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (esAdmin) refPrecio.current?.focus()
    else confirmar()
  }

  const cambiarPrecio = (e: ChangeEvent<HTMLInputElement>): void => {
    const input = e.target
    const cursorPrevio = input.selectionStart ?? input.value.length
    const digitosAntesDelCursor = input.value.slice(0, cursorPrevio).replace(/\D/g, '').length

    const soloDigitos = input.value.replace(/\D/g, '')
    const nuevoPrecio = soloDigitos === '' ? '' : Number(soloDigitos)
    setPrecioUnitario(nuevoPrecio)

    const nuevoFormateado = nuevoPrecio === '' ? '' : gs(nuevoPrecio)
    const nuevaPosicion = posicionTrasNDigitos(nuevoFormateado, digitosAntesDelCursor)
    requestAnimationFrame(() => {
      refPrecio.current?.setSelectionRange(nuevaPosicion, nuevaPosicion)
    })
  }

  const valorPrecio = esAdmin
    ? precioUnitario === ''
      ? ''
      : gs(precioUnitario)
    : itemEnEdicion
      ? `Gs. ${gs(itemEnEdicion.producto.precioBase)}`
      : ''

  // Enter en Precio unit. -> Garantía ofrecida.
  const onEnterPrecio = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    refGarantia.current?.focus()
  }

  // Enter en Garantía ofrecida -> agrega el ítem.
  const onEnterGarantia = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    confirmar()
  }

  const vacio = itemEnEdicion === null

  return (
    <form
      onSubmit={confirmar}
      style={{
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius)',
        padding: 'var(--space-2)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-1)'
      }}
    >
      {/* Fila 1: identificación del producto elegido. */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 'var(--space-1)' }}>
        <Campo label="Producto / repuesto">
          <input
            readOnly
            value={
              vacio
                ? 'Elegí un producto en el buscador...'
                : (() => {
                    const marca = nombreMarca?.(itemEnEdicion.producto.marcaId)
                    return marca
                      ? `${itemEnEdicion.producto.nombre} — ${marca}`
                      : itemEnEdicion.producto.nombre
                  })()
            }
            style={estiloCampoProducto}
          />
        </Campo>
      </div>

      {/* Fila 2: lo que el Administrador (o el Empleado, en modo
          calculadora) completa para agregar la línea al detalle. */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: esAdmin ? '110px 140px 140px 150px' : '110px 140px 150px',
          gap: 'var(--space-1)',
          alignItems: 'end'
        }}
      >
        <Campo label="Cant. total">
          <input
            ref={refCantidad}
            type="number"
            min={1}
            disabled={vacio}
            value={cantidad}
            onChange={(e) => cambiarCantidad(Number(e.target.value))}
            onKeyDown={onEnterCantidad}
            style={{ ...estiloInput, textAlign: 'center' }}
          />
        </Campo>

        <Campo label="Precio unit. (Gs.)">
          <input
            ref={refPrecio}
            type="text"
            inputMode="numeric"
            disabled={vacio || !esAdmin}
            value={valorPrecio}
            onChange={cambiarPrecio}
            onKeyDown={onEnterPrecio}
            placeholder={esAdmin ? '0' : undefined}
            style={{ ...estiloInput, textAlign: 'right' }}
          />
        </Campo>

        {esAdmin && (
          <Campo
            label="Garantía (meses)"
            title="Garantía ofrecida al cliente para toda la línea, aunque el reparto toque varios lotes"
          >
            <input
              ref={refGarantia}
              type="number"
              min={0}
              disabled={vacio}
              value={garantiaOfrecida}
              onChange={(e) =>
                setGarantiaOfrecida(e.target.value === '' ? '' : Number(e.target.value))
              }
              onKeyDown={onEnterGarantia}
              // Placeholder dinámico con el tope de garantía restante entre
              // los lotes ya asignados (Decisiones punto 4 del handoff): solo
              // se ve mientras el campo está vacío, así que no reemplaza el
              // mensaje de error inline (`garantiaExcedeLote`) — uno orienta
              // antes de tipear, el otro corrige si se pasó del tope.
              placeholder={
                loteMasDebilAsignado ? `máx: ${loteMasDebilAsignado.restante} meses` : undefined
              }
              style={estiloInput}
            />
          </Campo>
        )}

        <div style={{ display: 'flex', gap: 6 }}>
          <button type="submit" disabled={!puedeConfirmar} style={estiloBotonPrimario}>
            {itemEnEdicion?.idLinea != null ? 'Actualizar' : 'Agregar'}
          </button>
          {/* Antes solo aparecía editando una línea ya agregada
              (`idLinea != null`); también hace falta al cargar un producto
              nuevo desde A1 (`idLinea === null` pero `itemEnEdicion` ya
              tiene algo), para poder descartarlo sin tener que completarlo. */}
          {!vacio && (
            <button
              type="button"
              onClick={onCancelarEdicion}
              style={estiloBotonSecundario}
              title={
                itemEnEdicion?.idLinea != null
                  ? 'Cancelar edición'
                  : 'Cancelar, no agregar este producto'
              }
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Reparto automático editable entre lotes (solo Administrador): una
          fila por lote afectado, con su propio selector para reasignarlo. */}
      {esAdmin && !vacio && cantidad > 0 && (
        <div
          style={{
            paddingTop: 'var(--space-1)',
            borderTop: '1px solid var(--color-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                color: 'var(--color-text-muted)'
              }}
            >
              Lotes para cubrir el pedido (podés cambiar el lote de cada fila)
            </span>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-muted)' }}>
              {cargandoLotes
                ? 'Cargando lotes...'
                : `${totalAsignado} de ${cantidad} un. asignadas`}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {asignaciones.map((a, idx) => {
              const lote = lotesDisponibles.find((l) => l.id === a.loteId)
              return (
                <div
                  key={`${a.loteId}-${idx}`}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 110px 90px 120px',
                    gap: 6,
                    alignItems: 'end'
                  }}
                >
                  <Campo label={`Lote de compra #${idx + 1}`}>
                    <select
                      value={a.loteId}
                      onChange={(e) => cambiarLoteDeFila(idx, Number(e.target.value))}
                      style={estiloInput}
                    >
                      {lotesDisponibles.map((l) => {
                        const neto = disponibleNetoPorLote.get(l.id) ?? 0
                        // Agotado para este reparto (otra línea sin confirmar
                        // ya se llevó todo lo que quedaba): se deja visible
                        // para que no "desaparezca" de la lista, pero no se
                        // puede elegir — mismo criterio que el bloqueo de
                        // stock insuficiente, ahora a nivel de lote.
                        const agotado = neto <= 0 && a.loteId !== l.id
                        return (
                          <option key={l.id} value={l.id} disabled={agotado}>
                            #{l.id} - ({formatearFechaCorta(l.fecha)}) -{' '}
                            {nombreProveedor(l.proveedorId)} · Disp: {neto}
                            {agotado ? ' (tomado por otra línea)' : ''} · Gar. prov:{' '}
                            {l.garantiaProveedor != null ? `${l.garantiaProveedor} m` : '—'}
                          </option>
                        )
                      })}
                    </select>
                  </Campo>

                  <Campo label="Gar. proveedor">
                    <input
                      readOnly
                      value={lote?.garantiaProveedor != null ? `${lote.garantiaProveedor} m` : '—'}
                      style={{ ...estiloReadOnly, textAlign: 'center' }}
                    />
                  </Campo>

                  <Campo
                    label="Disp. lote"
                    title="Disponible neto: ya descuenta lo reservado por otras líneas sin confirmar de este mismo producto"
                  >
                    <input
                      readOnly
                      value={lote ? (disponibleNetoPorLote.get(lote.id) ?? 0) : '—'}
                      style={{ ...estiloReadOnly, textAlign: 'center' }}
                    />
                  </Campo>

                  <Campo label="Toma de este lote">
                    <input
                      readOnly
                      value={`${a.cantidad} un.`}
                      style={{
                        ...estiloReadOnly,
                        textAlign: 'center',
                        fontWeight: 700,
                        color: 'var(--color-accent)'
                      }}
                    />
                  </Campo>
                </div>
              )
            })}
          </div>

          {!cargandoLotes && lotesDisponibles.length === 0 && (
            <div style={{ fontSize: 12, color: 'var(--color-alert)' }}>
              Este producto no tiene lotes con stock disponible.
            </div>
          )}

          {!cargandoLotes && faltante > 0 && (
            <div style={{ fontSize: 12, color: 'var(--color-alert)' }}>
              Faltan {faltante} unidades: el stock disponible entre todos los lotes no alcanza para
              cubrir {cantidad}.
            </div>
          )}

          {!cargandoLotes && garantiaExcedeLote && loteMasDebilAsignado && (
            <div style={{ fontSize: 12, color: 'var(--color-alert)' }}>
              La garantía ofrecida ({garantiaOfrecida} m) supera la restante del lote #
              {loteMasDebilAsignado.loteId} asignado a esta línea (máx.{' '}
              {loteMasDebilAsignado.restante} m). Bajá la garantía o cambiá de qué lote sale esa
              porción.
            </div>
          )}

          {!cargandoLotes && garantiaEsNegativa && (
            <div style={{ fontSize: 12, color: 'var(--color-alert)' }}>
              La garantía ofrecida no puede ser negativa.
            </div>
          )}
        </div>
      )}
    </form>
  )
}

function Campo({
  label,
  children,
  title
}: {
  label: string
  children: React.ReactNode
  title?: string
}): React.JSX.Element {
  return (
    <label style={{ display: 'block' }} title={title}>
      <span
        style={{
          display: 'block',
          fontSize: 10,
          fontWeight: 700,
          textTransform: 'uppercase',
          color: 'var(--color-text-muted)',
          marginBottom: 1
        }}
      >
        {label}
      </span>
      {children}
    </label>
  )
}

const estiloInput: React.CSSProperties = {
  width: '100%',
  padding: '5px 7px',
  borderRadius: 'var(--radius)',
  border: '1px solid var(--color-border)',
  fontSize: 13
}

const estiloReadOnly: React.CSSProperties = {
  ...estiloInput,
  background: 'var(--color-bg)',
  color: 'var(--color-text-muted)'
}

// El campo "Producto / repuesto" es de solo lectura (no se puede tipear),
// pero a diferencia de los datos secundarios de la tabla de lotes (garantía
// proveedor, disponible), es el dato PRINCIPAL de identificación de la
// línea — por eso usa `--color-text` (oscuro normal) en vez de
// `--color-text-muted`, manteniendo el mismo fondo gris de solo lectura.
const estiloCampoProducto: React.CSSProperties = {
  ...estiloReadOnly,
  color: 'var(--color-text)',
  fontWeight: 600
}

const estiloBotonPrimario: React.CSSProperties = {
  padding: '7px 14px',
  borderRadius: 'var(--radius)',
  border: 'none',
  background: 'var(--color-accent)',
  color: 'var(--color-on-accent)',
  fontWeight: 600,
  fontSize: 13,
  cursor: 'pointer',
  whiteSpace: 'nowrap'
}

const estiloBotonSecundario: React.CSSProperties = {
  padding: '7px 10px',
  borderRadius: 'var(--radius)',
  border: '1px solid var(--color-border)',
  background: 'var(--color-bg)',
  cursor: 'pointer'
}
