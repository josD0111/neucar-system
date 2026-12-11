# Backlog — Sprint 5

*Basado en la reunión del equipo registrada en `docs/02-planificacion/planificacion-sprint05.md`. Foco: mejoras de experiencia de interacción (UX) sobre pantallas ya cerradas en sprints anteriores, no cambios de modelo de datos. No incluye los dos puntos de esa reunión marcados "A confirmar" — son preguntas para el dueño, no tareas (ver sección "Fuera de este sprint").*

## Nota de alcance: esto NO es el punto 11 (Sprint 3/4)

El punto 11 de Sprint 4 (bloqueado) es específicamente sobre una **paleta de colores nueva** (`prototipos/propuesta_visual_neucar.html`) a validar con el dueño antes de tocar `design/tokens.css`. Los puntos de este backlog son ajustes puntuales de **interacción** (área de click, hover, altura de modal, confirmación de borrado) sobre la paleta ya vigente, decididos por el equipo a partir de dificultades de uso que observó el dueño con la interfaz actual — no un rediseño visual. Para no repetir la ambigüedad:

- Ningún ítem de este backlog debe tocar `design/tokens.css` ni agregar colores nuevos. Donde se necesite más contraste (ver punto 1), se reutiliza un token ya existente y ya usado en el resto de la app (`--color-text`), no se define uno nuevo.
- La descripción del punto 11 en `sprint-4-backlog.md` se actualiza (ver abajo) para dejar esta distinción explícita y que no se preste a confusión en sprints futuros.

## 1. Control de Stock

- [ ] Ampliar el área de click para desplegar el detalle de un producto (hoy solo responde el ícono de flecha, en `StockScreen.tsx`) — que toda la fila sea clickeable, o al menos nombre + flecha.
- [ ] Corregir que el desplegable de marca/categoría (modal de editar producto) y el de proveedor (modal de editar lote) no se vean recortados. **Causa real, no es solo "el modal es bajo":** `Modal.tsx` tiene `overflowY: auto` en su contenedor, y `SelectorBuscable.tsx` dibuja su lista con `position: absolute` dentro de ese contenedor — el scroll del modal recorta la lista en vez de dejarla flotar por encima. Evaluar `position: fixed` con cálculo de posición, o renderizar la lista en un portal fuera del contenedor con scroll, en vez de simplemente agrandar el modal (agrandarlo no arregla el recorte, solo lo hace menos frecuente).
- [ ] Oscurecer el color de las etiquetas de campo (hoy `--color-text-muted`, gris claro) para mejor legibilidad. Cambiar `Campo` en `formularioBase.tsx` (línea ~41) a `--color-text` (token ya existente, no uno nuevo) — no tocar `tokens.css`.
- [ ] Agregar hover al listado de productos de `StockScreen.tsx` (no lo tiene hoy).
- [ ] Reemplazar la confirmación inline del botón "Eliminar" (lote y/o producto, a confirmar alcance exacto con el compañero) por un modal de confirmación, reutilizando `Modal.tsx`.
- [ ] Reemplazar el `<a href={urlPdfListadoStock(...)}>` de "Imprimir listado" (`StockScreen.tsx`, línea ~405) por el mismo mecanismo ya usado para el comprobante de cliente (`abrirPdfAutenticado` + IPC `pdf:abrir` + `shell.openPath`, ver `api/client.ts` y `main/index.ts`) para que no abra el navegador del sistema. Como este PDF no exige sesión, se puede simplificar esa función o crear una variante sin `Authorization`, en vez de duplicar el mecanismo.

## 2. Categorías, marcas, proveedores

