// src/main/api/routes/productos.ts
//
// Productos, listado/filtro/búsqueda, stock bajo (HU-08) y listado en PDF
// (HU-05). El alta de un producto nuevo no ocurre acá: ocurre junto con el
// registro de su primera Compra (ver routes/compras.ts). Acá solo se edita
// un producto ya existente.

import { Router, type Request } from 'express'
import { and, asc, eq, getTableColumns, ilike, or, sql, type SQL } from 'drizzle-orm'
import PDFDocument from 'pdfkit'
import * as schema from '../../db/schema'
import type { Db } from '../server'
import { sendOk, sendBadRequest, sendNotFound } from '../response'
import { requireAuth, requireRole } from '../middleware/auth'
import { obtenerSeguimiento, type TipoMovimiento } from '../../services/seguimiento'

// --- Filtros compartidos entre el listado paginado y el PDF ----------------
//
// Agregado el 25/10/2026 (Sprint 2, punto 6, adenda a HU-05): el PDF del
// listado de existencias ahora respeta los mismos filtros que la pantalla
// de Stock. Para que ambos listados nunca difieran en qué muestran, la
// lectura/validación de los parámetros y la construcción de la condición
// SQL viven acá, una sola vez, y las usan tanto GET / como GET /listado-pdf.

// Filtros ya validados y tipados.
interface FiltrosListado {
  categoriaId?: number
  marcaId?: number
  q?: string
  soloConStock: boolean
  soloStockBajo: boolean
}

type ResultadoFiltros = { ok: true; filtros: FiltrosListado } | { ok: false; error: string }

// Lee un parámetro booleano de la query string. Ausente = false; solo se
// aceptan los textos 'true' y 'false'. Cualquier otro valor devuelve null
// (inválido) en vez de interpretarse como true/false por casualidad.
function leerBooleano(valor: unknown): boolean | null {
  if (valor === undefined) return false
  if (valor === 'true') return true
  if (valor === 'false') return false
  return null
}

// Valida y convierte los parámetros de filtro de la query string.
function leerFiltros(query: Request['query']): ResultadoFiltros {
  const { categoriaId, marcaId, q, soloConStock, soloStockBajo } = query

  // categoriaId: opcional; si viene, debe ser un entero positivo.
  let categoria: number | undefined
  if (categoriaId !== undefined && categoriaId !== '') {
    const n = typeof categoriaId === 'string' ? Number(categoriaId) : NaN
    if (!Number.isInteger(n) || n <= 0) {
      return { ok: false, error: 'categoriaId debe ser un número entero positivo.' }
    }
    categoria = n
  }
  // marcaId: opcional; mismo criterio que categoriaId.
  let marca: number | undefined
  if (marcaId !== undefined && marcaId !== '') {
    const n = typeof marcaId === 'string' ? Number(marcaId) : NaN
    if (!Number.isInteger(n) || n <= 0) {
      return { ok: false, error: 'marcaId debe ser un número entero positivo.' }
    }
    marca = n
  }
  // q: opcional; debe ser texto (no un array ni un objeto).
  if (q !== undefined && typeof q !== 'string') {
    return { ok: false, error: 'q debe ser un texto.' }
  }

  const conStock = leerBooleano(soloConStock)
  if (conStock === null) {
    return { ok: false, error: "soloConStock debe ser 'true' o 'false'." }
  }
  const stockBajo = leerBooleano(soloStockBajo)
  if (stockBajo === null) {
    return { ok: false, error: "soloStockBajo debe ser 'true' o 'false'." }
  }

  return {
    ok: true,
    filtros: {
      categoriaId: categoria,
      marcaId: marca,
      q: q?.trim() || undefined,
      soloConStock: conStock,
      soloStockBajo: stockBajo
    }
  }
}

