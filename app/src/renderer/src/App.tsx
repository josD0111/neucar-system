// src/renderer/src/App.tsx
//
// Raíz de la interfaz. Ahora la app exige iniciar sesión: mientras no haya un
// usuario autenticado se muestra la pantalla de login, y el rol que usan las
// pantallas sale del usuario real (ya no del selector "Ver como" del prototipo).
//
// El sidebar y "main" son hermanos dentro de un contenedor flex en fila
// (antes el sidebar usaba position: fixed, ver la corrección 08/11/2026 en
// Sidebar.tsx). Si el contenido de una pantalla (una tabla ancha, por
// ejemplo) fuerza scroll horizontal, ese scroll queda contenido dentro de
// "main" únicamente — el sidebar, al tener su propio overflow, nunca se
// mueve ni se angosta (flexShrink: 0).
//
// ZOOM: la interfaz completa (ver <EscalaApp> más abajo) se agranda con
// `transform: scale()` en vez del zoom nativo de Electron — ver la nota
// larga en main/index.ts sobre por qué (el zoom nativo pintaba el
// contenido recortado cerca del borde inferior). Por eso acá adentro se
// usa `height: '100%'` y no `100vh`: `100vh` apunta siempre al viewport
// real de la ventana, sin importar que un ancestro tenga `transform`, así
// que dentro de <EscalaApp> rompería las cuentas. `100%` en cambio hereda
// el tamaño ya compensado del wrapper.
//
// El factor de escala (antes una constante fija `ESCALA = 1.15`) ahora
// sale de <EscalaProvider> (ver data/EscalaContext.tsx) — configurable
// desde el ícono de ajustes en Sidebar.tsx, persistido en la máquina.

import { useState } from 'react'
import './design/tokens.css'
import { Sidebar, type Pantalla } from './components/Sidebar'
import { AuthProvider, useAuth } from './data/AuthContext'
import { StockAlertProvider } from './data/StockAlertContext'
import { EscalaProvider, useEscala } from './data/EscalaContext'
import { LoginScreen } from './screens/LoginScreen'
import { SetupInicialScreen } from './screens/SetupInicialScreen'
import { StockScreen } from './screens/StockScreen'
import { CategoriaScreen } from './screens/CategoriaScreen'
import { ProveedorScreen } from './screens/ProveedorScreen'
import { VentaScreen } from './screens/VentaScreen'
import { VentasScreen } from './screens/VentasScreen'
import { OrdenServicioScreen } from './screens/OrdenServicioScreen'
import { ClienteScreen } from './screens/ClienteScreen'
import { HistorialServiciosScreen } from './screens/HistorialServiciosScreen'
import { TiposServicioScreen } from './screens/TiposServicioScreen'
import { MarcaScreen } from './screens/MarcaScreen'
import { CompraScreen } from './screens/CompraScreen'
import { HistorialComprasScreen } from './screens/HistorialComprasScreen'
import { UsuariosScreen } from './screens/UsuariosScreen'
import { SeguimientoProductoScreen } from './screens/SeguimientoProductoScreen'

// A dónde se fue con un clic desde otra pantalla (seguimiento, historiales filtrados)
type Destino =
  | { pantalla: 'seguimiento'; productoId: number }
  | { pantalla: 'ventas'; ventaId: number }
  | { pantalla: 'historialCompras'; compraId: number }

