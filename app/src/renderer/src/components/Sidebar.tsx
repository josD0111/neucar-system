// src/renderer/src/components/Sidebar.tsx
//
// Navegación lateral. "Stock" va primero: es la funcionalidad que el dueño
// identificó como más importante del sistema.
// En la parte inferior muestra quién está logueado y el botón para cerrar sesión
// (reemplaza al selector "Ver como" del prototipo).

import { useEffect } from 'react'
import { useAuth } from '../data/AuthContext'
import { useStockAlert } from '../data/StockAlertContext'

export type Pantalla =
  | 'stock'
  | 'categorias'
  | 'proveedores'
  | 'compra'
  | 'historialCompras'
  | 'venta'
  | 'ventas'
  | 'servicio'
  | 'historialServicios'
  | 'tiposServicio'
  | 'cliente'
  | 'marcas'
export type Rol = 'Administrador' | 'Empleado'

interface SidebarProps {
  pantallaActiva: Pantalla
  onCambiarPantalla: (p: Pantalla) => void
}

const items: { id: Pantalla; label: string; soloAdmin?: boolean }[] = [
  { id: 'stock', label: 'Control de stock' },
  // Categorías de producto: las gestiona solo el Administrador (HU-01.1) —
  // mismo criterio que Marcas. El Empleado igual las consulta desde Stock
  // (filtro "por categoría"), pero eso no pasa por esta pantalla.
  { id: 'categorias', label: 'Categorías', soloAdmin: true },
  // Marcas de producto: las gestiona solo el Administrador.
  { id: 'marcas', label: 'Marcas', soloAdmin: true },
  // Proveedores: los gestiona solo el Administrador (HU-14/HU-15) — mismo
  // criterio que Categorías y Marcas. El Empleado igual ve el nombre del
  // proveedor de un lote desde Stock y desde Ventas, pero no por acá.
  { id: 'proveedores', label: 'Proveedores', soloAdmin: true },
  { id: 'compra', label: 'Nueva compra', soloAdmin: true },
  { id: 'historialCompras', label: 'Historial de compras', soloAdmin: true },
  { id: 'venta', label: 'Nueva venta' },
  { id: 'ventas', label: 'Historial de ventas', soloAdmin: true },
  { id: 'servicio', label: 'Orden de servicio' },
  { id: 'historialServicios', label: 'Historial de servicios' },
  // Catálogo de tipos de servicio: lo gestiona solo el Administrador.
  { id: 'tiposServicio', label: 'Tipos de servicio', soloAdmin: true },
  { id: 'cliente', label: 'Ficha de cliente' }
]

