// src/renderer/src/components/Sidebar.tsx
//
// Navegación lateral. "Stock" va primero: es la funcionalidad que el dueño
// identificó como más importante del sistema.
// En la parte inferior muestra quién está logueado y el botón para cerrar sesión
// (reemplaza al selector "Ver como" del prototipo).

import { useEffect, useState } from 'react'
import { useAuth } from '../data/AuthContext'
import { useStockAlert } from '../data/StockAlertContext'
import { useEscala, type TamanoInterfaz } from '../data/EscalaContext'
import { Modal } from './Modal'
import { estiloBotonPrincipal, estiloBotonSecundario } from './formularioBase'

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
  | 'usuarios'
  | 'seguimiento'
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
  { id: 'cliente', label: 'Ficha de cliente' },
  // Gestión de usuarios del sistema (A.1, sprint 6): enteramente administrativa.
  { id: 'usuarios', label: 'Usuarios', soloAdmin: true }
]

// Las 3 opciones de tamaño, en el orden en que se muestran en el modal.
const OPCIONES_TAMANO: { id: TamanoInterfaz; label: string }[] = [
  { id: 'pequena', label: 'Pequeña' },
  { id: 'normal', label: 'Normal' },
  { id: 'grande', label: 'Grande' }
]

// Modal de ajustes (hoy solo tiene el tamaño de letra; si se agrega algo
// más a futuro, va acá adentro en vez de sumar otro ícono al header).
function ModalAjustes({ onCerrar }: { onCerrar: () => void }): React.JSX.Element {
  const { tamano, setTamano } = useEscala()
  return (
    <Modal titulo="Ajustes" ancho={340} onCerrar={onCerrar}>
      <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 0 }}>
        Tamaño de letra
      </p>
      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
        {OPCIONES_TAMANO.map((opcion) => (
          <button
            key={opcion.id}
            onClick={() => setTamano(opcion.id)}
            style={{
              ...(tamano === opcion.id ? estiloBotonPrincipal : estiloBotonSecundario),
              flex: 1
            }}
          >
            {opcion.label}
          </button>
        ))}
      </div>
    </Modal>
  )
}

export function Sidebar({ pantallaActiva, onCambiarPantalla }: SidebarProps): React.JSX.Element {
  // Datos del usuario logueado y la acción de cerrar sesión.
  const { usuario, cerrarSesion } = useAuth()
  const [ajustesAbiertos, setAjustesAbiertos] = useState(false)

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
      <div style={{ padding: '0 var(--space-4)', marginBottom: 'var(--space-3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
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
          {/* Ajustes (hoy: tamaño de letra). Va acá y no cerca de "Cerrar
              sesión" porque es una preferencia de la interfaz, no algo de la
              sesión — ver plan-responsividad-pantallas.md, Paso 3. */}
          <button
            onClick={() => setAjustesAbiertos(true)}
            aria-label="Ajustes"
            title="Ajustes"
            style={{
              border: 'none',
              background: 'none',
              fontSize: 18,
              lineHeight: 1,
              padding: 4,
              color: 'var(--color-text-muted)',
              cursor: 'pointer'
            }}
          >
            ⚙
          </button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Sistema de taller</div>
      </div>

      {ajustesAbiertos && <ModalAjustes onCerrar={() => setAjustesAbiertos(false)} />}

      <nav
        style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '0 var(--space-3)' }}
      >
        {items
          .filter((item) => !item.soloAdmin || usuario?.rol === 'Administrador')
          .map((item) => (
            <button
              key={item.id}
              onClick={() => onCambiarPantalla(item.id)}
              // El recuadro (borde + fondo sutil + hover) vive siempre en la
              // clase `.item-sidebar` (main.css) — ahora se aplica también
              // al ítem activo, a diferencia de antes: el inline de abajo
              // pisa background/border-color/color igual, porque un inline
              // style le gana a cualquier regla de la hoja de estilos,
              // :hover incluido (mismo motivo por el que antes se evitaba
              // mezclar clase e inline en .tarjeta-clickeable, pero acá no
              // hace falta esa precaución porque no competimos por la misma
              // propiedad sin pisarla a propósito).
              className="item-sidebar"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                textAlign: 'left',
                padding: 'var(--space-2) var(--space-3)',
                // Activo: antes era un gris oscuro (`color-mix` sobre
                // --color-border) con texto --color-text casi negro, poco
                // legible. Ahora usa --color-accent sólido + borde del mismo
                // color, como el prototipo de paleta azul, con texto
                // --color-on-accent. Inactivo: sin pisar nada, así se ve el
                // recuadro sutil + hover que define `.item-sidebar`.
                background: pantallaActiva === item.id ? 'var(--color-accent)' : undefined,
                borderColor: pantallaActiva === item.id ? 'var(--color-accent)' : undefined,
                fontWeight: pantallaActiva === item.id ? 600 : 400,
                color: pantallaActiva === item.id ? 'var(--color-on-accent)' : 'var(--color-text)'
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
                    color: 'var(--color-on-accent)',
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
          // Antes tenía un borde fijo sin hover (único botón del sidebar sin
          // feedback al pasar el mouse) y un borde-radio propio distinto al
          // del resto. Reutiliza `.item-sidebar` (main.css) para el mismo
          // recuadro + hover que los ítems de navegación, en vez de un
          // estilo aparte.
          className="item-sidebar"
          style={{
            width: '100%',
            padding: 'var(--space-2)',
            color: 'var(--color-text)'
          }}
        >
          Cerrar sesión
        </button>
      </div>
    </aside>
  )
}
