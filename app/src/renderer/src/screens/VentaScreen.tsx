// src/renderer/src/screens/VentaScreen.tsx
//
// Ensamblado de la nueva pantalla de Ventas (Sprint 3 — HU-39, HU-40,
// Etapa 3 de plan-tecnico-pantalla-ventas.md). Basada en el prototipo
// HTML de referencia (prototipos/pantalla_de_ventas_taller_automotriz.html).
//
// Estructura modular en 4 franjas (A, B, C, D) + Modales:
//   - Franja A: Búsqueda de Productos (A1) y Cliente + Condición Contado/Crédito (A2).
//   - Franja B: Formulario de edición del ítem seleccionado (manual por lote).
//   - Franja C: Tabla de detalle de ítems de la venta (edición al hacer clic).
//   - Franja D: Footer con totales, método de pago y confirmación.
//   - Modales: FormularioConfirmarCredito, dentro de <Modal> (pago inicial
//              obligatorio > 0 + fecha prevista) y diálogo de éxito con
//              acceso directo al comprobante PDF (HU-21).
//
// Soporte de roles:
//   - Administrador: flujo completo con reparto automático editable entre lotes,
//     precio unitario negociable, garantía, condición de crédito y confirmación final.
//   - Empleado: modo calculadora (HU-17), ve totales a precio de venta sin opción de confirmar.
//
// Actualizado en Sprint 4 (HU-40 actualizada — ver context/03-gestion-proyecto/
// plan-tecnico-reparto-lotes.md, sección 7.3): FormularioItemEdicion.tsx ya no
// confirma un único lote por línea sino un reparto (`ItemEdicion.lotes`, 1 o más
// filas). `LineaVenta` (Franja C) NO cambia de forma — sigue siendo "una fila =
// un lote" — lo que cambia es que varias filas pueden compartir `idLinea` (una
// por cada lote del reparto de esa línea de producto). Ver handleConfirmarItem,
// handleEditarItem y handleEliminarItem más abajo.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../data/AuthContext'
import { useStockAlert } from '../data/StockAlertContext'
import { ventasApi } from '../api/ventas'
import { productosApi } from '../api/productos'
import { useMarcas } from '../api/hooks'
import type { Cliente, Producto, TipoPago, VentaInput } from '../api/types'
import { BuscadorProductos } from '../components/BuscadorProductos'
import { PanelClienteCondicion } from '../components/PanelClienteCondicion'
import {
  FormularioItemEdicion,
  type ItemEdicion,
  type AsignacionLoteItem
} from '../components/FormularioItemEdicion'
import { TablaDetalleVenta, type LineaVenta } from '../components/TablaDetalleVenta'
import { FooterVenta, type MetodoPago } from '../components/FooterVenta'
import {
  FormularioConfirmarCredito,
  type DatosConfirmacionCredito
} from '../components/ModalConfirmarCredito'
import { Modal } from '../components/Modal'

// Mismo criterio de formato que CobroCredito.tsx / VentasScreen.tsx /
// HistorialServiciosScreen.tsx / TablaDetalleVenta.tsx / FooterVenta.tsx:
// moneda local (Gs.) con separador de miles.
function gs(valor: number | string): string {
  return Number(valor).toLocaleString('es-PY')
}

interface VentaExitosaInfo {
  id: number
  total: number
  tipoPago: TipoPago
  // Solo tiene sentido cuando tipoPago === 'Crédito' (el pago inicial que se
  // cargó en ModalConfirmarCredito); permite mostrar también el saldo que
  // queda pendiente en el modal de éxito.
  montoInicial?: number
  // Productos vendidos en esta venta que, después de descontar el stock,
  // quedaron en su stock mínimo o por debajo — se resuelve consultando cada
  // producto recién después de guardar (ver ejecutarRegistroVenta).
  productosStockBajo: { nombre: string; stock: number; stockMinimo: number }[]
}

