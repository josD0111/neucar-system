// scripts/seed.mjs
//
// Carga datos de ejemplo (categorías, proveedores, productos y sus primeros
// lotes de compra) a través de la API local, NO escribiendo directo en la
// base. Así se respeta toda la lógica de negocio que ya vive en el backend:
// el alta de un producto nuevo siempre ocurre junto a su primera compra
// (ver routes/compras.ts), y el stock agregado del producto se actualiza
// como parte de esa misma transacción.
//
// Requiere que la app esté corriendo (`npm run dev` en otra terminal), para
// que el servidor Express local esté escuchando en 127.0.0.1:4000.
//
// Desde que categorías, proveedores y compras exigen sesión (06/12/2026,
// ver routes/categorias.ts), el script necesita loguearse como Administrador
// antes de poder usar la API: pide el usuario y la contraseña por consola al
// arrancar (ver `iniciarSesion`, más abajo). Si el sistema todavía no tiene
// ningún usuario, hay que completar primero el setup inicial desde la app.
//
// Uso:
//   node scripts/seed.mjs
//
// Es re-ejecutable: si un producto ya existe (mismo nombre exacto), lo
// detecta y no lo vuelve a crear ni le agrega lotes de nuevo. Categorías y
// proveedores se buscan por nombre antes de crear, por la misma razón.
//
// Volumen de productos (agregado 20/10/2026, para probar la paginación de
// StockScreen — ver routes/productos.ts): además del puñado de productos
// "de ejemplo" de abajo, se generan ~200 productos más por combinación de
// nombre base + variante (marca, medida o modelo de vehículo según la
// categoría — ver `generarProductosDeRelleno`, más abajo). No son al azar:
// la combinatoria es determinística (mismo resultado en cada corrida), lo
// cual importa porque el seed es idempotente — una corrida con Math.random()
// generaría nombres distintos cada vez y nunca los detectaría como "ya
// existe".

import { createInterface } from 'node:readline/promises'

const API_BASE = 'http://127.0.0.1:4000/api'

// Token de sesión, seteado por `iniciarSesion()` antes de cargar ningún
// dato. `api()` lo manda en todas las peticiones una vez que existe.
let token = null

async function api(path, options) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers
    }
  })
  const body = await res.json()
  if (!body.ok) {
    throw new Error(`${options?.method ?? 'GET'} ${path} → ${body.error.message}`)
  }
  return body.data
}

// Pide usuario y contraseña de Administrador por consola e inicia sesión
// contra la API (GET /categorías, /proveedores y POST /compras exigen
// sesión desde el 06/12/2026). El token obtenido queda guardado en `token`
// para que `api()` lo use en el resto de las peticiones.
async function iniciarSesion() {
  const { hayUsuarios } = await api('/auth/estado')
  if (!hayUsuarios) {
    throw new Error(
      'El sistema todavía no tiene ningún usuario. Abrí la app y completá el setup ' +
        'inicial (crea el primer Administrador) antes de correr este script.'
    )
  }

  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const usuarioLogin = await rl.question('Usuario (debe ser Administrador): ')
  const contrasena = await rl.question('Contraseña: ')
  rl.close()

  const datos = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ usuarioLogin, contrasena })
  })
  token = datos.token
  console.log(`Sesión iniciada como "${usuarioLogin}" (${datos.usuario.rol}).\n`)
}

async function esperarServidor() {
  for (let intento = 1; intento <= 10; intento++) {
    try {
      await api('/health')
      return
    } catch {
      if (intento === 1) {
        console.log('Esperando a que el servidor local (127.0.0.1:4000) esté listo...')
      }
      await new Promise((r) => setTimeout(r, 1000))
    }
  }
  throw new Error(
    'No se pudo conectar con http://127.0.0.1:4000/api/health. ¿Está corriendo "npm run dev" en otra terminal?'
  )
}

// --- Datos de ejemplo -----------------------------------------------------

const categoriasData = [
  'Baterías',
  'Filtros',
  'Lubricantes',
  'Frenos',
  'Neumáticos',
  'Encendido',
  'Correas y Mangueras'
]