// Parte de la app que solo se ve con sesión iniciada. Al cerrar sesión este
// componente se desmonta, así que la pantalla activa vuelve a "stock" sola.
function AppAutenticada(): React.JSX.Element {
  const [pantalla, setPantalla] = useState<Pantalla>('stock')
  const [destino, setDestino] = useState<Destino | null>(null)

  // Ir a una pantalla desde el menú lateral: se descarta cualquier filtro puntual
  const irAPantalla = (p: Pantalla): void => {
    setDestino(null)
    setPantalla(p)
  }
  // Ir a una pantalla con un dato puntual (producto, venta o compra)
  const irA = (d: Destino): void => {
    setDestino(d)
    setPantalla(d.pantalla)
  }

  return (
    <StockAlertProvider>
      <div style={{ height: '100%', overflow: 'hidden', display: 'flex' }}>
        <Sidebar pantallaActiva={pantalla} onCambiarPantalla={irAPantalla} />
        <main
          style={{
            flex: 1,
            minWidth: 0,
            height: '100%',
            overflowY: 'auto',
            overflowX: 'auto',
            // Padding reducido a 10px (Sprint 4, punto 8 — ajuste puntual de
            // este contenedor: no se tocó el token --space-5 porque también
            // lo usan Sidebar.tsx y ClienteScreen.tsx).
            padding: '10px',
            // Más aire abajo que en los otros lados (07/11/2026): en
            // pantallas largas (ej. Ficha de cliente con muchas deudas), al
            // scrollear hasta el final la última fila quedaba prácticamente
            // pegada al borde inferior de la ventana — no faltaba contenido
            // (se confirmó que el scroll sí llega hasta la última fila
            // real), pero daba la sensación visual de estar cortada. Con
            // más margen de respiro queda claro que se llegó al final.
            // Se mantiene la misma proporción (3x el padding) tras reducirlo.
            paddingBottom: 'calc(10px * 3)',
            boxSizing: 'border-box'
          }}
        >
          {pantalla === 'stock' && (
            <StockScreen onSeguir={(productoId) => irA({ pantalla: 'seguimiento', productoId })} />
          )}
          {pantalla === 'seguimiento' && destino?.pantalla === 'seguimiento' && (
            <SeguimientoProductoScreen
              productoId={destino.productoId}
              onVolver={() => irAPantalla('stock')}
              onVerVenta={(ventaId) => irA({ pantalla: 'ventas', ventaId })}
              onVerCompra={(compraId) => irA({ pantalla: 'historialCompras', compraId })}
            />
          )}
          {pantalla === 'categorias' && <CategoriaScreen />}
          {pantalla === 'marcas' && <MarcaScreen />}
          {pantalla === 'proveedores' && <ProveedorScreen />}
          {pantalla === 'compra' && <CompraScreen />}
          {pantalla === 'historialCompras' && (
            <HistorialComprasScreen
              compraIdInicial={
                destino?.pantalla === 'historialCompras' ? destino.compraId : undefined
              }
            />
          )}
          {pantalla === 'venta' && <VentaScreen />}
          {pantalla === 'ventas' && (
            <VentasScreen
              ventaIdInicial={destino?.pantalla === 'ventas' ? destino.ventaId : undefined}
              onSeguir={(productoId) => irA({ pantalla: 'seguimiento', productoId })}
            />
          )}
          {pantalla === 'servicio' && <OrdenServicioScreen />}
          {pantalla === 'historialServicios' && <HistorialServiciosScreen />}
          {pantalla === 'tiposServicio' && <TiposServicioScreen />}
          {pantalla === 'cliente' && <ClienteScreen />}
          {pantalla === 'usuarios' && <UsuariosScreen />}
        </main>
      </div>
    </StockAlertProvider>
  )
}

// Decide qué mostrar según el estado de la sesión.
function Contenido(): React.JSX.Element {
  const { usuario, cargando, hayUsuarios } = useAuth()

  // Mientras se verifica si había una sesión guardada, evitamos mostrar el login por un instante.
  if (cargando) {
    return <div style={{ padding: 'var(--space-5)' }}>Cargando…</div>
  }
  // Sin usuario autenticado y sin ningún usuario en el sistema todavía
  // (instalación recién hecha): setup inicial en vez de login (A.1, sprint 6).
  if (!usuario && hayUsuarios === false) return <SetupInicialScreen />
  // Sin usuario autenticado: pantalla de login.
  if (!usuario) return <LoginScreen />
  // Con usuario: el sistema. Cada pantalla que necesita el rol lo lee de
  // useAuth() directamente (ver VentaScreen.tsx, ClienteScreen.tsx), así que
  // ya no hace falta pasarlo como prop acá.
  return <AppAutenticada />
}

// Agranda toda la app con transform (no con el zoom nativo de Electron).
// El div exterior mide el 100% real de la ventana; el interior mide un
// porcentaje de eso (100 / escala) y se estira con `transform: scale`, así
// que visualmente vuelve a ocupar el 100% — pero el layout interno (scroll,
// overflow, getBoundingClientRect) se calcula sobre ese tamaño interior
// "chico", de forma simple y predecible, y recién al final todo el
// resultado ya resuelto se escala para pintarse más grande.
//
// `escala` sale de useEscala() (data/EscalaContext.tsx), no es una
// constante: por eso este componente necesita estar DENTRO de
// <EscalaProvider> (ver <App> más abajo), y se recalcula solo cuando
// cambia (al tocar el ícono de ajustes en Sidebar.tsx).
function EscalaApp({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { escala } = useEscala()
  const escalaInversa = `${100 / escala}%`
  return (
    <div style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
      <div
        style={{
          width: escalaInversa,
          height: escalaInversa,
          transform: `scale(${escala})`,
          transformOrigin: 'top left'
        }}
      >
        {children}
      </div>
    </div>
  )
}

function App(): React.JSX.Element {
  return (
    <div style={{ width: '100vw', height: '100vh', overflow: 'hidden' }}>
      <EscalaProvider>
        <EscalaApp>
          <AuthProvider>
            <Contenido />
          </AuthProvider>
        </EscalaApp>
      </EscalaProvider>
    </div>
  )
}

export default App