export function VentaScreen(): React.JSX.Element {
  const { usuario, token } = useAuth()
  const esAdmin = usuario?.rol === 'Administrador'
  const { refrescar: refrescarStockAlert } = useStockAlert()

  // Marcas, para resolver marcaId -> nombre en toda la pantalla (A1, B y C).
  // Mismo criterio que StockScreen.tsx: se pide una sola vez al entrar y se
  // arma un mapa local, en vez de que cada componente pida su propia copia.
  const marcas = useMarcas(token)
  const nombreMarca = useMemo(() => {
    const mapa = new Map(marcas.datos.map((m) => [m.id, m.nombre]))
    return (marcaId: number | null): string | null =>
      marcaId == null ? null : (mapa.get(marcaId) ?? null)
  }, [marcas.datos])

  // --- Estado de la venta ---
  const [tipoPago, setTipoPago] = useState<TipoPago>('Contado')
  const [cliente, setCliente] = useState<Cliente | null>(null)
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('Efectivo')
  const [items, setItems] = useState<LineaVenta[]>([])

  // Contador para generar IDs únicos de fila en la tabla de detalle
  const siguienteIdLinea = useRef(1)

  // --- Estado de edición de ítem (Franja B) ---
  const [itemEnEdicion, setItemEnEdicion] = useState<ItemEdicion | null>(null)
  const [idLineaEditando, setIdLineaEditando] = useState<number | null>(null)

  // --- Estado de modales y proceso de guardado ---
  const [modalCreditoAbierto, setModalCreditoAbierto] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ventaExitosa, setVentaExitosa] = useState<VentaExitosaInfo | null>(null)

  // Enter en el modal de venta exitosa equivale a "Aceptar / Nueva venta"
  // (reportado 20/12/2026). Este modal no usa el componente compartido
  // Modal.tsx (no es un formulario con campos, no aplica
  // useNavegacionConEnter) ni tampoco Modal.tsx en sí, así que no hereda
  // su manejo de teclado: se agrega acá un listener puntual, mismo patrón
  // que el de Escape en Modal.tsx.
  useEffect(() => {
    if (!ventaExitosa) return
    const manejar = (e: KeyboardEvent): void => {
      if (e.key !== 'Enter') return
      // Si el foco está en "Imprimir comprobante PDF", Enter ya lo activa
      // de forma nativa (es un <button>) — no hace falta ni conviene
      // duplicarlo cerrando el modal al mismo tiempo.
      const activo = document.activeElement
      if (activo instanceof HTMLButtonElement && activo.textContent?.includes('Imprimir')) return
      setVentaExitosa(null)
    }
    document.addEventListener('keydown', manejar)
    return () => document.removeEventListener('keydown', manejar)
  }, [ventaExitosa])

  // Se incrementa después de cada venta registrada para forzar a
  // BuscadorProductos (Franja A1) a volver a pedir el catálogo: su stock
  // quedaba desactualizado hasta cambiar de pantalla y volver.
  const [refrescarCatalogo, setRefrescarCatalogo] = useState(0)

  // --- Total a pagar ---
  const total = useMemo(
    () => items.reduce((acc, it) => acc + it.cantidad * it.precioUnitario, 0),
    [items]
  )

  // Disponibilidad real de cada lote para la línea en edición (hallazgo del
  // 03/12/2026, plan-tecnico-reparto-lotes.md sección 5.1): el servidor
  // recién descuenta stock al registrar la Venta (POST /api/ventas), así que
  // mientras se arma el detalle acá hay que descontar "a mano" lo que ya
  // tomaron las OTRAS filas de `items` del mismo producto -si no, dos líneas
  // separadas del mismo producto (ver sección 7.3: elegirlo de nuevo crea una
  // línea nueva, no se fusiona) pueden terminar proponiendo el mismo lote dos
  // veces. Se agrupa por `compraId` sumando `cantidad`, excluyendo las filas
  // que pertenecen a la línea que se está editando (mismo `idLinea`) para no
  // restarse contra sí misma al reabrirla (equivalente al `excludeItemId` del
  // prototipo de referencia).
  const cantidadesReservadas = useMemo<Map<number, number>>(() => {
    const reservado = new Map<number, number>()
    if (!itemEnEdicion) return reservado
    const productoId = itemEnEdicion.producto.id
    const idLineaActual = itemEnEdicion.idLinea
    for (const it of items) {
      if (it.producto.id !== productoId) continue
      if (it.idLinea === idLineaActual) continue
      if (it.compraId === '') continue
      const previo = reservado.get(it.compraId) ?? 0
      reservado.set(it.compraId, previo + it.cantidad)
    }
    return reservado
  }, [items, itemEnEdicion])

  // Selección de producto en A1 -> carga en Franja B como ítem nuevo.
  // `lotes: []` (sin semilla): FormularioItemEdicion.tsx arma el reparto FIFO
  // puro apenas carga los lotes del producto (ver plan-tecnico-reparto-lotes.md,
  // sección 5).
  const handleSeleccionarProducto = (producto: Producto): void => {
    setItemEnEdicion({
      idLinea: null,
      producto,
      cantidad: 1,
      lotes: [],
      precioUnitario: Number(producto.precioBase),
      garantiaOfrecida: ''
    })
    setIdLineaEditando(null)
  }

  // Clic en fila de C -> carga en Franja B para editar.
  //
  // Ajuste Sprint 4 (plan-tecnico-reparto-lotes.md, sección 7.3): como ahora
  // una línea de producto puede ocupar VARIAS filas de `items` (una por lote
  // del reparto), hay que juntar TODAS las filas que comparten `linea.idLinea`
  // -no solo la que se clickeó- para reconstruir el `ItemEdicion` completo:
  // `cantidad` = suma de esas filas y `lotes` = una `AsignacionLoteItem` por
  // fila. Así Franja B vuelve a mostrar el reparto completo de la línea.
  const handleEditarItem = (linea: LineaVenta): void => {
    const filasDeLaLinea = items.filter((it) => it.idLinea === linea.idLinea)
    const cantidadTotal = filasDeLaLinea.reduce((acc, f) => acc + f.cantidad, 0)
    const lotes: AsignacionLoteItem[] = filasDeLaLinea.map((f) => ({
      compraId: Number(f.compraId),
      cantidad: f.cantidad,
      loteTexto: f.loteTexto ?? `Lote #${f.compraId}`
    }))

    setItemEnEdicion({
      idLinea: linea.idLinea,
      producto: linea.producto,
      cantidad: cantidadTotal,
      lotes,
      precioUnitario: linea.precioUnitario,
      garantiaOfrecida: linea.garantiaOfrecida
    })
    setIdLineaEditando(linea.idLinea)
  }

  // Cancelar edición en Franja B
  const handleCancelarEdicion = (): void => {
    setItemEnEdicion(null)
    setIdLineaEditando(null)
  }

  // Confirmar ítem en Franja B (agregar o actualizar).
  //
  // Ajuste Sprint 4 (plan-tecnico-reparto-lotes.md, sección 7.3): una línea
  // con N asignaciones de lote (`item.lotes`) se traduce en N filas de
  // `items`, todas con el mismo `idLinea`, repitiendo producto, precio y
  // garantía en cada una -reemplazando TODAS las filas que ya compartían ese
  // `idLinea` si se estaba editando una línea existente (0 filas si es
  // nueva). El Empleado (modo calculadora, HU-17) no tiene reparto -`item.lotes`
  // viene vacío- y se arma una única fila sin lote, igual que antes.
  const handleConfirmarItem = (item: ItemEdicion): void => {
    const precio =
      typeof item.precioUnitario === 'number' && item.precioUnitario >= 0
        ? item.precioUnitario
        : Number(item.producto.precioBase)

    const idLinea = item.idLinea ?? siguienteIdLinea.current++

    const nuevasFilas: LineaVenta[] =
      item.lotes.length > 0
        ? item.lotes.map((asignacion) => ({
            idLinea,
            producto: item.producto,
            compraId: asignacion.compraId,
            loteTexto: asignacion.loteTexto,
            cantidad: asignacion.cantidad,
            precioUnitario: precio,
            garantiaOfrecida: item.garantiaOfrecida
          }))
        : [
            {
              idLinea,
              producto: item.producto,
              compraId: '',
              loteTexto: null,
              cantidad: item.cantidad,
              precioUnitario: precio,
              garantiaOfrecida: item.garantiaOfrecida
            }
          ]

    setItems((prev) => [...prev.filter((linea) => linea.idLinea !== idLinea), ...nuevasFilas])

    setItemEnEdicion(null)
    setIdLineaEditando(null)
  }

  // Eliminar fila de Franja C.
  //
  // Nota Sprint 4 (plan-tecnico-reparto-lotes.md, sección 7.3, último punto):
  // el filtro por igualdad de `idLinea` ya borra TODAS las filas que
  // comparten esa línea (antes solo podía haber una por `idLinea`, así que el
  // comportamiento no cambia en los hechos, pero ahora "eliminar" borra
  // conceptualmente la línea completa del producto, no un lote suelto).
  const handleEliminarItem = (idLinea: number): void => {
    setItems((prev) => prev.filter((it) => it.idLinea !== idLinea))
    if (idLineaEditando === idLinea) {
      setItemEnEdicion(null)
      setIdLineaEditando(null)
    }
  }

  // Cancelar venta completa
  const handleCancelarVenta = (): void => {
    if (items.length === 0 && !itemEnEdicion) return
    if (window.confirm('¿Seguro que querés cancelar y limpiar esta venta?')) {
      setItems([])
      setItemEnEdicion(null)
      setIdLineaEditando(null)
      setCliente(null)
      setTipoPago('Contado')
      setError(null)
    }
  }

  // Disparo al pulsar "Guardar venta"
  const handleIntentarGuardar = (): void => {
    // Si hay un producto cargado en Franja B (nuevo o en edición) sin
    // confirmar, se avisa en vez de guardar "a medias" o de dejar el botón
    // deshabilitado sin explicación (antes `puedeGuardar` lo bloqueaba en
    // silencio: apretar el botón no hacía nada).
    if (itemEnEdicion !== null) {
      setError(
        'Terminá de agregar (o cancelá) el producto cargado en el formulario antes de guardar la venta.'
      )
      return
    }

    if (items.length === 0) {
      setError('Agregá al menos un producto a la venta.')
      return
    }

    if (tipoPago === 'Crédito') {
      if (!cliente) {
        setError(
          'Una venta a crédito debe estar asociada a un cliente registrado (seleccioná uno en Franja A2).'
        )
        return
      }
      setModalCreditoAbierto(true)
    } else {
      void ejecutarRegistroVenta()
    }
  }

  // Envío a la API
  const ejecutarRegistroVenta = async (datosCredito?: DatosConfirmacionCredito): Promise<void> => {
    if (!token) {
      setError('No hay sesión activa.')
      return
    }

    if (items.length === 0) {
      setError('No hay productos agregados a la venta.')
      return
    }

    if (tipoPago === 'Crédito' && !cliente) {
      setError('Una venta a crédito debe estar asociada a un cliente registrado.')
      return
    }

    setError(null)
    setGuardando(true)

    const input: VentaInput = {
      clienteId: cliente?.id ?? null,
      metodoPago,
      tipoPago,
      fechaPagoPrevista: datosCredito ? datosCredito.fechaPagoPrevista : null,
      pagoInicial: datosCredito
        ? {
            monto: datosCredito.montoInicial,
            metodoPago: datosCredito.metodoPagoInicial
          }
        : null,
      items: items.map((it) => ({
        productoId: it.producto.id,
        compraId: Number(it.compraId),
        cantidad: it.cantidad,
        precioUnitario: it.precioUnitario,
        garantiaOfrecida: it.garantiaOfrecida === '' ? null : Number(it.garantiaOfrecida)
      }))
    }

    try {
      const res = await ventasApi.registrar(token, input)
      setGuardando(false)

      if (!res.ok) {
        setError(res.error.message)
        return
      }

      // Venta registrada con éxito
      refrescarStockAlert()
      setRefrescarCatalogo((n) => n + 1) // Franja A1: que vuelva a pedir el catálogo
      setModalCreditoAbierto(false)

      // Chequeo de stock bajo tras la venta: se consulta cada producto
      // vendido (una sola vez por producto distinto, no por línea) para ver
      // si quedó en su stock mínimo o por debajo, y avisar en el modal de
      // éxito. Si esta consulta puntual falla, no bloquea el aviso de venta
      // exitosa — la venta ya se guardó igual.
      const productosUnicos = Array.from(
        new Map(items.map((it) => [it.producto.id, it.producto])).values()
      )
      const productosStockBajo: { nombre: string; stock: number; stockMinimo: number }[] = []
      await Promise.all(
        productosUnicos.map(async (p) => {
          const r = await productosApi.obtener(token, p.id)
          // Ver comentario arriba: si falla, no interrumpe el flujo de éxito.
          if (!r.ok) return
          const actualizado = r.data
          const stockMinimo = actualizado.stockMinimo
          if (stockMinimo != null && actualizado.stock <= stockMinimo) {
            productosStockBajo.push({
              nombre: actualizado.nombre,
              stock: actualizado.stock,
              stockMinimo
            })
          }
        })
      )

      setVentaExitosa({
        id: res.data.id,
        total,
        tipoPago,
        montoInicial: datosCredito ? datosCredito.montoInicial : undefined,
        productosStockBajo
      })

      // Limpia el formulario para la siguiente venta
      setItems([])
      setItemEnEdicion(null)
      setIdLineaEditando(null)
      setCliente(null)
      setTipoPago('Contado')
    } catch {
      setGuardando(false)
      setError('Ocurrió un error inesperado al registrar la venta.')
    }
  }

  // `itemEnEdicion` y "Crédito sin cliente" NO entran acá a propósito:
  // un botón disabled no dispara onClick, así que si cualquiera de esos
  // dos casos bloqueara `puedeGuardar`, apretar "Guardar venta" no hacía
  // nada (ni error, ni acción) — mismo problema en ambos casos. El botón
  // queda habilitado siempre que haya ítems y no se esté guardando, y el
  // aviso correspondiente se muestra adentro de `handleIntentarGuardar`
  // (banner de error): sin ítems, producto sin confirmar en Franja B,
  // crédito sin cliente.
  const puedeGuardar = items.length > 0 && !guardando

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-2)',
        height: '100%',
        minHeight: '100%'
      }}
    >
      {/* Encabezado contextual */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 20 }}>Venta de repuestos y productos</h2>
          <p style={{ margin: '2px 0 0 0', fontSize: 13, color: 'var(--color-text-muted)' }}>
            {esAdmin
              ? 'Flujo completo: cliente, selección manual de lote, precio editable y confirmación.'
              : 'Modo calculadora: el Empleado solo calcula presupuestos a precio de venta.'}
          </p>
        </div>
      </div>

      {/* Banner de error
          Flotante (position: fixed) para que se vea sin importar el scroll:
          los errores más frecuentes se disparan desde Franja D (al final del
          flujo vertical), con la pantalla scrolleada hacia abajo, y antes
          quedaban fuera de la vista sin ningún indicio visual.
          z-index 50: por debajo del modal de confirmación de crédito (60,
          vía <Modal>) y del modal de Venta exitosa (70), porque esos dos
          son interacciones que el usuario tiene que resolver antes de ver
          cualquier otra cosa. */}
      {error && (
        <div
          role="alert"
          style={{
            position: 'fixed',
            top: 16,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 50,
            width: 'min(560px, 90vw)',
            padding: '7px 12px',
            background: 'var(--color-alert-bg)',
            color: 'var(--color-alert)',
            border: '1px solid var(--color-alert)',
            borderRadius: 'var(--radius)',
            boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
            fontSize: 13,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 'var(--space-2)'
          }}
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            style={{
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              color: 'var(--color-alert)',
              fontWeight: 'bold',
              fontSize: 14,
              flexShrink: 0
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* =====================================================================
           FRANJA A: Búsqueda de Productos (A1) y Cliente + Condición (A2)
           ===================================================================== */}
      <section
        aria-label="Franja A: Búsqueda y Cliente"
        style={{
          display: 'grid',
          gridTemplateColumns: '7fr 5fr',
          gap: 'var(--space-2)',
          height: 268,
          flexShrink: 0
        }}
      >
        <BuscadorProductos
          onSeleccionar={handleSeleccionarProducto}
          refrescarTrigger={refrescarCatalogo}
          nombreMarca={nombreMarca}
          // Un producto con stock 0 no tiene ningún lote con cantidad
          // disponible, así que elegirlo acá nunca termina en una venta
          // posible (la Franja B queda sin lote para elegir y el botón
          // "Agregar" no se habilita) — mejor no ofrecerlo como opción.
          soloConStock
        />
        <PanelClienteCondicion
          tipoPago={tipoPago}
          onCambiarTipoPago={setTipoPago}
          clienteSeleccionado={cliente}
          onSeleccionarCliente={setCliente}
        />
      </section>

      {/* =====================================================================
           FRANJA B: Formulario de edición del ítem seleccionado
           ===================================================================== */}
      <section aria-label="Franja B: Datos del producto seleccionado" style={{ flexShrink: 0 }}>
        <FormularioItemEdicion
          itemEnEdicion={itemEnEdicion}
          esAdmin={esAdmin}
          onConfirmar={handleConfirmarItem}
          onCancelarEdicion={handleCancelarEdicion}
          nombreMarca={nombreMarca}
          cantidadesReservadas={cantidadesReservadas}
        />
      </section>

      {/* =====================================================================
           FRANJA C: Tabla con los ítems en el detalle de la venta
           ===================================================================== */}
      <section
        aria-label="Franja C: Detalle de venta"
        style={{
          flex: 1,
          minHeight: 260,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
      >
        <TablaDetalleVenta
          items={items}
          idLineaEditando={idLineaEditando}
          esAdmin={esAdmin}
          onEditar={handleEditarItem}
          onEliminar={handleEliminarItem}
          nombreMarca={nombreMarca}
        />
      </section>

      {/* =====================================================================
           FRANJA D: Footer de totales, método de pago y acciones
           ===================================================================== */}
      <FooterVenta
        esAdmin={esAdmin}
        total={total}
        metodoPago={metodoPago}
        onCambiarMetodoPago={setMetodoPago}
        puedeGuardar={puedeGuardar}
        guardando={guardando}
        onGuardar={handleIntentarGuardar}
        onCancelar={handleCancelarVenta}
      />

      {/* Modal: Confirmación de venta a Crédito (Pago Inicial + Fecha Prevista).
          Sprint 6: migrado a <Modal> (overlay/×/Esc compartidos) — se monta
          solo mientras modalCreditoAbierto es true, así FormularioConfirmarCredito
          arranca siempre con estado limpio (ver comentario en ese archivo). */}
      {modalCreditoAbierto && (
        <Modal
          titulo="Venta a crédito — pago inicial"
          ancho={400}
          onCerrar={() => setModalCreditoAbierto(false)}
        >
          <FormularioConfirmarCredito
            total={total}
            confirmando={guardando}
            onConfirmar={(datos) => void ejecutarRegistroVenta(datos)}
            onCancelar={() => setModalCreditoAbierto(false)}
          />
        </Modal>
      )}

      {/* Modal: Venta exitosa con descarga de comprobante en PDF */}
      {ventaExitosa && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 70
          }}
        >
          <div
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius)',
              padding: 'var(--space-4)',
              width: 440,
              maxWidth: '90%',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-3)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.2)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '50%',
                  background: 'var(--color-ok-bg)',
                  color: 'var(--color-ok)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 20,
                  fontWeight: 'bold',
                  flexShrink: 0
                }}
              >
                ✓
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 16 }}>¡Venta registrada con éxito!</h3>
                <p style={{ margin: '2px 0 0 0', fontSize: 13, color: 'var(--color-text-muted)' }}>
                  Comprobante #{ventaExitosa.id} • Condición: {ventaExitosa.tipoPago}
                </p>
              </div>
            </div>

            <div
              style={{
                background: 'var(--color-bg)',
                borderRadius: 'var(--radius)',
                padding: 'var(--space-3)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6
              }}
            >
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
                  Total de la venta:
                </span>
                <span style={{ fontSize: 22, fontWeight: 'bold', color: 'var(--color-accent)' }}>
                  Gs. {gs(ventaExitosa.total)}
                </span>
              </div>

              {ventaExitosa.tipoPago === 'Crédito' && ventaExitosa.montoInicial != null && (
                <>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline'
                    }}
                  >
                    <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                      Pago inicial:
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>
                      Gs. {gs(ventaExitosa.montoInicial)}
                    </span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline'
                    }}
                  >
                    <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                      Saldo pendiente:
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-alert)' }}>
                      Gs. {gs(Math.max(0, ventaExitosa.total - ventaExitosa.montoInicial))}
                    </span>
                  </div>
                </>
              )}
            </div>

            {ventaExitosa.productosStockBajo.length > 0 && (
              <div
                style={{
                  background: 'var(--color-alert-bg)',
                  border: '1px solid var(--color-alert)',
                  borderRadius: 'var(--radius)',
                  padding: 'var(--space-2)',
                  fontSize: 12,
                  color: 'var(--color-text)'
                }}
              >
                <strong>⚠ Stock bajo:</strong> quedaron en su stock mínimo o por debajo:
                <ul style={{ margin: '4px 0 0 0', paddingLeft: 'var(--space-3)' }}>
                  {ventaExitosa.productosStockBajo.map((p) => (
                    <li key={p.nombre}>
                      {p.nombre} (stock: {p.stock} - min: {p.stockMinimo})
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 'var(--space-2)',
                marginTop: 4
              }}
            >
              <button
                type="button"
                onClick={() => {
                  void ventasApi.abrirComprobante(token, ventaExitosa.id)
                }}
                style={{
                  padding: '8px 14px',
                  borderRadius: 'var(--radius)',
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-surface)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                📄 Imprimir comprobante PDF
              </button>
              <button
                type="button"
                onClick={() => setVentaExitosa(null)}
                style={{
                  padding: '8px 16px',
                  borderRadius: 'var(--radius)',
                  border: 'none',
                  background: 'var(--color-accent)',
                  color: 'var(--color-on-accent)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Aceptar / Nueva venta
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