const proveedoresData = [
  { nombre: 'Distribuidora Acumsa', contacto: '021 555 1010' },
  { nombre: 'Baterías del Este SRL', contacto: '0981 234 567' },
  { nombre: 'Repuestos Central', contacto: '021 555 2020' },
  { nombre: 'Importadora Ruta 2', contacto: '0971 888 222' },
  { nombre: 'Lubricantes del Sur', contacto: '021 555 3030' },
  { nombre: 'Neumáticos Ñandutí', contacto: '0981 444 555' }
]

// Cada producto trae su categoría (por nombre, ver categoriasData) y uno o
// más lotes de compra (cada lote trae su proveedor, por nombre). El primer
// lote de cada producto es el que lo da de alta (ver routes/compras.ts).
// `marca` es opcional (por nombre, ver obtenerOCrearMarca): se deja sin
// marca a los productos cuya variante relevante es un modelo de vehículo
// (filtros, frenos, correas) o cuando no hay un dato de marca real para
// ese producto (lubricantes genéricos); se completa solo donde hay una
// marca de repuesto concreta que tenga sentido (batería, neumático, bujía).
const productosData = [
  {
    nombre: 'Batería 12V 60Ah',
    categoria: 'Baterías',
    marca: 'Bosch',
    precioBase: 420000,
    stockMinimo: 3,
    lotes: [
      {
        proveedor: 'Distribuidora Acumsa',
        fecha: '2026-07-10',
        cantidad: 3,
        precioCompra: 310000,
        garantiaProveedor: 18,
        factura: '001-001-0003421'
      },
      {
        proveedor: 'Baterías del Este SRL',
        fecha: '2026-08-20',
        cantidad: 3,
        precioCompra: 295000,
        garantiaProveedor: 12,
        factura: '002-003-0001187'
      }
    ]
  },
  {
    nombre: 'Filtro de aceite',
    categoria: 'Filtros',
    precioBase: 45000,
    stockMinimo: 5,
    lotes: [
      {
        proveedor: 'Repuestos Central',
        fecha: '2026-08-01',
        cantidad: 20,
        precioCompra: 28000,
        garantiaProveedor: null,
        factura: '003-001-0009981'
      }
    ]
  },
  {
    nombre: 'Filtro de aire',
    categoria: 'Filtros',
    precioBase: 52000,
    stockMinimo: 5,
    lotes: [
      {
        proveedor: 'Repuestos Central',
        fecha: '2026-08-01',
        cantidad: 15,
        precioCompra: 33000,
        garantiaProveedor: null,
        factura: '003-001-0009982'
      }
    ]
  },
  {
    nombre: 'Aceite 20W-50 (litro)',
    categoria: 'Lubricantes',
    precioBase: 38000,
    stockMinimo: 10,
    lotes: [
      {
        proveedor: 'Repuestos Central',
        fecha: '2026-08-01',
        cantidad: 30,
        precioCompra: 24000,
        garantiaProveedor: null,
        factura: '003-001-0009983'
      }
    ]
  },
  {
    nombre: 'Aceite sintético 5W-30 (litro)',
    categoria: 'Lubricantes',
    precioBase: 62000,
    stockMinimo: 8,
    lotes: [
      {
        proveedor: 'Lubricantes del Sur',
        fecha: '2026-09-05',
        cantidad: 18,
        precioCompra: 41000,
        garantiaProveedor: null,
        factura: '005-001-0002234'
      }
    ]
  },
  {
    nombre: 'Pastillas de freno delanteras',
    categoria: 'Frenos',
    precioBase: 185000,
    // A propósito, por debajo de la cantidad comprada: para que el producto
    // aparezca marcado "Stock bajo" al probar la pantalla.
    stockMinimo: 10,
    lotes: [
      {
        proveedor: 'Importadora Ruta 2',
        fecha: '2026-09-12',
        cantidad: 4,
        precioCompra: 130000,
        garantiaProveedor: 6,
        factura: '004-001-0005512'
      }
    ]
  },
  {
    nombre: 'Discos de freno',
    categoria: 'Frenos',
    precioBase: 310000,
    stockMinimo: 4,
    lotes: [
      {
        proveedor: 'Importadora Ruta 2',
        fecha: '2026-09-12',
        cantidad: 6,
        precioCompra: 225000,
        garantiaProveedor: 6,
        factura: '004-001-0005513'
      }
    ]
  },
  {
    nombre: 'Neumático 185/65 R15',
    categoria: 'Neumáticos',
    marca: 'Pirelli',
    precioBase: 495000,
    stockMinimo: 4,
    lotes: [
      {
        proveedor: 'Neumáticos Ñandutí',
        fecha: '2026-09-20',
        cantidad: 8,
        precioCompra: 370000,
        garantiaProveedor: 24,
        factura: '006-001-0001099'
      }
    ]
  },
  {
    nombre: 'Bujía NGK',
    categoria: 'Encendido',
    marca: 'NGK',
    precioBase: 28000,
    stockMinimo: 12,
    lotes: [
      {
        proveedor: 'Repuestos Central',
        fecha: '2026-08-15',
        cantidad: 40,
        precioCompra: 17000,
        garantiaProveedor: null,
        factura: '003-001-0010022'
      },
      {
        proveedor: 'Importadora Ruta 2',
        fecha: '2026-09-28',
        cantidad: 20,
        precioCompra: 16500,
        garantiaProveedor: null,
        factura: '004-001-0005590'
      }
    ]
  },
  {
    nombre: 'Correa de distribución',
    categoria: 'Correas y Mangueras',
    precioBase: 145000,
    stockMinimo: 3,
    lotes: [
      {
        proveedor: 'Importadora Ruta 2',
        fecha: '2026-09-28',
        cantidad: 5,
        precioCompra: 98000,
        garantiaProveedor: 12,
        factura: '004-001-0005591'
      }
    ]
  }
]