- [ ] Agregar modal de edición y modal de confirmación de borrado en Categorías, Marcas y Proveedores (mismo patrón que Productos, Sprint 4 punto 2).
- [ ] **Agregar la opción de eliminar proveedor — no es solo un botón faltante.** Verificado en el código: `routes/proveedores.ts` no tiene ningún verbo `DELETE` (a diferencia de `routes/categorias.ts`, que sí). El criterio para el caso de FK (proveedor con compras asociadas) **ya está resuelto en categorías, no es una decisión pendiente**: `routes/categorias.ts` (líneas ~104-123) captura la violación de FK con `esViolacionFk` y devuelve un mensaje claro en vez de bloquear antes o permitir sin control. El propio comentario en `ProveedorScreen.tsx` (líneas 4-8) ya anticipa replicar ese mismo patrón. Hay que:
  - Agregar `router.delete('/:id', requireRole('Administrador'), ...)` en `routes/proveedores.ts`, con el mismo catch de `esViolacionFk` que categorías (mensaje: "no se puede eliminar: hay compras que usan este proveedor").
  - Agregar el método `eliminar` correspondiente en `api/proveedores.ts`.
  - Agregar el botón en `ProveedorScreen.tsx` con su modal de confirmación.

## 3. Nueva compra / Historial de compras / Historial de ventas

- [ ] Agregar hover al listado de productos en la pantalla de Nueva Compra (mismo criterio que el punto 1).
- [ ] Agregar hover al listado de Historial de Ventas.
- [ ] El select de proveedores de Historial de Compras crece indefinidamente según la cantidad de proveedores. Confirmar si hoy es un `<select>` nativo (de los ~11 que hay en el código) y, si es así, reemplazarlo por `SelectorBuscable.tsx` (ya tiene `ALTO_MAXIMO_LISTA = 220` resuelto) en vez de acotar el `<select>` nativo con CSS, que da resultados inconsistentes entre navegadores/SO.

## 4. Órdenes de servicio / Ficha cliente

- [ ] Modales para alta rápida de cliente y de vehículo nuevo desde `OrdenServicioScreen.tsx`.
- [ ] Corregir el placeholder tapado por el botón "x" en el campo de cantidad de ruedas (`OrdenServicioScreen.tsx`) — ajustar `padding-right` del input según el ancho real del botón, o acortar/eliminar el placeholder si no entra.
- [ ] Modal de alta y modal de edición de cliente en `ClienteScreen.tsx` (hoy inline).
- [ ] Limitar el alto del listado de clientes (hoy crece sin límite) con scroll propio, mismo criterio que se aplicó en otras listas largas.

## 5. General

- [ ] Mejorar la visibilidad del estado hover en las opciones de `SelectorBuscable.tsx` (**no es un `<select>` nativo** — corregido respecto al documento de planificación original, que mencionaba "options"; el componente real ya tiene un mecanismo de resaltado por mouse, `onMouseEnter` → `indiceActivo`, línea ~361, pero el contraste del color aplicado (`--color-bg` de fondo) es poco visible — ajustar el color, no la lógica, que ya funciona). No aplica a los `<select>` nativos restantes: el navegador no permite estilizar el menú desplegado de forma consistente entre sistemas operativos, así que no se incluye como tarea de este sprint.

## Fuera de este sprint

- Precio de venta a crédito distinto del precio de contado — pregunta para la próxima reunión con el dueño, no se implementa (arrastrado de `sprint-4-backlog.md`, sigue sin confirmar).
- Renombrar "precio base" a "precio venta" — pregunta para la próxima reunión con el dueño, no se implementa.
- Punto 11 (propuesta visual de paleta) — sigue bloqueado, sin cambios, ver nota de alcance arriba.

## Reparto entre los dos integrantes

*A definir por el equipo al planificar el sprint.* Como referencia:

- El punto 2 (eliminar proveedor) es el único con trabajo real de backend — no es un simple ajuste de CSS, conviene no subestimarlo, aunque el criterio de FK ya está resuelto (solo hay que replicar el patrón de categorías, no decidirlo de nuevo).
- El punto 1 (recorte del desplegable en modales) requiere entender el problema de `position: absolute` + contenedor con scroll antes de tocar nada — resolverlo mal (agrandando el modal) puede parecer que funciona y romperse de nuevo con una lista más larga.
- Los puntos 3, 4 y 5 son acotados y similares entre sí — buenos candidatos para repartir en paralelo.

## Definición de Hecho

Se aplica la misma definida en `plan-gestion-proyecto.md`, sección 5: criterios de aceptación cumplidos, revisión cruzada del otro integrante, sin romper funcionalidad previa, integrado a la rama de desarrollo.
