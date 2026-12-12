// src/renderer/src/screens/StockScreen.tsx
//
// Control de stock: consulta y filtrado de productos (HU-02 a HU-05, HU-08).
// El stock de cada producto es la suma de sus lotes de compra (ver
// entidades-dominio.md, secciones 5 y 14): el detalle por lote se pide a
// demanda (GET /api/productos/:id) al expandir una fila.
//
// Sprint 4, punto 2 (pedido del dueño: "menos sobrecarga visual"): la
// edición de un producto, el alta de un producto nuevo y la edición de un
// lote ya no son formularios siempre visibles dentro de la pantalla sino
// modales. El alta de una compra (lote) vive únicamente en CompraScreen.tsx.
// El alta de producto nuevo se mantiene accesible desde acá, en modal, hasta
// que el dueño confirme si la quiere solo desde Compras.

import { Fragment, useEffect, useState } from 'react'
import { useCategorias, useMarcas, useProductos, useProveedores } from '../api/hooks'
import { productosApi } from '../api/productos'
import { comprasApi } from '../api/compras'
import { useAuth } from '../data/AuthContext'
import { urlPdfListadoStock, visualizarPdf, ApiClientError } from '../api/client'
import { useStockAlert } from '../data/StockAlertContext'
import type { LoteDeProducto, Proveedor, Producto } from '../api/types'
import { Modal } from '../components/Modal'
import { FormularioEdicionLote } from '../components/FormularioEdicionLote'
import { FormularioEdicionProducto } from '../components/FormularioEdicionProducto'
import { FormularioProductoNuevo } from '../components/FormularioProductoNuevo'
import {
  Campo,
  MensajeError,
  Panel,
  estiloBotonPeligro,
  estiloBotonPrincipal,
  estiloBotonSecundario,
  estiloInput
} from '../components/formularioBase'

// --- Detalle de lotes de un producto (a demanda) -------------------------

