import { app, shell, BrowserWindow, ipcMain, screen, dialog } from 'electron'
import { join } from 'path'
import { writeFile } from 'node:fs/promises'
import type { Server } from 'node:http'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { initDb } from './db/client'
import { startServer } from './api/server'
import { seedTiposServicio } from './db/seed'
let apiServer: Server | null = null

// Referencia a la última ventana de visualización de PDF abierta (ver
// ipcMain.handle('pdf:visualizar', ...) más abajo). Se usa solo para
// cerrarla antes de abrir una nueva, así nunca quedan varias acumuladas si
// el usuario pide el PDF repetidas veces sin cerrar la anterior — cada
// BrowserWindow es un proceso renderer de Chromium aparte, no es gratis en
// memoria dejarlas abiertas sin control.
let ventanaPdfActual: BrowserWindow | null = null

// Abre un PDF generado por el renderer (ej. comprobante de saldo de
// cliente, HU-12) con el lector de PDF predeterminado del sistema.
//
// Por qué no alcanza con window.open(URL.createObjectURL(blob)) desde el
// renderer: una URL blob: vive solo dentro del proceso (webContents) que la
// creó. window.open() intenta abrir otra ventana —y por lo tanto otro
// webContents—, que no puede resolver esa URL; el setWindowOpenHandler de
// acá abajo la termina pasando a shell.openExternal(), que tampoco entiende
// el esquema blob: (de ahí el error "No se ha podido abrir el URI" /
// "La ubicación especificada no está soportada" al intentarlo). La forma
// correcta en Electron es mandar el contenido del PDF (como base64, vía
// IPC) al proceso principal, que lo escribe a un archivo temporal real y lo
// abre con shell.openPath — mismo mecanismo que usa cualquier aplicación de
// escritorio para "abrir con la app predeterminada".
ipcMain.handle('pdf:abrir', async (_evento, base64: string, nombreArchivo: string) => {
  // Se sanitiza el nombre por las dudas (viene del backend, pero un archivo
  // temporal no debería depender de eso para ser seguro) y se le antepone
  // un timestamp para no pisar un PDF anterior con el mismo nombre que
  // pueda seguir abierto en el lector del sistema.
  const nombreSeguro = nombreArchivo.replace(/[^a-zA-Z0-9._-]/g, '_') || 'comprobante.pdf'
  const rutaArchivo = join(app.getPath('temp'), `neucar-${Date.now()}-${nombreSeguro}`)
  await writeFile(rutaArchivo, Buffer.from(base64, 'base64'))

  // Importante: NO se espera (await) la promesa de shell.openPath() para
  // resolver este handler. En Linux (sobre todo con escritorios que usan
  // xdg-desktop-portal, como GNOME en Debian), esa promesa no se resuelve
  // hasta que el usuario CIERRA el lector de PDF que se abrió — no es un
  // detalle de implementación nuestro, es así como responde el portal del
  // sistema. Si se esperara acá, el renderer (ver client.ts,
  // abrirPdfAutenticado) quedaría con el botón en "Generando…" todo el
  // tiempo que el usuario tenga el PDF abierto, en vez de solo mientras se
  // prepara el archivo. Lo que a nosotros nos interesa es que el archivo ya
  // esté escrito y que se haya disparado la apertura; si falla, se loguea
  // acá (no hay forma simple de devolverle el error al renderer sin volver
  // a bloquear la respuesta por lo mismo).
  shell.openPath(rutaArchivo).then((error) => {
    if (error) console.error(`No se pudo abrir el PDF temporal (${rutaArchivo}):`, error)
  })
})