// Arma la condición SQL (WHERE) a partir de los filtros ya validados.
// Devuelve undefined si no hay ninguno (= sin WHERE).
//
// `q` busca por nombre de producto O nombre de marca (HU-39/40: "por
// nombre, marca o código" — el "código" queda fuera porque `productos`
// todavía no tiene esa columna). Para que el OR contra `marcas.nombre`
// funcione, las consultas que usan esta condición deben traer un leftJoin
// a `marcas` (ver GET / y GET /listado-pdf más abajo); un producto sin
// marca (marcaId null) simplemente no matchea ese lado del OR.
function condicionDeFiltros(f: FiltrosListado): SQL | undefined {
  const condiciones: SQL[] = []
  if (f.categoriaId !== undefined) condiciones.push(eq(schema.productos.categoriaId, f.categoriaId))
  if (f.marcaId !== undefined) condiciones.push(eq(schema.productos.marcaId, f.marcaId))
  if (f.q) {
    const condicionQ = or(
      ilike(schema.productos.nombre, `%${f.q}%`),
      ilike(schema.marcas.nombre, `%${f.q}%`)
    )
    if (condicionQ) condiciones.push(condicionQ)
  }
  if (f.soloConStock) condiciones.push(sql`${schema.productos.stock} > 0`)
  // "Stock bajo" como filtro combinable con los demás (corrección
  // 20/10/2026): misma condición que usa GET /stock-bajo más abajo.
  if (f.soloStockBajo)
    condiciones.push(
      sql`${schema.productos.stockMinimo} IS NOT NULL AND ${schema.productos.stock} <= ${schema.productos.stockMinimo}`
    )
  return condiciones.length ? and(...condiciones) : undefined
}

