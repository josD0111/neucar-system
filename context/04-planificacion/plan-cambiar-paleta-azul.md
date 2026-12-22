## Plan — B.6.1: Cambiar paleta al tema azul

### Paso 0 — Preparar rama
Crear rama desde `dev/sprint06`, por ejemplo `feature/paleta-azul`, ya que es un cambio transversal fácil de revisar en un PR aislado antes de mergear.

---

### Paso 1 — Definir y escribir los nuevos valores en `tokens.css`

Propuesta concreta (base `claro` del prototipo + overrides `azul` + info/ok nuevos, ya resueltos para no chocar con el acento azul):

```css
:root {
  --color-bg: #eef0f3;
  --color-surface: #ffffff;
  --color-text: #0f1317;
  --color-text-muted: #343c46;
  --color-border: #9aa3ae;
  --color-control-border: #4a535e;

  --color-accent: #0a4aa8;
  --color-on-accent: #ffffff;

  --color-sidebar-bg: #ffffff;
  --color-sidebar-text: #0f1317;

  --color-focus: #d96a00;

  --color-info: #3b7a7d;        /* teal, distinto del azul de acento */
  --color-info-bg: #e3f0f0;
  --color-ok: #3f7a4e;          /* verde, ajustado a la base más fría */
  --color-ok-bg: #e2f3e5;
  --color-alert: #9b1c1c;
  --color-alert-bg: #fde3e3;
}
```

Elegí `--color-info` en teal (no azul) a propósito: si el acento ya es azul fuerte, un badge "informativo" también azul se confundiría con un botón de acción. Marcado como ajustable según tu feedback visual.

Agrego `--color-info-bg`/`--color-ok-bg` como variables nuevas — hoy esos fondos de badge están hardcodeados (`#e4ebed`, `#e7efe9`), lo cual es justamente parte del problema a resolver en el paso 3.

---

### Paso 2 — Implementar `--color-focus` (foco de teclado)

No existe hoy ningún estilo de foco accesible (solo un `outline` puntual en `TablaDetalleVenta.tsx`). Agregar una regla global en `tokens.css`:

```css
:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}
```

Esto cubre automáticamente botones, inputs, selects y links sin tocar cada componente. Verificar después que no quede duplicado con el `outline` manual existente en `TablaDetalleVenta.tsx` (decidir si se saca o se deja, ya que ese caso es un estado de "edición", no de foco de teclado — son conceptos distintos, conviene dejarlo separado y no mezclarlo con `--color-focus`).

---

### Paso 3 — Resolver los hardcodeados que chocan con la nueva paleta

Encontré estos grupos, cada uno con su reemplazo:

| Archivo(s) | Hoy | Reemplazar por |
|---|---|---|
| `VentasScreen.tsx` (193, 798), badges "info" | `estiloBadge('var(--color-info)', '#e4ebed')` | `estiloBadge('var(--color-info)', 'var(--color-info-bg)')` |
| `VentasScreen.tsx` (807), `HistorialServiciosScreen.tsx` (771) | `'#e7efe9'` | `'var(--color-ok-bg)'` |
| `VentaScreen.tsx` (621-622) | `background: '#dcfce7', color: '#166534'` | `background: 'var(--color-ok-bg)', color: 'var(--color-ok)'` |
| ~13 casos de `color: '#fff'` junto a botones de acento/alerta/ok (`FormularioCobroPago`, `FooterVenta`, `Sidebar`, `LoginScreen`, etc.) | `color: '#fff'` fijo | `color: 'var(--color-on-accent)'` (si es botón de acento) — revisar caso por caso, porque algunos son texto sobre `--color-alert`, no sobre `--color-accent` |

**Caso aparte que requiere decisión, no solo reemplazo mecánico:**

`VentaScreen.tsx:435-436` — el badge de rol ("Rol: Administrador") usa `#eff6ff`/`#2563eb`, un azul. Con el acento ya azul, este badge se va a confundir visualmente con un botón de acción primaria. Propongo no usar azul para esto: cambiarlo a un estilo neutro sin relleno de color (solo borde + texto muted), ya que no es información de negocio, es un indicador de contexto de UI. Lo dejo para que lo confirmes vos o tu compañero antes de tocarlo.

---

### Paso 4 — Aplicar y revisar visualmente

1. Levantar `npm run dev` y recorrer pantalla por pantalla (las ~15 principales: Login, Sidebar, Stock, Venta, Ventas/Historial, Compra, Cliente, Órdenes de servicio, Historial de servicios, Categoría, Marca, Proveedor, Tipos de servicio).
2. Chequear especialmente:
   - Botones primarios (contraste texto/fondo con `--color-on-accent`).
   - Badges de estado (Crédito/Contado, Pagado/Pendiente) — que sigan siendo distinguibles entre sí.
   - Sidebar (fondo blanco + texto oscuro, verificar que el ítem activo se note bien contra fondo blanco).
   - Foco de teclado (Tab) en inputs y botones — confirmar que `--color-focus` se ve bien sobre fondo claro.
3. Dado el hardware (Celeron N3060, 4GB RAM), evitar tener Electron + editor + navegador simultáneos; probar con la app sola para que el HMR de Vite no se sienta lento.

---