// --- Generación de productos de relleno (para probar la paginación) -------
//
// Mismo formato que `productosData` (nombre, categoria, precioBase,
// stockMinimo, lotes), para poder mezclarse con él sin que el resto del
// script (búsqueda por nombre, alta vía /compras, idempotencia) tenga que
// saber de dónde salió cada producto.

const PROVEEDORES_NOMBRES = proveedoresData.map((p) => p.nombre)

// Fecha determinística relativa a una fecha de referencia fija (no a "hoy"):
// así el seed sigue siendo reproducible corrida tras corrida, que es lo que
// permite detectar productos "ya existentes" por nombre.
function fechaDesde(diasAtras) {
  const referencia = new Date('2026-10-20T00:00:00Z')
  referencia.setUTCDate(referencia.getUTCDate() - diasAtras)
  return referencia.toISOString().slice(0, 10)
}

// Una "plantilla" por categoría: nombres base (el tipo de producto) x
// variantes (marca, medida de neumático, o modelo de vehículo al que
// aplica el repuesto, según corresponda). El nombre final es
// "<base> — <variante>", por ejemplo "Pastillas de freno delanteras —
// Chevrolet Onix".
//
// `marcaPorVariante: true` indica que la variante ES una marca real (ej.
// "Bosch" en Baterías), y no un modelo de vehículo o una medida. En ese
// caso la marca NO se repite en el nombre (ya queda guardada en
// `marcaId`, y la UI la muestra en su propia columna — ver StockScreen):
// el nombre final es solo la base ("Batería 12V 45Ah"), y distintos
// productos de la misma base pero distinta marca comparten ese mismo
// nombre, diferenciados por `marcaId` (por diseño: son el mismo tipo de
// producto en distintas marcas, no productos con nombres distintos).
//
// Cuando no está presente `marcaPorVariante` ni `basesConMarca`, la
// variante es un modelo de vehículo (Filtros, Frenos, Correas) o un
// volumen (Lubricantes), no una marca: ahí la variante SÍ va en el
// nombre (es información propia del producto) y el producto queda sin
// marca (`marcaId: null`), a propósito — no hay un dato de marca de
// repuesto para esos casos con el criterio actual.
//
// Encendido es el caso especial: la variante es el vehículo (va en el
// nombre, como en Filtros/Frenos), pero además cada base tiene una marca
// fija propia (una bujía NGK y una Bosch son bases distintas, no
// variantes de una misma base). Por eso usa `basesConMarca` en vez de
// `bases`: una lista de { base, marca }, con `marca: null` para las
// bases que no tienen marca (ej. "Cable de bujía (juego)"). La marca NO
// va pegada al texto de la base (antes era "Bujía NGK"; ahora es
// "Bujía", con marca "NGK" aparte) para no duplicarla con el nombre.
const plantillasDeRelleno = [
  {
    categoria: 'Baterías',
    bases: [
      'Batería 12V 45Ah',
      'Batería 12V 50Ah',
      'Batería 12V 65Ah',
      'Batería 12V 70Ah',
      'Batería 12V 90Ah',
      'Batería 24V 100Ah'
    ],
    variantes: ['Bosch', 'Moura', 'Solite', 'Fulgor', 'Heliar', 'Willard'],
    marcaPorVariante: true,
    precioBase: 300000,
    garantiaMeses: 12
  },
  {
    categoria: 'Filtros',
    bases: ['Filtro de aceite', 'Filtro de aire', 'Filtro de combustible', 'Filtro de cabina'],
    variantes: [
      'Toyota Corolla',
      'Chevrolet Onix',
      'VW Gol',
      'Hyundai HB20',
      'Ford Ka',
      'Fiat Palio',
      'Renault Sandero',
      'Nissan March'
    ],
    precioBase: 40000,
    garantiaMeses: null
  },
  {
    categoria: 'Lubricantes',
    bases: [
      'Aceite 20W-50',
      'Aceite 15W-40',
      'Aceite sintético 5W-30',
      'Aceite sintético 5W-40',
      'Aceite de caja manual 80W-90',
      'Líquido de frenos DOT4',
      'Refrigerante concentrado'
    ],
    variantes: ['1 litro', '4 litros', '20 litros'],
    precioBase: 35000,
    garantiaMeses: null
  },
  {
    categoria: 'Frenos',
    bases: [
      'Pastillas de freno delanteras',
      'Pastillas de freno traseras',
      'Discos de freno',
      'Cintas de freno'
    ],
    variantes: [
      'Toyota Corolla',
      'Chevrolet Onix',
      'VW Gol',
      'Hyundai HB20',
      'Ford Ka',
      'Fiat Palio',
      'Renault Sandero',
      'Nissan March'
    ],
    precioBase: 150000,
    garantiaMeses: 6
  },
  {
    categoria: 'Neumáticos',
    bases: [
      '175/70 R13',
      '185/65 R14',
      '185/65 R15',
      '195/60 R15',
      '195/55 R16',
      '205/55 R16',
      '215/60 R16'
    ],
    variantes: ['Pirelli', 'Goodyear', 'Bridgestone', 'Continental', 'Firestone'],
    marcaPorVariante: true,
    precioBase: 420000,
    garantiaMeses: 24
  },
  {
    categoria: 'Encendido',
    basesConMarca: [
      { base: 'Bujía', marca: 'NGK' },
      { base: 'Bujía', marca: 'Bosch' },
      { base: 'Cable de bujía (juego)', marca: null },
      { base: 'Bobina de encendido', marca: null }
    ],
    variantes: [
      'Toyota Corolla',
      'Chevrolet Onix',
      'VW Gol',
      'Hyundai HB20',
      'Ford Ka',
      'Fiat Palio'
    ],
    precioBase: 25000,
    garantiaMeses: null
  },
  {
    categoria: 'Correas y Mangueras',
    bases: [
      'Correa de distribución',
      'Correa de alternador',
      'Correa poly-V',
      'Manguera de radiador superior'
    ],
    variantes: [
      'Toyota Corolla',
      'Chevrolet Onix',
      'VW Gol',
      'Hyundai HB20',
      'Ford Ka',
      'Fiat Palio'
    ],
    precioBase: 90000,
    garantiaMeses: 6
  }
]