// Visualiza un PDF generado en memoria con el visor de PDF integrado de
// Chromium (Sprint 5, punto 1 — listado de stock), en vez de delegar al
// lector de PDF del sistema operativo como hace 'pdf:abrir'.
//
// Diferencias con 'pdf:abrir' (no se reemplaza ese handler, conviven las
// dos vías mientras no se decida migrar venta/saldo a esta también):
//   - No se escribe ningún archivo temporal: el PDF se carga directo como
//     `data:` URL, así que no hay nada que limpiar después (a diferencia
//     de 'pdf:abrir', que deja un archivo en app.getPath('temp') por cada
//     vez que se usa y nunca lo borra).
//   - No depende de que el sistema tenga un lector de PDF externo
//     asociado: el visor viene con el propio Electron (Chromium), así que
//     el comportamiento es el mismo sin importar qué tenga instalado la
//     PC del taller.
//   - `webPreferences.plugins: true` es lo que habilita ese visor interno;
//     sin esto Electron intentaría descargar el `data:` URL en vez de
//     mostrarlo. El visor trae sus propios botones de imprimir/descargar
//     en la barra superior, así que por ahora no se agrega un botón propio
//     en la app que llame a webContents.print() — se prueba primero así
//     de simple en Stock antes de decidir si vale la pena en el resto.
//
// Como mucho una ventana de PDF abierta a la vez: si ya hay una (de un
// pedido anterior que el usuario no cerró), se cierra antes de abrir la
// nueva, en vez de reutilizarla (recargarle el contenido). Se prefirió
// cerrar-y-crear antes que reusar porque evita tener que manejar casos
// raros de la ventana reusada (por ejemplo, que se haya cerrado de una
// forma que no disparó 'closed' a tiempo) — el costo de crear una
// BrowserWindow nueva cada vez ya se paga igual hoy, así que no es un
// costo extra que esto agregue.
ipcMain.handle('pdf:visualizar', async (_evento, base64: string, titulo: string) => {
  if (ventanaPdfActual && !ventanaPdfActual.isDestroyed()) ventanaPdfActual.close()

  const ventanaPdf = new BrowserWindow({
    width: 900,
    height: 1000,
    title: titulo,
    webPreferences: { plugins: true }
  })
  ventanaPdf.setMenu(null)
  ventanaPdfActual = ventanaPdf
  // Si el usuario la cierra (o se cierra sola), que deje de ser "la
  // ventana actual" — si no, la próxima llamada intentaría cerrar una
  // ventana ya destruida (el chequeo isDestroyed() de arriba cubre ese
  // caso igual, pero limpiar la referencia es más prolijo que depender
  // solo de ese chequeo).
  ventanaPdf.on('closed', () => {
    if (ventanaPdfActual === ventanaPdf) ventanaPdfActual = null
  })
  await ventanaPdf.loadURL(`data:application/pdf;base64,${base64}`)
})

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    // Tamaño aumentado en Sprint 2 (25/10/2026): el 900x670 original (Sprint
    // 1) se quedó chico para VentaScreen.tsx, cuya tabla de ítems (hasta 8
    // columnas para el rol Administrador: producto, lote, cantidad, precio
    // base, precio a cobrar, forma de pago, garantía, fecha de pago
    // prevista) necesita más ancho disponible que el resto de las pantallas
    // de Sprint 1. `minWidth`/`minHeight` evitan que se pueda achicar por
    // debajo de un tamaño donde el sidebar (220px) deja de tener sentido.
    //
    // Actualizado en `feature/responsividad` (ver
    // `plan-responsividad-pantallas.md`): 800x600 es la resolución mínima
    // real acordada con el equipo (antes decía 1000x600 pero no se hacía
    // cumplir, ver el bug corregido más abajo en `ready-to-show`).
    width: 1200,
    height: 760,
    minWidth: 800,
    minHeight: 600,
    // Título de la ventana (antes quedaba en "Electron", el valor por
    // defecto del scaffold de electron-vite, porque nunca se había
    // personalizado ni acá ni en el <title> de index.html — corregido
    // 23/12/2026). Se pasa acá además de cambiar index.html para que no
    // parpadee "Electron" el instante antes de que cargue la página.
    title: 'Sistema Neucar',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  // Letra más grande (pedido del dueño, ver sprint-2-backlog.md punto 6).
  //
  // Historia de esto (para no repetir los mismos dos bugs):
  // 1) Al principio se usaba la propiedad CSS `zoom` en tokens.css. Esa,
  //    combinada con los contenedores con scroll propio de App.tsx, hacía
  //    que el scroll de las pantallas largas se cortara antes de llegar al
  //    final (bug reportado 07/11/2026).
  // 2) Se cambió a `webContents.setZoomFactor()`, el zoom NATIVO de
  //    Electron/Chromium (lo mismo que Ctrl+/Ctrl- en un navegador). Eso
  //    sacó el bug de scroll, pero trajo uno nuevo y peor (encontrado
  //    08/11/2026): con setZoomFactor activo, `window.innerHeight` y
  //    getBoundingClientRect() reportan la geometría "zoomeada" bien, pero
  //    lo que Chromium efectivamente PINTA en pantalla queda escalado una
  //    vez más sobre eso — confirmado comparando capturas reales contra las
  //    coordenadas que da el DOM: el contenido cercano al borde inferior
  //    (ej. el botón "Cerrar sesión" del sidebar) se renderizaba ~80px más
  //    abajo de donde el layout decía, quedando recortado por el borde de
  //    la ventana sin ninguna forma de scrollearlo (el propio Chromium cree
  //    que no hay overflow). No es un problema de cuándo se aplica el zoom
  //    ni de position:fixed — se probó reordenar vs. maximize() y sacar el
  //    position:fixed del sidebar, sin cambios.
  //
  // La solución (acá) es no usar NINGÚN mecanismo de zoom de Electron, y en
  // cambio escalar la interfaz con `transform: scale()` en CSS puro, en el
  // componente raíz (ver App.tsx) — eso no pasa por el pipeline de zoom de
  // Electron, así que no hereda ninguno de los dos bugs.
  mainWindow.on('ready-to-show', () => {
    // Pedido del dueño (07/11/2026): que la ventana arranque maximizada en
    // vez del tamaño fijo de arriba (1200x760) — con una pantalla chica del
    // taller, un tamaño fijo deja franjas de escritorio sin usar.
    //
    // Corrección 08/11/2026: mainWindow.maximize() le pide al gestor de
    // ventanas que maximice, pero algunos entornos de escritorio Linux
    // responden con el tamaño COMPLETO de la pantalla (1280x720, por
    // ejemplo), sin descontar la barra superior del sistema — confirmado
    // con datos reales de DevTools de un equipo real: el contenido de la
    // sidebar entraba perfecto dentro de la ventana (scrollHeight ==
    // clientHeight, sin overflow), pero la parte de abajo (el botón
    // "Cerrar sesión") quedaba tapada por esa barra superior, fuera del
    // área visible. En vez de confiar en maximize(), se fija el tamaño y
    // posición de la ventana directamente al "workArea" que reporta el
    // sistema operativo — que si descuenta correctamente barras y paneles.
    //
    // Corrección adicional (`feature/responsividad`): el código decía
    // soportar un mínimo (`minWidth`/`minHeight`) pero `setBounds()` no lo
    // verificaba — en una pantalla real más chica que ese mínimo (ej.
    // 960x720 con el minWidth viejo de 1000), la ventana quedaba por
    // debajo de lo que el layout necesita, sin ningún aviso. Ahora se
    // fuerza el mínimo real aunque la pantalla sea más chica (la ventana
    // puede terminar más grande que el área útil; es preferible a mentir
    // sobre cuál es el tamaño mínimo soportado).
    const areaUtil = screen.getPrimaryDisplay().workArea
    const [minAncho, minAlto] = mainWindow.getMinimumSize()
    mainWindow.setBounds({
      x: areaUtil.x,
      y: areaUtil.y,
      width: Math.max(areaUtil.width, minAncho),
      height: Math.max(areaUtil.height, minAlto)
    })
    mainWindow.show()
  })

  // Corrección 08/11/2026: Chromium guarda el nivel de zoom nativo POR
  // ORIGEN y lo vuelve a aplicar solo en cada arranque, aunque el código no
  // llame a setZoomFactor en absoluto (quedó guardado de cuando esta app sí
  // lo usaba, antes de pasar a `transform: scale()` en App.tsx — ver la
  // nota larga más arriba). Sin este freno, ese 1.15 heredado se suma al
  // 1.15 de `transform: scale()`, dando un zoom real de ~1.32x en vez de
  // 1.15x (confirmado midiendo devicePixelRatio: daba 1.15 en vez de 1
  // antes de este fix). Por eso se fuerza explícitamente a 1 acá: así el
  // ÚNICO zoom que se aplica es el de `transform: scale()`.
  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.webContents.setZoomFactor(1)
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.electron')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // --- Inicialización de la base de datos (PGlite + Drizzle) ---
  // initDb() ya incluye aplicar las migraciones pendientes (ver
  // db/client.ts, aplicarMigraciones, y context/04-planificacion/
  // plan-migraciones-produccion.md). Si eso falla, la base puede haber
  // quedado con un schema a medio aplicar: no tiene sentido seguir
  // arrancando la app contra eso (seedTiposServicio, el servidor Express y
  // la ventana asumen todas que el schema actual ya existe). Se corta acá,
  // con un mensaje que el dueño del taller pueda entender sin mirar la
  // consola — no es un error que un usuario sin conocimientos técnicos
  // pueda resolver solo, así que el mensaje lo deja claro en vez de
  // sugerir reintentarlo.
  let db
  try {
    db = await initDb()
  } catch (error) {
    console.error('[db] Error al inicializar la base de datos:', error)
    dialog.showErrorBox(
      'No se pudo iniciar Neucar',
      'Ocurrió un error al preparar la base de datos y la aplicación no ' +
        'puede continuar. Por favor contactá a soporte técnico y compartí ' +
        'el siguiente detalle:\n\n' +
        String(error instanceof Error ? error.stack || error.message : error)
    )
    app.exit(1)
    return
  }
  // Ya no se siembra ningún usuario (ver A.1, sprint 6, y el comentario al
  // inicio de db/seed.ts): el primer Administrador lo crea el propio dueño
  // del sistema desde la pantalla de setup inicial.
  await seedTiposServicio(db)
  // --- Servidor local (Express) que expone la lógica de negocio ---
  // Ver src/main/api/server.ts y stack-tecnologico.md, sección 3.
  apiServer = startServer(db)

  ipcMain.on('ping', () => console.log('pong'))

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  apiServer?.close()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