function DetalleLotes({
  productoId,
  proveedores,
  onProveedorCreado,
  onCambioStock
}: {
  productoId: number
  proveedores: Proveedor[]
  onProveedorCreado: () => void
  onCambioStock: () => void
}) {
  const { token, usuario } = useAuth()
  // Defensa adicional en el cliente (el servidor ya exige rol Administrador
  // en POST/PATCH/DELETE /api/compras, ver routes/compras.ts): el Empleado
  // no debería ni ver los botones de Editar/Eliminar lote, mismo criterio ya
  // aplicado a precioCompra más abajo (HU-36, Sprint 4, punto 9).
  const esAdmin = usuario?.rol === 'Administrador'
  const [lotes, setLotes] = useState<LoteDeProducto[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)
  // Lote que se está editando en el modal (null = modal cerrado).
  const [loteEditando, setLoteEditando] = useState<LoteDeProducto | null>(null)
  // Lote cuyo borrado se está confirmando en el modal (null = modal
  // cerrado). `errorAccion` es independiente de `error` porque ese gatea el
  // render de toda la tabla; un error al eliminar un lote puntual no debe
  // taparla.
  const [confirmandoBajaId, setConfirmandoBajaId] = useState<number | null>(null)
  const [eliminando, setEliminando] = useState(false)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)

  const eliminarLote = async (id: number) => {
    setEliminando(true)
    setErrorAccion(null)
    try {
      await comprasApi.eliminar(token, id)
      setConfirmandoBajaId(null)
      setRecarga((n) => n + 1)
      onCambioStock()
    } catch (err) {
      setErrorAccion(err instanceof ApiClientError ? err.message : 'No se pudo eliminar el lote.')
    } finally {
      setEliminando(false)
    }
  }

  useEffect(() => {
    let cancelado = false
    productosApi.obtener(token, productoId).then((r) => {
      if (cancelado) return
      if (r.ok) setLotes(r.data.lotes)
      else setError(r.error.message)
    })
    return () => {
      cancelado = true
    }
  }, [productoId, recarga, token])

  const nombreProveedor = (id: number) => proveedores.find((p) => p.id === id)?.nombre ?? `#${id}`

  if (error) return <MensajeError mensaje={error} />
  if (lotes === null)
    return <p style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>Cargando lotes…</p>

  if (lotes.length === 0) {
    return (
      <p style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>
        Sin lotes con stock disponible.
      </p>
    )
  }

  return (
    <>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
        <thead>
          <tr style={{ color: 'var(--color-text-muted)', textAlign: 'left' }}>
            <th style={{ padding: '4px 8px 4px 0' }}>Proveedor</th>
            <th style={{ padding: 4 }}>Fecha</th>
            <th style={{ padding: 4 }}>Disponible</th>
            <th style={{ padding: 4 }}>Precio compra</th>
            <th style={{ padding: 4 }}>Garantía proveedor (meses)</th>
            <th style={{ padding: 4 }}>Factura</th>
            <th style={{ padding: 4 }} />
          </tr>
        </thead>
        <tbody>
          {lotes.map((lote) => (
            <Fragment key={lote.id}>
              <tr style={{ borderTop: '1px solid var(--color-border)' }}>
                <td style={{ padding: '4px 8px 4px 0' }}>{nombreProveedor(lote.proveedorId)}</td>
                <td className="font-data" style={{ padding: 4 }}>
                  {lote.fecha}
                </td>
                <td className="font-data" style={{ padding: 4 }}>
                  {lote.cantidadDisponible}
                </td>
                <td className="font-data" style={{ padding: 4 }}>
                  {/* precioCompra solo llega si quien pregunta es Administrador
                      (HU-36, Sprint 4, punto 9) — ver routes/productos.ts. */}
                  {lote.precioCompra === undefined
                    ? '—'
                    : Number(lote.precioCompra).toLocaleString('es-PY')}
                </td>
                <td style={{ padding: 4 }}>
                  {lote.garantiaProveedor ? `${lote.garantiaProveedor} meses` : '—'}
                </td>
                <td style={{ padding: 4 }}>{lote.factura ?? '—'}</td>
                <td style={{ padding: 4, textAlign: 'right' }}>
                  {!esAdmin ? (
                    <span style={{ color: 'var(--color-text-muted)' }}>—</span>
                  ) : (
                    <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                      <button
                        onClick={() => setLoteEditando(lote)}
                        style={{ ...estiloBotonSecundario, padding: '2px 8px', fontSize: 11 }}
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => {
                          setConfirmandoBajaId(lote.id)
                          setErrorAccion(null)
                        }}
                        style={estiloBotonPeligro}
                      >
                        Eliminar
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>

      {/* Se monta solo al abrir, así el formulario toma el foco inicial.
          `esAdmin` es una segunda barrera: sin botón visible no debería
          llegar a setearse loteEditando, pero no cuesta nada reforzarlo. */}
      {esAdmin && loteEditando && (
        <Modal titulo="Editar lote de compra" ancho={760} onCerrar={() => setLoteEditando(null)}>
          <FormularioEdicionLote
            lote={loteEditando}
            proveedores={proveedores}
            onProveedorCreado={onProveedorCreado}
            onCerrar={() => setLoteEditando(null)}
            onGuardado={() => {
              setRecarga((n) => n + 1)
              onCambioStock()
            }}
          />
        </Modal>
      )}
      {/* Mismo refuerzo que el modal de edición de arriba: `esAdmin` además
          del botón oculto. Sprint 5, punto 1: antes era una confirmación
          inline en la fila; se reemplaza por un modal (reutilizando
          `Modal.tsx`) para no poder confirmar un clic sin querer y para
          bloquear el resto de la pantalla mientras se decide. */}
      {esAdmin && confirmandoBajaId !== null && (
        <Modal
          titulo="Eliminar lote"
          ancho={420}
          onCerrar={() => {
            setConfirmandoBajaId(null)
            setErrorAccion(null)
          }}
        >
          <p style={{ margin: 0, fontSize: 13 }}>
            ¿Eliminar este lote de compra? Esta acción no se puede deshacer.
          </p>
          {errorAccion && <MensajeError mensaje={errorAccion} />}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 'var(--space-2)',
              marginTop: 'var(--space-3)'
            }}
          >
            <button
              onClick={() => {
                setConfirmandoBajaId(null)
                setErrorAccion(null)
              }}
              style={estiloBotonSecundario}
            >
              Cancelar
            </button>
            <button
              onClick={() => eliminarLote(confirmandoBajaId)}
              disabled={eliminando}
              style={estiloBotonPeligro}
            >
              {eliminando ? 'Eliminando...' : 'Sí, eliminar'}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}

// --- Filtro tipo "chip" (checkbox con apariencia de botón) --------------
//
// El estado "activo" se ve en el propio chip (borde y fondo de acento), no
// solo en el tilde del checkbox. `colorActivo` deja usar el color de alerta
// para "Solo stock bajo", coherente con el badge rojo de la tabla.
function FiltroToggle({
  checked,
  onChange,
  children,
  colorActivo = 'accent'
}: {
  checked: boolean
  onChange: (valor: boolean) => void
  children: React.ReactNode
  colorActivo?: 'accent' | 'alert'
}): React.JSX.Element {
  const color = colorActivo === 'alert' ? 'var(--color-alert)' : 'var(--color-accent)'
  const fondo =
    colorActivo === 'alert'
      ? 'var(--color-alert-bg)'
      : 'rgba(227, 139, 41, 0.12)' /* tinte de --color-accent */

  return (
    <label
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        fontSize: 12,
        padding: '0 10px',
        height: 31 /* misma altura que los <input>/<select> de al lado */,
        borderRadius: 'var(--radius)',
        border: `1px solid ${checked ? color : 'var(--color-border)'}`,
        background: checked ? fondo : 'var(--color-surface)',
        color: checked ? color : 'var(--color-text)',
        fontWeight: checked ? 600 : 400,
        cursor: 'pointer',
        userSelect: 'none',
        whiteSpace: 'nowrap'
      }}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{ accentColor: color }}
      />
      {children}
    </label>
  )
}

// --- Pantalla principal ---------------------------------------------------

// Cantidad fija de productos por página (paginación procesada en el
// backend, ver routes/productos.ts).
const PRODUCTOS_POR_PAGINA = 20

export function StockScreen() {
  const [categoriaId, setCategoriaId] = useState<number | ''>('')
  const [q, setQ] = useState('')
  const [soloConStock, setSoloConStock] = useState(false)
  const [verStockBajo, setVerStockBajo] = useState(false)
  const [pagina, setPagina] = useState(1)
  const [expandido, setExpandido] = useState<number | null>(null)
  // Producto que se está editando en el modal (null = modal cerrado).
  const [productoEditando, setProductoEditando] = useState<Producto | null>(null)
  const [altaAbierta, setAltaAbierta] = useState(false)

  const [marcaFiltro, setMarcaFiltro] = useState<number | ''>('')

  // Sprint 5, punto 1: estado del botón "Ver listado (PDF)" (ver
  // visualizarPdf en api/client.ts). generandoPdf deshabilita el botón
  // mientras se pide y arma el PDF; errorPdf muestra el motivo si falla
  // (por ejemplo, el servidor local caído).
  const [generandoPdf, setGenerandoPdf] = useState(false)
  const [errorPdf, setErrorPdf] = useState<string | null>(null)

  const { token, usuario } = useAuth()
  // Defensa en el cliente (el servidor ya exige rol Administrador en PATCH
  // /api/productos/:id, Sprint 4 punto 9): el Empleado no debería ni ver
  // "+ Nuevo producto" ni "Editar" (producto), mismo criterio ya aplicado a
  // los botones de lote en DetalleLotes más arriba.
  const esAdmin = usuario?.rol === 'Administrador'
  // categorias/proveedores ahora exigen sesión también en el GET (ver
  // desiciones-alcance.md, sección 7.15) — se les pasa el token para ambos
  // roles, es lectura habilitada para Empleado (filtro de categoría acá,
  // nombre de proveedor en DetalleLotes).
  const categorias = useCategorias(token)
  const proveedores = useProveedores(token)
  const marcas = useMarcas(token)
  const { refrescar: refrescarStockBajo } = useStockAlert()
  // "Solo stock bajo" es un filtro más del mismo listado paginado (ver
  // soloStockBajo en FiltrosProductos), no un endpoint aparte: así se
  // combina con la categoría, la búsqueda y "solo con existencias".
  const listado = useProductos({
    categoriaId: categoriaId || undefined,
    marcaId: marcaFiltro || undefined,
    q: q || undefined,
    soloConStock,
    soloStockBajo: verStockBajo,
    pagina,
    porPagina: PRODUCTOS_POR_PAGINA
  })

  // Si cambia algún filtro, hay que volver a la página 1 (para no quedar
  // "parado" en una página que ya no existe). Se resetea en cada manejador
  // y no con un useEffect (regla de lint react-hooks/set-state-in-effect).
  const cambiarQ = (nuevoQ: string): void => {
    setQ(nuevoQ)
    setPagina(1)
  }
  const cambiarCategoriaId = (nuevoId: number | ''): void => {
    setCategoriaId(nuevoId)
    setPagina(1)
  }
  const cambiarMarcaFiltro = (nuevoId: number | ''): void => {
    setMarcaFiltro(nuevoId)
    setPagina(1)
  }
  const cambiarSoloConStock = (valor: boolean): void => {
    setSoloConStock(valor)
    setPagina(1)
  }
  const cambiarVerStockBajo = (valor: boolean): void => {
    setVerStockBajo(valor)
    setPagina(1)
  }

  const productos = listado.datos.items
  const cargando = listado.cargando
  const errorListado = listado.error
  const totalPaginas = Math.max(1, Math.ceil(listado.datos.total / PRODUCTOS_POR_PAGINA))

  const refrescarListado = () => {
    listado.refrescar()
    // El contador de "Control de stock" en el panel lateral (HU-08) puede
    // haber cambiado con cualquiera de las acciones que llaman a esto
    // (producto nuevo, edición —incluido su stock mínimo—, cambio de stock
    // de un lote): un solo lugar para refrescarlo.
    refrescarStockBajo()
  }

  const nombreCategoria = (id: number) => categorias.datos.find((c) => c.id === id)?.nombre ?? '—'
  const nombreMarca = (id: number) => marcas.datos.find((m) => m.id === id)?.nombre ?? '—'
  const hayFiltrosActivos =
    q !== '' || categoriaId !== '' || marcaFiltro !== '' || soloConStock || verStockBajo
  const limpiarFiltros = () => {
    setQ('')
    setCategoriaId('')
    setMarcaFiltro('')
    setSoloConStock(false)
    setVerStockBajo(false)
    setPagina(1)
  }

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 'var(--space-3)',
          flexWrap: 'wrap'
        }}
      >
        <div>
          <h2 style={{ marginTop: 0, marginBottom: 4 }}>Control de stock</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, margin: 0 }}>
            El stock de cada producto es la suma de sus lotes de compra. Desplegá un producto para
            ver el detalle por proveedor y garantía. Las compras nuevas se registran en &ldquo;Nueva
            compra&rdquo;.
          </p>
        </div>

        {/* Acciones de la pantalla (no son filtros). */}
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexShrink: 0 }}>
          {/* Sprint 5, punto 1: antes era un <a href target="_blank">, que
           * abría el navegador del sistema en vez de un lector de PDF. Ahora
           * pide el PDF con fetch y lo muestra con el visor integrado de
           * Electron (ver visualizarPdf en api/client.ts) — prueba piloto
           * antes de decidir si se migra también venta/saldo. */}
          <button
            onClick={async () => {
              setErrorPdf(null)
              setGenerandoPdf(true)
              const resultado = await visualizarPdf(
                urlPdfListadoStock({
                  categoriaId: categoriaId || undefined,
                  marcaId: marcaFiltro || undefined,
                  q,
                  soloConStock,
                  soloStockBajo: verStockBajo
                }),
                'Listado de stock'
              )
              if (!resultado.ok) setErrorPdf(resultado.mensaje)
              setGenerandoPdf(false)
            }}
            disabled={generandoPdf}
            style={estiloBotonSecundario}
          >
            {/* El texto avisa que el PDF respeta los filtros activos. */}
            {generandoPdf
              ? 'Generando…'
              : hayFiltrosActivos
                ? 'Ver listado filtrado (PDF)'
                : 'Ver listado (PDF)'}
          </button>
          {esAdmin && (
            <button onClick={() => setAltaAbierta(true)} style={estiloBotonPrincipal}>
              + Nuevo producto
            </button>
          )}
        </div>
      </div>

      <Panel>
        <div
          style={{
            display: 'flex',
            gap: 'var(--space-3)',
            alignItems: 'flex-end',
            flexWrap: 'wrap'
          }}
        >
          <Campo label="Buscar por nombre">
            <input
              value={q}
              onChange={(e) => cambiarQ(e.target.value)}
              placeholder="Ej: filtro, batería..."
              style={{ ...estiloInput, width: 180, height: 31, boxSizing: 'border-box' }}
            />
          </Campo>
          <Campo label="Categoría">
            <select
              value={categoriaId}
              onChange={(e) =>
                cambiarCategoriaId(e.target.value === '' ? '' : Number(e.target.value))
              }
              style={{ ...estiloInput, height: 31, boxSizing: 'border-box' }}
            >
              <option value="">Todas</option>
              {categorias.datos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Marca">
            <select
              value={marcaFiltro}
              onChange={(e) =>
                cambiarMarcaFiltro(e.target.value === '' ? '' : Number(e.target.value))
              }
              style={{ ...estiloInput, height: 31, boxSizing: 'border-box' }}
            >
              <option value="">Todas</option>
              {marcas.datos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </Campo>

          {/* Separador vertical: lo que sigue son "modos de vista" sobre el
              listado, distinto de filtrar por un criterio puntual. */}
          <div
            aria-hidden
            style={{ width: 1, alignSelf: 'stretch', background: 'var(--color-border)' }}
          />

          {/* Etiqueta invisible para mantener la altura alineada con los
              campos que sí tienen etiqueta visible arriba. */}
          <Campo label={'\u00A0'}>
            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <FiltroToggle checked={soloConStock} onChange={cambiarSoloConStock}>
                Solo con existencias
              </FiltroToggle>
              <FiltroToggle
                checked={verStockBajo}
                onChange={cambiarVerStockBajo}
                colorActivo="alert"
              >
                Solo stock bajo
              </FiltroToggle>
            </div>
          </Campo>

          {hayFiltrosActivos && (
            <Campo label={'\u00A0'}>
              <button
                onClick={limpiarFiltros}
                style={{ ...estiloBotonSecundario, height: 31, padding: '0 10px', fontSize: 12 }}
              >
                Limpiar filtros
              </button>
            </Campo>
          )}
        </div>

        {errorListado && <MensajeError mensaje={errorListado} />}
        {errorPdf && <MensajeError mensaje={errorPdf} />}
      </Panel>

      <Panel>
        {cargando ? (
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>Cargando productos…</p>
        ) : productos.length === 0 ? (
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
            No hay productos que coincidan con el filtro.
          </p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--color-text-muted)', fontSize: 12 }}>
                <th style={{ paddingBottom: 8 }} />
                <th style={{ paddingBottom: 8 }}>Producto</th>
                <th style={{ paddingBottom: 8 }}>Categoría</th>
                <th style={{ paddingBottom: 8 }}>Precio base</th>
                <th style={{ paddingBottom: 8 }}>Stock total</th>
                <th style={{ paddingBottom: 8 }} />
              </tr>
            </thead>
            <tbody>
              {productos.map((p) => {
                const bajoMinimo = p.stockMinimo != null && p.stock <= p.stockMinimo
                const abierto = expandido === p.id

                return (
                  <Fragment key={p.id}>
                    <tr
                      className="fila-clickeable"
                      onClick={() => setExpandido(abierto ? null : p.id)}
                      style={{
                        borderTop: '1px solid var(--color-border)',
                        // Resalta la fila cuyos lotes están desplegados.
                        background: abierto ? 'var(--color-bg)' : undefined
                      }}
                    >
                      <td
                        style={{
                          padding: 8,
                          width: 24,
                          borderLeft: abierto
                            ? '3px solid var(--color-accent)'
                            : '3px solid transparent'
                        }}
                      >
                        <button
                          style={{ border: 'none', background: 'none', fontSize: 14 }}
                          aria-label="Ver lotes"
                        >
                          {abierto ? '▾' : '▸'}
                        </button>
                      </td>
                      <td style={{ padding: 8, fontWeight: abierto ? 600 : 400 }}>
                        {p.nombre}
                        {p.marcaId != null && (
                          <span
                            style={{
                              marginLeft: 6,
                              fontSize: 11,
                              fontWeight: 400,
                              color: 'var(--color-text-muted)'
                            }}
                          >
                            · {nombreMarca(p.marcaId)}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: 8, color: 'var(--color-text-muted)' }}>
                        {nombreCategoria(p.categoriaId)}
                      </td>
                      <td className="font-data" style={{ padding: 8 }}>
                        {Number(p.precioBase).toLocaleString('es-PY')}
                      </td>
                      <td className="font-data" style={{ padding: 8 }}>
                        <span
                          style={{
                            fontWeight: 600,
                            color: bajoMinimo ? 'var(--color-alert)' : 'var(--color-text)'
                          }}
                        >
                          {p.stock}
                        </span>
                        {p.stockMinimo != null && (
                          <span
                            style={{
                              marginLeft: 6,
                              fontSize: 11,
                              color: 'var(--color-text-muted)'
                            }}
                          >
                            / mín. {p.stockMinimo}
                          </span>
                        )}
                        {bajoMinimo && (
                          <span
                            style={{
                              marginLeft: 8,
                              fontSize: 11,
                              padding: '2px 6px',
                              borderRadius: 'var(--radius)',
                              background: 'var(--color-alert-bg)',
                              color: 'var(--color-alert)'
                            }}
                          >
                            Stock bajo
                          </span>
                        )}
                      </td>
                      <td style={{ padding: 8, textAlign: 'right' }}>
                        {esAdmin ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              setProductoEditando(p)
                            }}
                            style={{ ...estiloBotonSecundario, padding: '4px 10px', fontSize: 12 }}
                          >
                            Editar
                          </button>
                        ) : (
                          <span style={{ color: 'var(--color-text-muted)' }}>—</span>
                        )}
                      </td>
                    </tr>

                    {abierto && (
                      // Panel de detalle con fondo e indentación propios
                      // (--color-bg) para que no se confunda con más filas de
                      // la tabla de productos. El borde de acento a la
                      // izquierda lo conecta con la fila que lo abrió.
                      <tr style={{ background: 'var(--color-bg)' }}>
                        <td
                          colSpan={6}
                          style={{
                            padding: '0 8px 16px 32px',
                            borderLeft: '3px solid var(--color-accent)'
                          }}
                        >
                          <div
                            style={{
                              background: 'var(--color-surface)',
                              border: '1px solid var(--color-border)',
                              borderRadius: 'var(--radius)',
                              padding: 'var(--space-3)',
                              marginTop: 'var(--space-2)'
                            }}
                          >
                            <h4
                              style={{
                                margin: '0 0 var(--space-3) 0',
                                fontSize: 11,
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                letterSpacing: 0.5,
                                color: 'var(--color-text-muted)'
                              }}
                            >
                              Lotes de compra — {p.nombre}
                            </h4>
                            <DetalleLotes
                              productoId={p.id}
                              proveedores={proveedores.datos}
                              onProveedorCreado={proveedores.refrescar}
                              onCambioStock={refrescarListado}
                            />
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        )}

        {/* Paginación: aplica siempre, "Solo stock bajo" incluido. */}
        {!cargando && !errorListado && productos.length > 0 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 'var(--space-3)',
              paddingTop: 'var(--space-3)',
              borderTop: '1px solid var(--color-border)'
            }}
          >
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
              Página {listado.datos.pagina} de {totalPaginas} — {listado.datos.total} producto
              {listado.datos.total === 1 ? '' : 's'} en total
            </span>
            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <button
                onClick={() => setPagina((p) => Math.max(1, p - 1))}
                disabled={pagina <= 1}
                style={{ ...estiloBotonSecundario, opacity: pagina <= 1 ? 0.5 : 1 }}
              >
                ← Anterior
              </button>
              <button
                onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                disabled={pagina >= totalPaginas}
                style={{ ...estiloBotonSecundario, opacity: pagina >= totalPaginas ? 0.5 : 1 }}
              >
                Siguiente →
              </button>
            </div>
          </div>
        )}
      </Panel>

      {/* Modales: se montan solo al abrirse, así cada formulario toma el foco
          inicial en su primer campo (ver useNavegacionConEnter). */}
      {altaAbierta && esAdmin && (
        <Modal
          titulo="Nuevo producto (con su primer lote de compra)"
          ancho={900}
          onCerrar={() => setAltaAbierta(false)}
        >
          <FormularioProductoNuevo
            enModal
            categorias={categorias.datos}
            marcas={marcas.datos}
            proveedores={proveedores.datos}
            onCategoriaCreada={categorias.refrescar}
            onMarcaCreada={marcas.refrescar}
            onProveedorCreado={proveedores.refrescar}
            onCerrar={() => setAltaAbierta(false)}
            onGuardado={refrescarListado}
          />
        </Modal>
      )}

      {productoEditando && esAdmin && (
        <Modal
          titulo={`Editar producto — ${productoEditando.nombre}`}
          ancho={760}
          onCerrar={() => setProductoEditando(null)}
        >
          <FormularioEdicionProducto
            producto={productoEditando}
            categorias={categorias.datos}
            marcas={marcas.datos}
            onCategoriaCreada={categorias.refrescar}
            onMarcaCreada={marcas.refrescar}
            onCerrar={() => setProductoEditando(null)}
            onGuardado={refrescarListado}
          />
        </Modal>
      )}
    </div>
  )
}