function generarProductosDeRelleno() {
  const productos = []
  let contador = 0

  for (const plantilla of plantillasDeRelleno) {
    // Normaliza las dos formas de declarar bases a una sola lista de
    // { base, marcaFija }: las plantillas comunes (`bases: string[]`) no
    // traen una marca fija por base (`marcaFija: null`); Encendido, con
    // `basesConMarca`, sí la trae (ver comentario de `plantillasDeRelleno`).
    const entradasBase = plantilla.basesConMarca
      ? plantilla.basesConMarca.map((e) => ({ base: e.base, marcaFija: e.marca }))
      : plantilla.bases.map((base) => ({ base, marcaFija: null }))

    for (const { base, marcaFija } of entradasBase) {
      for (const variante of plantilla.variantes) {
        contador++

        // Variación determinística de precio/cantidad/stock mínimo a partir
        // del índice (no al azar, ver nota de reproducibilidad más arriba),
        // para que el listado generado no sea 100% uniforme: distintos
        // precios dentro de una misma categoría, y algunos productos con
        // cantidad por debajo de su stock mínimo (quedan marcados "Stock
        // bajo", útil para probar también ese filtro).
        const precioBase =
          Math.round((plantilla.precioBase * (1 + ((contador % 7) - 3) * 0.04)) / 100) * 100
        const cantidad = 1 + (contador % 15) // entre 1 y 15
        const stockMinimo = 3 + (contador % 6) // entre 3 y 8
        const proveedor = PROVEEDORES_NOMBRES[contador % PROVEEDORES_NOMBRES.length]

        // Marca (opcional, ver comentario de `plantillasDeRelleno`): fija
        // por base (Encendido), o la propia variante cuando esta es una
        // marca real (Baterías, Neumáticos). Si ninguna de las dos aplica,
        // el producto queda sin marca.
        let marca = null
        if (marcaFija !== null) {
          marca = marcaFija
        } else if (plantilla.marcaPorVariante) {
          marca = variante
        }

        // Nombre: cuando la marca sale de la variante (Baterías,
        // Neumáticos), la variante NO se repite acá — ya queda guardada en
        // `marcaId` y la UI la muestra en su propia columna. En los demás
        // casos la variante sigue siendo parte del nombre (vehículo al que
        // aplica, volumen, etc. — información propia del producto, no una
        // marca).
        const nombre = plantilla.marcaPorVariante ? base : `${base} — ${variante}`

        productos.push({
          nombre,
          categoria: plantilla.categoria,
          marca,
          precioBase,
          stockMinimo,
          lotes: [
            {
              proveedor,
              fecha: fechaDesde(10 + (contador % 90)),
              cantidad,
              precioCompra: Math.round((precioBase * 0.68) / 100) * 100,
              garantiaProveedor: plantilla.garantiaMeses,
              factura: `R-${String(contador).padStart(5, '0')}`
            }
          ]
        })
      }
    }
  }

  return productos
}