export function productosRouter(db: Db): Router {
  const router = Router()

  // Todas las rutas de productos exigen sesión iniciada (B.6.3, sprint 6).
  router.use(requireAuth)

  router.get('/', async (req, res) => {
    // Los filtros se validan y arman igual que en /listado-pdf (ver helpers
    // arriba), para que ambos listados nunca difieran en qué muestran.
    const { pagina, porPagina } = req.query
    const leidos = leerFiltros(req.query)
    if (!leidos.ok) {
      sendBadRequest(res, leidos.error)
      return
    }
    const condicion = condicionDeFiltros(leidos.filtros)

    // Paginación procesada en el backend (pedido explícito, 20/10/2026): el
    // listado de productos puede crecer bastante con el tiempo, y traer todo
    // de una sola vez para paginar solo en el cliente no escala. `pagina` es
    // 1-based; `porPagina` se acota a un máximo razonable para evitar que el
    // cliente pida una página desproporcionada por error.
    const paginaNum = Math.max(1, Math.trunc(Number(pagina)) || 1)
    const porPaginaNum = Math.min(100, Math.max(1, Math.trunc(Number(porPagina)) || 20))
    const offset = (paginaNum - 1) * porPaginaNum

    const [{ total }] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(schema.productos)
      .leftJoin(schema.marcas, eq(schema.productos.marcaId, schema.marcas.id))
      .where(condicion)

    const items = await db
      .select(getTableColumns(schema.productos))
      .from(schema.productos)
      .leftJoin(schema.marcas, eq(schema.productos.marcaId, schema.marcas.id))
      .where(condicion)
      // Sin ORDER BY, Postgres/PGlite devuelve las filas en el orden físico
      // en que las encuentra al recorrer la tabla, que no tiene por qué ser
      // el de alta y que puede cambiar con cada UPDATE (ej. al editar un
      // producto, la fila reescrita puede terminar al final del recorrido).
      // Se ordena explícitamente por nombre, sin distinguir mayúsculas de
      // minúsculas, para que el listado sea siempre alfabético y estable.
      // Imprescindible además para que la paginación (LIMIT/OFFSET) sea
      // estable entre una página y la siguiente.
      .orderBy(asc(sql`lower(${schema.productos.nombre})`))
      .limit(porPaginaNum)
      .offset(offset)

    sendOk(res, { items, total, pagina: paginaNum, porPagina: porPaginaNum })
  })

  router.get('/stock-bajo', async (_req, res) => {
    const rows = await db
      .select()
      .from(schema.productos)
      .where(
        sql`${schema.productos.stockMinimo} IS NOT NULL AND ${schema.productos.stock} <= ${schema.productos.stockMinimo}`
      )
      .orderBy(asc(sql`lower(${schema.productos.nombre})`))
    sendOk(res, rows)
  })

  // Rediseño del 20/10/2026 (HU-05): el listado original era una lista de
  // líneas de texto plano, sin agrupar ni jerarquía visual — difícil de
  // escanear parado en el depósito, que es justamente el caso de uso (ver
  // comentario de la ruta al principio del archivo). Ahora: productos
  // agrupados por categoría (con encabezado de sección), una tabla real con
  // columnas alineadas, y stock bajo resaltado igual que en StockScreen
  // (mismo color de alerta), para que se note de un vistazo sin tener que
  // leer cada línea.
  //
  // Filtros (25/10/2026, Sprint 2 punto 6): acepta los mismos parámetros que
  // GET / (categoriaId, q, soloConStock, soloStockBajo) y los aplica al
  // contenido del PDF. Sin parámetros, imprime el stock completo como antes.
  router.get('/listado-pdf', async (req, res) => {
    // Validar ANTES de armar el PDF: si hay un parámetro inválido hay que
    // poder responder un 400 normal (JSON), y eso ya no es posible una vez
    // que se empezó a escribir el PDF en la respuesta.
    const leidos = leerFiltros(req.query)
    if (!leidos.ok) {
      sendBadRequest(res, leidos.error)
      return
    }
    const filtros = leidos.filtros

    const productos = await db
      .select({
        ...getTableColumns(schema.productos),
        // Nombre de la marca para la columna del PDF (null si el producto no tiene).
        marcaNombre: schema.marcas.nombre
      })
      .from(schema.productos)
      .leftJoin(schema.marcas, eq(schema.productos.marcaId, schema.marcas.id))
      .where(condicionDeFiltros(filtros))
      .orderBy(asc(sql`lower(${schema.productos.nombre})`))
    const categorias = await db.select().from(schema.categorias)
    const nombreCategoria = new Map(categorias.map((c) => [c.id, c.nombre]))

    // Texto de los filtros aplicados, para que quien lea la hoja impresa
    // sepa que es un listado parcial y no el stock completo.
    const filtrosAplicados: string[] = []
    if (filtros.categoriaId !== undefined)
      filtrosAplicados.push(
        `Categoría: ${nombreCategoria.get(filtros.categoriaId) ?? `#${filtros.categoriaId}`}`
      )
    if (filtros.q) filtrosAplicados.push(`Nombre contiene "${filtros.q}"`)
    if (filtros.marcaId !== undefined) {
      const [m] = await db.select().from(schema.marcas).where(eq(schema.marcas.id, filtros.marcaId))
      filtrosAplicados.push(`Marca: ${m?.nombre ?? `#${filtros.marcaId}`}`)
    }
    if (filtros.soloConStock) filtrosAplicados.push('Solo con existencias')
    if (filtros.soloStockBajo) filtrosAplicados.push('Solo stock bajo')

    // Agrupar por nombre de categoría. Los productos ya vienen ordenados
    // alfabéticamente por nombre (ver ORDER BY arriba), así que alcanza con
    // preservar ese orden dentro de cada grupo.
    const porCategoria = new Map<string, typeof productos>()
    for (const p of productos) {
      const nombreCat = nombreCategoria.get(p.categoriaId) ?? 'Sin categoría'
      if (!porCategoria.has(nombreCat)) porCategoria.set(nombreCat, [])
      porCategoria.get(nombreCat)!.push(p)
    }
    const categoriasOrdenadas = [...porCategoria.keys()].sort((a, b) => a.localeCompare(b, 'es'))

    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', 'attachment; filename=listado-stock.pdf')

    // `bufferPages: true` para poder volver a cada página ya generada y
    // agregar el pie de página (número de página) una vez que se sabe
    // cuántas hubo en total — no se puede saber de antemano.
    const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true })
    doc.info.Title = 'Listado de existencias — Neucar'
    doc.pipe(res)

    // Paleta alineada a design/tokens.css, para que el PDF se sienta parte
    // de la misma identidad visual que la pantalla de Stock (no se embebe
    // la tipografía de la app —Inter/Barlow Condensed—: son fuentes web, no
    // están disponibles como archivo acá, y sumar esa dependencia solo para
    // el PDF no se justifica; Helvetica, la fuente base de pdfkit, da un
    // resultado prolijo sin agregar un asset nuevo al proyecto).
    const COLOR_TEXTO = '#22262b'
    const COLOR_TEXTO_MUTED = '#5c6570'
    const COLOR_BORDE = '#dedad2'
    const COLOR_ACENTO = '#e38b29'
    const COLOR_ALERTA = '#b23b3b'
    const COLOR_ALERTA_BG = '#f6e6e2'
    const COLOR_FONDO = '#f4f3f0'

    const xIzq = doc.page.margins.left
    const anchoPagina = doc.page.width - doc.page.margins.left - doc.page.margins.right
    const anchoMarca = 110
    const anchoStock = 50
    const anchoMinimo = 55
    const anchoEstado = 80
    const anchoNombre = anchoPagina - anchoMarca - anchoStock - anchoMinimo - anchoEstado
    const xMarca = xIzq + anchoNombre
    const xStock = xMarca + anchoMarca
    const xMinimo = xStock + anchoStock
    const xEstado = xMinimo + anchoMinimo
    const altoFila = 18

    function encabezadoTabla(): void {
      const y = doc.y
      doc.font('Helvetica-Bold').fontSize(9).fillColor(COLOR_TEXTO_MUTED)
      doc.text('Producto', xIzq, y, { width: anchoNombre })
      doc.text('Marca', xMarca + 4, y, { width: anchoMarca - 8 })
      doc.text('Stock', xStock, y, { width: anchoStock, align: 'right' })
      doc.text('Mínimo', xMinimo, y, { width: anchoMinimo, align: 'right' })
      doc.text('Estado', xEstado, y, { width: anchoEstado, align: 'right' })
      doc.y = y + 14
      doc
        .moveTo(xIzq, doc.y)
        .lineTo(xIzq + anchoPagina, doc.y)
        .strokeColor(COLOR_BORDE)
        .lineWidth(1)
        .stroke()
      doc.y += 4
    }

    // Chequea si entra en lo que queda de página algo de `alto` puntos; si
    // no, abre una nueva. Devuelve si hubo salto, para que cada lugar que
    // la usa decida QUÉ dibujar después del salto — no es lo mismo cortar
    // antes de la franja de una categoría nueva (que ya va a dibujar su
    // propio encabezado a continuación) que cortar en medio de la lista de
    // una categoría (donde hay que repetir el encabezado de columnas a
    // mano, porque lo que sigue son filas sueltas, no una franja).
    function saltarPaginaSiHaceFalta(alto: number): boolean {
      const limite = doc.page.height - doc.page.margins.bottom
      if (doc.y + alto <= limite) return false
      doc.addPage()
      return true
    }

    // Corrección del 20/10/2026: antes esta misma función dibujaba el
    // encabezado de columnas incondicionalmente al saltar de página,
    // incluso cuando el salto ocurría justo antes de la franja de una
    // categoría nueva — eso dejaba un encabezado de columnas huérfano
    // arriba de la franja, seguido por la franja y OTRO encabezado de
    // columnas debajo (el que dibuja el código de la franja, más abajo).
    // Ahora el encabezado "de más" solo se dibuja acá, pensado para el
    // corte de página en medio de una lista de filas.
    function asegurarEspacioFila(alto: number, categoriaEnCurso: string): void {
      if (!saltarPaginaSiHaceFalta(alto)) return
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor(COLOR_TEXTO_MUTED)
        .text(`${categoriaEnCurso} (continuación)`, xIzq, doc.y, { width: anchoPagina })
      doc.y += 6
      encabezadoTabla()
    }

    // --- Encabezado del documento ---
    doc.fillColor(COLOR_TEXTO).font('Helvetica-Bold').fontSize(18).text('Listado de existencias')
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor(COLOR_TEXTO_MUTED)
      .text(`Neucar — generado el ${new Date().toLocaleString('es-PY')}`)
    // Línea de filtros (solo si hay alguno aplicado).
    if (filtrosAplicados.length > 0) {
      doc.text(`Filtros: ${filtrosAplicados.join(' · ')}`)
    }
    doc.moveDown(1)

    if (productos.length === 0) {
      doc
        .font('Helvetica')
        .fontSize(11)
        .fillColor(COLOR_TEXTO)
        .text(
          filtrosAplicados.length > 0
            ? 'No hay productos que coincidan con los filtros aplicados.'
            : 'No hay productos cargados.'
        )
    } else {
      for (const nombreCat of categoriasOrdenadas) {
        const items = porCategoria.get(nombreCat)!

        // Franja de categoría + encabezado de columnas: 26pt de la franja
        // más una fila, para no dejar un título de categoría solo al pie de
        // la página sin ninguna fila debajo. Si hace falta saltar de
        // página, no hay que dibujar nada más acá: la franja y el
        // encabezado de columnas de abajo ya se dibujan al principio de la
        // página nueva.
        saltarPaginaSiHaceFalta(26 + altoFila)
        const yCat = doc.y
        doc.rect(xIzq, yCat, anchoPagina, 20).fill(COLOR_FONDO)
        doc
          .fillColor(COLOR_ACENTO)
          .font('Helvetica-Bold')
          .fontSize(11)
          .text(nombreCat, xIzq + 8, yCat + 5)
        doc.y = yCat + 26
        encabezadoTabla()

        items.forEach((p, i) => {
          asegurarEspacioFila(altoFila, nombreCat)
          const bajo = p.stockMinimo != null && p.stock <= p.stockMinimo
          const y = doc.y

          // Bandas alternadas (zebra striping): ayuda a seguir una fila con
          // la vista en una lista larga sin tener que marcarla con el dedo.
          if (i % 2 === 1) {
            doc.rect(xIzq, y - 2, anchoPagina, altoFila).fill(COLOR_FONDO)
          }

          doc
            .font('Helvetica')
            .fontSize(10)
            .fillColor(COLOR_TEXTO)
            .text(p.nombre, xIzq + 4, y, {
              width: anchoNombre - 8,
              height: altoFila - 4,
              ellipsis: true
            })
            .text(p.marcaNombre ?? '—', xMarca + 4, y, {
              width: anchoMarca - 8,
              height: altoFila - 4,
              ellipsis: true
            })

          doc
            .font('Helvetica-Bold')
            .fillColor(bajo ? COLOR_ALERTA : COLOR_TEXTO)
            .text(String(p.stock), xStock, y, { width: anchoStock - 6, align: 'right' })

          doc
            .font('Helvetica')
            .fillColor(COLOR_TEXTO_MUTED)
            .text(p.stockMinimo != null ? String(p.stockMinimo) : '—', xMinimo, y, {
              width: anchoMinimo - 6,
              align: 'right'
            })

          if (bajo) {
            const anchoBadge = 66
            const xBadge = xEstado + anchoEstado - anchoBadge - 2
            doc.roundedRect(xBadge, y - 1, anchoBadge, 13, 2).fill(COLOR_ALERTA_BG)
            doc
              .font('Helvetica-Bold')
              .fontSize(7.5)
              .fillColor(COLOR_ALERTA)
              .text('STOCK BAJO', xBadge, y + 2, { width: anchoBadge, align: 'center' })
          }

          doc.y = y + altoFila
        })

        doc.moveDown(0.6)
      }
    }

    // --- Pie de página (número de página + total de productos) ---
    const totalPaginas = doc.bufferedPageRange().count
    const margenInferiorOriginal = doc.page.margins.bottom
    for (let i = 0; i < totalPaginas; i++) {
      doc.switchToPage(i)
      // El pie va DENTRO del margen inferior reservado (`margin: 40`), por
      // debajo de donde termina el contenido normal. Si se escribe ahí con
      // el margen "real" puesto, pdfkit interpreta que el texto no entra en
      // la página y agrega una página en blanco de más — bug detectado
      // probando esta misma lógica: terminaban generándose el doble de
      // páginas de las esperadas. Se baja el margen a 0 solo mientras se
      // dibuja el pie, página por página, y se restaura después.
      doc.page.margins.bottom = 0
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(COLOR_TEXTO_MUTED)
        .text(
          `Página ${i + 1} de ${totalPaginas} — ${productos.length} productos en total`,
          xIzq,
          doc.page.height - margenInferiorOriginal + 12,
          { width: anchoPagina, align: 'center' }
        )
      doc.page.margins.bottom = margenInferiorOriginal
    }

    doc.end()
  })

    // Seguimiento de un producto (A.2): solo Administrador (muestra costos y
  // ganancia). Va antes de '/:id'. La validación de los datos está en el servicio.
  router.get('/:id/seguimiento', requireRole('Administrador'), async (req, res, next) => {
    try {
      const texto = (v: unknown): string | undefined =>
        typeof v === 'string' && v.trim() ? v.trim() : undefined
      const numero = (v: unknown): number | undefined => {
        const t = texto(v)
        return t === undefined ? undefined : Number(t)
      }
      const r = await obtenerSeguimiento(db, Number(req.params.id), {
        fechaDesde: texto(req.query.desde),
        fechaHasta: texto(req.query.hasta),
        tipo: texto(req.query.tipo) as TipoMovimiento | undefined,
        desplazamiento: numero(req.query.desplazamiento),
        limite: numero(req.query.limite)
      })
      if (r.ok) sendOk(res, r.data)
      else if (r.status === 404) sendNotFound(res, r.mensaje)
      else sendBadRequest(res, r.mensaje)
    } catch (err) {
      next(err)
    }
  })
  // El servidor necesita saber si quien pregunta es Administrador o Empleado
  // para decidir si el detalle de cada lote incluye precioCompra (dato de
  // costo, prohibido para Empleado — HU-36, Sprint 4 punto 9).
  router.get('/:id', async (req, res) => {
    const id = Number(req.params.id)
    const [producto] = await db.select().from(schema.productos).where(eq(schema.productos.id, id))
    if (!producto) {
      sendNotFound(res, 'Producto no encontrado.')
      return
    }
    const lotesCompletos = await db
      .select()
      .from(schema.compras)
      .where(and(eq(schema.compras.productoId, id), sql`${schema.compras.cantidadDisponible} > 0`))

    const esAdmin = req.usuario?.rol === 'Administrador'
    const lotes = esAdmin
      ? lotesCompletos
      : lotesCompletos.map(({ precioCompra: _precioCompra, ...resto }) => resto)
    sendOk(res, { ...producto, lotes })
  })

  // Editar un producto es una acción exclusiva del Administrador, igual que
  // el alta (POST /api/compras) y la edición de lotes (compras.ts).
  router.patch('/:id', requireRole('Administrador'), async (req, res) => {
    const id = Number(req.params.id)
    const { nombre, categoriaId, marcaId, precioBase, stockMinimo } = req.body ?? {}
    const valores: Partial<typeof schema.productos.$inferInsert> = {}
    if (nombre !== undefined) valores.nombre = nombre
    if (categoriaId !== undefined) valores.categoriaId = Number(categoriaId)
    if (precioBase !== undefined) valores.precioBase = String(precioBase)
    if (stockMinimo !== undefined)
      valores.stockMinimo = stockMinimo === null ? null : Number(stockMinimo)

    if (marcaId !== undefined) {
      if (marcaId === null) {
        valores.marcaId = null
      } else {
        const [m] = await db
          .select()
          .from(schema.marcas)
          .where(eq(schema.marcas.id, Number(marcaId)))
        if (!m) {
          sendBadRequest(res, 'La marca indicada no existe.')
          return
        }
        valores.marcaId = m.id
      }
    }

    if (Object.keys(valores).length === 0) {
      sendBadRequest(res, 'No se enviaron campos para actualizar.')
      return
    }

    const [row] = await db
      .update(schema.productos)
      .set(valores)
      .where(eq(schema.productos.id, id))
      .returning()
    if (!row) {
      sendNotFound(res, 'Producto no encontrado.')
      return
    }
    sendOk(res, row)
  })

  return router
}