export function Sidebar({ pantallaActiva, onCambiarPantalla }: SidebarProps): React.JSX.Element {
  // Datos del usuario logueado y la acción de cerrar sesión.
  const { usuario, cerrarSesion } = useAuth()

  // Contador de "Control de stock" (HU-08): se recalcula cada vez que se
  // cambia de pantalla — para Empleado no hace nada, porque refrescar() ya
  // se frena solo cuando el rol no es Administrador (ver StockAlertContext).
  const { contador: stockBajo, refrescar: refrescarStockBajo } = useStockAlert()
  useEffect(() => {
    refrescarStockBajo()
  }, [pantallaActiva, refrescarStockBajo])

  return (
    <aside
      className="no-print"
      style={{
        // Corrección 07-08/11/2026 (ver también App.tsx y main/index.ts):
        // este <aside> usaba position: fixed y no tenía overflow-y, así que
        // si su contenido no entraba en la altura disponible, la parte de
        // abajo (el botón "Cerrar sesión") quedaba recortada sin forma de
        // scrollearla. Ahora es un ítem flex normal, hermano de <main>, con
        // su propio overflow-y: auto como red de seguridad si alguna vez el
        // contenido no entra (logo + muchos ítems de menú en una ventana
        // chica, por ejemplo).
        height: '100%',
        width: 'var(--sidebar-width)',
        background: 'var(--color-surface)',
        borderRight: '1px solid var(--color-border)',
        display: 'flex',
        flexDirection: 'column',
        padding: 'var(--space-4) 0',
        flexShrink: 0,
        boxSizing: 'border-box',
        overflowY: 'auto',
        overflowX: 'hidden'
      }}
    >
      <div style={{ padding: '0 var(--space-4)', marginBottom: 'var(--space-5)' }}>
        <div
          style={{
            fontFamily: 'var(--font-data)',
            fontSize: 22,
            fontWeight: 600,
            letterSpacing: 0.5
          }}
        >
          Neucar
        </div>
        <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Sistema de taller</div>
      </div>

      <nav style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {items
          .filter((item) => !item.soloAdmin || usuario?.rol === 'Administrador')
          .map((item) => (
            <button
              key={item.id}
              onClick={() => onCambiarPantalla(item.id)}
              // Sprint 5.2, punto 8: el hover (fondo + transición) vive en la
              // clase `.item-sidebar` (main.css), no acá. Solo se aplica si el
              // ítem no está activo — el activo ya tiene su propio fondo fijo
              // más abajo y no debe mostrar además un hover (mismo criterio
              // que `.fila-clickeable`/`.fila-seleccionada` en
              // ClienteScreen.tsx).
              className={pantallaActiva === item.id ? undefined : 'item-sidebar'}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                textAlign: 'left',
                padding: 'var(--space-2) var(--space-4)',
                border: 'none',
                // Sin fondo inline cuando no está activo: lo resuelve
                // `.item-sidebar` en CSS (reposo transparente, hover
                // --color-border, el que ya funcionaba bien) — un valor
                // inline le ganaría siempre a su :hover, igual que ya
                // pasaba en .tarjeta-clickeable.
                // Activo: oscurece --color-border con `color-mix()`, mismo
                // mecanismo que `.fila-seleccionada` (ClienteScreen.tsx)
                // pero al 24% en vez de 12% — acá el punto de partida del
                // hover ya es --color-border (no uno más claro como en
                // Cliente), así que con 12% la diferencia entre activo y
                // hover no se notaba.
                background:
                  pantallaActiva === item.id
                    ? 'color-mix(in srgb, var(--color-border), black 24%)'
                    : undefined,
                borderLeft:
                  pantallaActiva === item.id
                    ? '3px solid var(--color-accent)'
                    : '3px solid transparent',
                fontWeight: pantallaActiva === item.id ? 600 : 400,
                color: 'var(--color-text)'
              }}
            >
              <span>{item.label}</span>
              {/* Recordatorio de stock bajo (HU-08), solo Administrador y solo
                si hay algo que mostrar — decisión del dueño, 16/11/2026: no
                filtra solo al hacer clic, es nada más un recordatorio para
                que entre y use los filtros que ya tiene ahí. */}
              {item.id === 'stock' && usuario?.rol === 'Administrador' && !!stockBajo && (
                <span
                  className="font-data"
                  title={`${stockBajo} producto${stockBajo === 1 ? '' : 's'} con stock bajo`}
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: '#fff',
                    background: 'var(--color-alert)',
                    borderRadius: 999,
                    minWidth: 18,
                    height: 18,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 5px'
                  }}
                >
                  {stockBajo}
                </span>
              )}
            </button>
          ))}
      </nav>

      {/* Zona inferior: usuario actual y cierre de sesión */}
      <div style={{ marginTop: 'auto', padding: '0 var(--space-4)' }}>
        <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Sesión iniciada como</div>
        <div style={{ fontWeight: 600 }}>{usuario?.nombre}</div>
        <div
          style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 'var(--space-2)' }}
        >
          {usuario?.rol}
        </div>
        <button
          onClick={() => cerrarSesion()}
          style={{
            width: '100%',
            padding: 'var(--space-2)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius)',
            background: 'transparent',
            color: 'var(--color-text)'
          }}
        >
          Cerrar sesión
        </button>
      </div>
    </aside>
  )
}