// --- Carga -----------------------------------------------------------------

async function obtenerOCrearCategoria(nombre) {
  const existentes = await api('/categorias')
  const encontrada = existentes.find((c) => c.nombre.toLowerCase() === nombre.toLowerCase())
  if (encontrada) return encontrada.id
  const creada = await api('/categorias', { method: 'POST', body: JSON.stringify({ nombre }) })
  console.log(`  + categoría creada: ${nombre}`)
  return creada.id
}

async function obtenerOCrearProveedor(nombre, contacto) {
  const existentes = await api('/proveedores')
  const encontrado = existentes.find((p) => p.nombre.toLowerCase() === nombre.toLowerCase())
  if (encontrado) return encontrado.id
  const creado = await api('/proveedores', {
    method: 'POST',
    body: JSON.stringify({ nombre, contacto })
  })
  console.log(`  + proveedor creado: ${nombre}`)
  return creado.id
}

async function obtenerOCrearMarca(nombre) {
  const existentes = await api('/marcas')
  const encontrada = existentes.find((m) => m.nombre.toLowerCase() === nombre.toLowerCase())
  if (encontrada) return encontrada.id
  const creada = await api('/marcas', { method: 'POST', body: JSON.stringify({ nombre }) })
  console.log(`  + marca creada: ${nombre}`)
  return creada.id
}

// `marcaId` es obligatorio pasarlo (null si el producto no tiene marca):
// desde que el nombre dejó de llevar pegada la marca (Baterías,
// Neumáticos, Encendido — ver `plantillasDeRelleno`), varios productos
// distintos comparten el mismo nombre exacto y solo se diferencian por su
// marca (ej. "Batería 12V 45Ah" existe una vez por cada una de las 6
// marcas de la plantilla). Buscar solo por nombre ya no alcanza: el
// primer resultado que matchee el nombre podría ser el de otra marca, y
// el script creería que ese producto ya existe sin haber cargado el que
// realmente le tocaba a esta marca.
async function buscarProductoPorNombre(nombre, marcaId) {
  // GET /api/productos ahora pagina desde el backend (ver routes/productos.ts,
  // 20/10/2026) y devuelve { items, total, pagina, porPagina } en vez de un
  // array plano — de ahí `.items`, no el resultado directo. Se pide
  // `porPagina=100`: alcanza para que el nombre buscado nunca quede fuera de
  // la página si `q` llega a matchear por nombre parcial a varios productos
  // (ej. "Filtro de aceite" matchea también "Filtro de aceite — Toyota
  // Corolla", etc.), incluyendo ahora varias marcas de un mismo nombre.
  const { items } = await api(`/productos?q=${encodeURIComponent(nombre)}&porPagina=100`)
  return (
    items.find(
      (p) => p.nombre.toLowerCase() === nombre.toLowerCase() && (p.marcaId ?? null) === marcaId
    ) ?? null
  )
}

async function main() {
  await esperarServidor()
  await iniciarSesion()

  console.log('Categorías:')
  const categoriaIds = {}
  for (const nombre of categoriasData) {
    categoriaIds[nombre] = await obtenerOCrearCategoria(nombre)
  }

  console.log('\nProveedores:')
  const proveedorIds = {}
  for (const { nombre, contacto } of proveedoresData) {
    proveedorIds[nombre] = await obtenerOCrearProveedor(nombre, contacto)
  }

  console.log('\nProductos y compras:')
  const todosLosProductos = [...productosData, ...generarProductosDeRelleno()]

  console.log('\nMarcas:')
  const marcaIds = {}
  const nombresDeMarca = new Set(
    todosLosProductos.map((p) => p.marca).filter((nombre) => nombre != null)
  )
  for (const nombre of nombresDeMarca) {
    marcaIds[nombre] = await obtenerOCrearMarca(nombre)
  }

  let productosCreados = 0
  let lotesCreados = 0
  for (const producto of todosLosProductos) {
    const marcaIdDelProducto = producto.marca ? marcaIds[producto.marca] : null
    const existente = await buscarProductoPorNombre(producto.nombre, marcaIdDelProducto)
    if (existente) {
      console.log(
        `  = ya existe, se omite: ${producto.nombre}` +
          (producto.marca ? ` (${producto.marca})` : '')
      )
      continue
    }

    const [primerLote, ...restoLotes] = producto.lotes

    const primeraCompra = await api('/compras', {
      method: 'POST',
      body: JSON.stringify({
        productoNuevo: {
          nombre: producto.nombre,
          categoriaId: categoriaIds[producto.categoria],
          marcaId: marcaIdDelProducto,
          precioBase: producto.precioBase,
          stockMinimo: producto.stockMinimo
        },
        proveedorId: proveedorIds[primerLote.proveedor],
        fecha: primerLote.fecha,
        cantidad: primerLote.cantidad,
        precioCompra: primerLote.precioCompra,
        garantiaProveedor: primerLote.garantiaProveedor,
        factura: primerLote.factura
      })
    })
    productosCreados++
    lotesCreados++

    for (const lote of restoLotes) {
      await api('/compras', {
        method: 'POST',
        body: JSON.stringify({
          productoId: primeraCompra.productoId,
          proveedorId: proveedorIds[lote.proveedor],
          fecha: lote.fecha,
          cantidad: lote.cantidad,
          precioCompra: lote.precioCompra,
          garantiaProveedor: lote.garantiaProveedor,
          factura: lote.factura
        })
      })
      lotesCreados++
    }

    console.log(
      `  + producto creado: ${producto.nombre}` +
        (producto.marca ? ` (${producto.marca})` : '') +
        ` — ${producto.lotes.length} lote/s`
    )
  }

  console.log(
    `\nListo. ${productosCreados} producto/s nuevo/s, ${lotesCreados} lote/s de compra cargado/s.`
  )
}

main().catch((err) => {
  console.error(`\nError: ${err.message}`)
  process.exitCode = 1
})
