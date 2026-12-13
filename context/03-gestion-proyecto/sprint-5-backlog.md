# Backlog — Sprint 5

*Basado en la reunión del equipo registrada en `docs/02-planificacion/planificacion-sprint05.md`. Foco: mejoras de experiencia de interacción (UX) sobre pantallas ya cerradas en sprints anteriores, no cambios de modelo de datos. No incluye los dos puntos de esa reunión marcados "A confirmar" — son preguntas para el dueño, no tareas (ver sección "Fuera de este sprint").*

## Nota de alcance: esto NO es el punto 11 (Sprint 3/4)

El punto 11 de Sprint 4 (bloqueado) es específicamente sobre una **paleta de colores nueva** (`prototipos/propuesta_visual_neucar.html`) a validar con el dueño antes de tocar `design/tokens.css`. Los puntos de este backlog son ajustes puntuales de **interacción** (área de click, hover, altura de modal, confirmación de borrado) sobre la paleta ya vigente, decididos por el equipo a partir de dificultades de uso que observó el dueño con la interfaz actual — no un rediseño visual. Para no repetir la ambigüedad:

- Ningún ítem de este backlog debe tocar `design/tokens.css` ni agregar colores nuevos. Donde se necesite más contraste (ver punto 1), se reutiliza un token ya existente y ya usado en el resto de la app (`--color-text`), no se define uno nuevo.
- La descripción del punto 11 en `sprint-4-backlog.md` se actualiza (ver abajo) para dejar esta distinción explícita y que no se preste a confusión en sprints futuros.

## 1. Control de Stock

- [x] Ampliar el área de click para desplegar el detalle de un producto (hoy solo responde el ícono de flecha, en `StockScreen.tsx`) — que toda la fila sea clickeable, o al menos nombre + flecha.
  - Resuelto: el `onClick` se movió al `<tr>` completo (clase `fila-clickeable`, línea ~550), no solo al botón de la flecha. El botón de la flecha sigue ahí mismo pero ya no es el único punto de click; el botón "Editar" de la última columna corta la propagación (`e.stopPropagation()`) para no abrir/cerrar el detalle al editar.
- [x] Corregir que el desplegable de marca/categoría (modal de editar producto) y el de proveedor (modal de editar lote) no se vean recortados. **Causa real, no es solo "el modal es bajo":** `Modal.tsx` tiene `overflowY: auto` en su contenedor, y `SelectorBuscable.tsx` dibuja su lista con `position: absolute` dentro de ese contenedor — el scroll del modal recorta la lista en vez de dejarla flotar por encima. Evaluar `position: fixed` con cálculo de posición, o renderizar la lista en un portal fuera del contenedor con scroll, en vez de simplemente agrandar el modal (agrandarlo no arregla el recorte, solo lo hace menos frecuente).
  - El recorte en sí (`position: fixed` + portal a `document.body`) ya estaba resuelto en el código al retomar este punto (de la sesión anterior). Al probarlo a fondo en el modal de editar lote aparecieron tres bugs reales, no descriptos en este ítem tal cual estaba redactado, todos en `SelectorBuscable.tsx` y ya corregidos:
    1. La lista de Proveedor se abría sola al montarse el modal (tapaba Garantía y Factura) porque el foco automático del primer campo (`useNavegacionConEnter`) disparaba el `onFocus` del selector. Fix general (no específico de este formulario): `omitirAperturaAlEnfocar` arranca en `true` y un `useEffect` de montaje lo vuelve a `false` después de un `setTimeout(0)`.
    2. Al corregir lo anterior, quedó expuesto que tipear directo (sin click previo) no mostraba la lista: `manejarCambioTexto` no recalculaba `posicionLista` (solo lo hacía `abrir()`). Se agregó ese cálculo también ahí.
    3. Al navegar con Enter entre campos, el Enter que debía avanzar de campo terminaba seleccionando la primera opción del selector al que se acababa de llegar (o, si ya tenía un valor cargado, lo pisaba sin que el usuario lo pidiera). Fix: si el campo está vacío no se resalta ninguna opción al abrir (Enter sin tocar nada avanza directo); si ya tiene un valor, se resalta esa misma opción (Enter sin cambios también avanza directo); solo se "gasta" un Enter en seleccionar cuando el usuario efectivamente cambió el resaltado (flechas o tipeando).
- [x] Oscurecer el color de las etiquetas de campo (hoy `--color-text-muted`, gris claro) para mejor legibilidad. Cambiar `Campo` en `formularioBase.tsx` (línea ~41) a `--color-text` (token ya existente, no uno nuevo) — no tocar `tokens.css`.
- [x] Agregar hover al listado de productos de `StockScreen.tsx` (no lo tiene hoy).
  - Resuelto junto con el punto anterior (misma clase `fila-clickeable`, ya que ahora toda la fila responde al click): se agregó `.fila-clickeable:hover` en `main.css`, reutilizando `--color-border` (no un color nuevo) para que se distinga del fondo de la fila ya expandida (que usa `--color-bg`).
- [x] Reemplazar la confirmación inline del botón "Eliminar" (lote y/o producto, a confirmar alcance exacto con el compañero) por un modal de confirmación, reutilizando `Modal.tsx`.
  - Alcance confirmado por el código: no hay (ni hubo nunca) un `DELETE` para productos en `routes/productos.ts`, ni ningún botón de eliminar producto en el front. El alcance real era únicamente el borrado de **lote** (`comprasApi.eliminar`), en `DetalleLotes` dentro de `StockScreen.tsx`.
  - Se resolvió **inline en `StockScreen.tsx`**, sin crear un componente nuevo (decisión del equipo, no técnica): el compañero está trabajando el punto 2 de este backlog y probablemente va a necesitar un componente de modal de confirmación reutilizable para Categorías/Marcas/Proveedores; para no duplicar ese componente antes de ver su versión, se usó `Modal.tsx` directamente en este archivo. Cuando el compañero suba su cambio, actualizar este punto para usar su componente en vez del bloque inline.
- [x] Reemplazar el `<a href={urlPdfListadoStock(...)}>` de "Imprimir listado" (`StockScreen.tsx`, línea ~405) por el mismo mecanismo ya usado para el comprobante de cliente (`abrirPdfAutenticado` + IPC `pdf:abrir` + `shell.openPath`, ver `api/client.ts` y `main/index.ts`) para que no abra el navegador del sistema. Como este PDF no exige sesión, se puede simplificar esa función o crear una variante sin `Authorization`, en vez de duplicar el mecanismo.
  - **No se implementó como estaba redactado.** Antes de tocar código se evaluó si reutilizar `abrirPdfAutenticado` + `pdf:abrir` era la mejor opción, y se identificaron dos problemas en ese mecanismo que no son específicos de este ítem: (1) depende de que el sistema operativo tenga un lector de PDF externo asociado; (2) cada uso deja un archivo en `app.getPath('temp')` que nunca se borra — en Windows (donde corre en producción, a diferencia de las máquinas de desarrollo) `%TEMP%` no se limpia solo como sí ocurre en Linux, así que esos archivos se acumulan indefinidamente.
  - **Enfoque adoptado en su lugar:** visualizar el PDF con el visor de PDF integrado de Chromium (que trae el propio Electron), en vez de delegar a un lector externo. Se implementa con una `BrowserWindow` nueva con `webPreferences: { plugins: true }`, cargando el PDF directo como `data:` URL — sin escribir ningún archivo temporal. Nuevo IPC `pdf:visualizar` (`main/index.ts`), expuesto como `window.api.visualizarPdf` (`preload/index.ts`) y usado desde `visualizarPdf()` en `api/client.ts`. El mecanismo viejo (`pdf:abrir` + `abrirPdfAutenticado`) no se tocó ni se borró en esta implementación.
  - **Reuso de ventana:** se guarda una referencia a la última ventana de PDF abierta (`ventanaPdfActual` en `main/index.ts`) y, si ya hay una viva al pedir un PDF nuevo, se cierra antes de abrir la siguiente — para que no se acumulen ventanas (cada una es un proceso renderer de Chromium aparte) si el usuario pide varios PDFs sin cerrar el anterior.
  - **Alcance ampliado más allá de lo redactado en este ítem:** se probó primero solo en el listado de stock (sin sesión) y, una vez validado en ejecución real (incluyendo impresión y guardado desde el visor), se migraron también los otros dos PDFs del sistema, que sí exigen sesión — para eso se le agregó a `visualizarPdf()` un parámetro `token` opcional:
    - Comprobante de venta (`ventasApi.abrirComprobante`, HU-21) — migrado primero, por ser de menor riesgo (no se firma en papel).
    - Comprobante de saldo de cliente (`creditosApi.abrirComprobanteSaldo`, HU-12) — migrado último y validado con especial cuidado (impresión real, no solo visualización en pantalla), por ser un comprobante que el cliente firma físicamente como constancia de deuda.
  - Con esto, ningún PDF del sistema pasa ya por el lector externo del sistema operativo ni por un archivo temporal; los tres usan el visor integrado de Electron.

## 2. Categorías, marcas, proveedores

- [x] Agregar modal de edición y modal de confirmación de borrado en Categorías, Marcas y Proveedores (mismo patrón que Productos, Sprint 4 punto 2).
  - Resuelto en `CategoriaScreen.tsx`, `MarcaScreen.tsx` y `ProveedorScreen.tsx`: cada fila tiene botones "Editar" y "Eliminar"; "Editar" abre un modal propio por pantalla (`ModalEditarCategoria`, `ModalEditarMarca`, `FormularioEdicionProveedor` — este último ya existía como componente separado, se reutilizó).
  - La confirmación de borrado se extrajo a un componente nuevo y compartido, `components/ModalConfirmarBaja.tsx` (no estaba previsto como componente nuevo en la redacción original de este ítem, surgió al evitar duplicar el bloque inline que se había usado en Stock, punto 1 de este mismo backlog). Las tres pantallas lo usan igual: reciben `titulo`, `pregunta` y un `onConfirmar` que devuelve el mensaje de error del servidor (o `null` si salió bien); si falla, el modal queda abierto mostrando el motivo (por ejemplo, violación de FK) en vez de cerrarse sin feedback.
  - **Seguimiento resuelto:** `StockScreen.tsx` (borrado de lote, que en el punto 1 de este backlog había quedado con un modal propio en vez de usar este componente compartido, por no bloquear este punto mientras estaba en curso) se migró a `ModalConfirmarBaja.tsx`. Se eliminaron los estados `eliminando`/`errorAccion` de `DetalleLotes` (ahora los maneja el componente) y la función `eliminarLote` quedó inline en el `onConfirmar`. De paso se agregó una identificación del lote en el título del modal — no estaba pedido en la redacción original de ningún punto del sprint, pero con varios lotes del mismo producto "Eliminar lote" a secas no alcanzaba para confirmar con seguridad cuál se estaba borrando: el título pasó a `Eliminar lote: {proveedor} — {fecha}` (por ejemplo, "Eliminar lote: Distribuidora Acumsa — 2026-12-10"), usando el helper `nombreProveedor` que ya existía en el componente. Para esto el estado que guardaba el id del lote a confirmar pasó a guardar el lote completo (`confirmandoBaja: LoteDeProducto | null`).
- [x] **Agregar la opción de eliminar proveedor.** Implementado replicando el patrón ya resuelto en categorías, como se había identificado:
  - `routes/proveedores.ts`: se agregó `router.delete('/:id', requireRole('Administrador'), ...)`, con el mismo `esViolacionFk` que categorías (mensaje: "No se puede eliminar: hay compras que usan este proveedor.").
  - `api/proveedores.ts`: se agregó el método `eliminar(id, token)`.
  - `ProveedorScreen.tsx`: se agregó el botón "Eliminar" en `FilaProveedor`, con `ModalConfirmarBaja` (ver ítem anterior).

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
- **Deuda técnica: tipar retornos de funciones (`@typescript-eslint/explicit-function-return-type`).** Detectado al correr `npm run lint` durante el punto 1 de este sprint: la regla falla en 33 lugares de 9 archivos (`ClienteScreen.tsx`, `ProveedorScreen.tsx`, `CategoriaScreen.tsx`, `SelectorBuscable.tsx`, `AppDataContext.tsx`, `StockScreen.tsx`, scripts de seed), preexistente a este sprint, no introducido por ningún punto de este backlog. No es un bug funcional (el código corre bien), es solo que faltan anotaciones de tipo de retorno. Queda **opcional para este sprint si sobra tiempo**, o si no, para el próximo backlog — no bloquea nada de lo planificado acá.
  - Además, al corregir el punto 2 de "Control de Stock" (hoy) se corrigió de paso un bug real (no solo de lint) en `hooks.ts`: `useCategorias`/`useProveedores` devolvían `[]` en vez de `Promise.resolve([])` cuando no hay token, lo que rompería en runtime (`TypeError: ... .then is not a function`) si esas funciones se llegaran a invocar sin sesión. Ya corregido, mencionado acá solo para que quede registrado el porqué del cambio en `hooks.ts` si alguien lo ve en el diff y no participó de la conversación.
  - Corrección a esta misma nota: al correr `npm run lint` completo durante los puntos 2 y 3 de "Control de Stock" (hoy) se confirma que la regla `explicit-function-return-type` suma 33 errores como ya estaba registrado, pero el total real de `npm run lint` es **52 errores**, no 33 — hay 19 adicionales de otras reglas (`@typescript-eslint/no-unused-vars`, `react-hooks/refs`, una advertencia de `setState` dentro de un efecto, `react-refresh/only-export-components`), también preexistentes y no introducidos por ningún punto de este backlog. No se tocaron porque no corresponden a estos puntos puntuales; quedan para registrar aparte si se decide abordar la deuda técnica como tarea propia.

## Reparto entre los dos integrantes

*A definir por el equipo al planificar el sprint.* Como referencia:

- El punto 2 (eliminar proveedor) es el único con trabajo real de backend — no es un simple ajuste de CSS, conviene no subestimarlo, aunque el criterio de FK ya está resuelto (solo hay que replicar el patrón de categorías, no decidirlo de nuevo).
- El punto 1 (recorte del desplegable en modales) requiere entender el problema de `position: absolute` + contenedor con scroll antes de tocar nada — resolverlo mal (agrandando el modal) puede parecer que funciona y romperse de nuevo con una lista más larga.
- Los puntos 3, 4 y 5 son acotados y similares entre sí — buenos candidatos para repartir en paralelo.

## Definición de Hecho

Se aplica la misma definida en `plan-gestion-proyecto.md`, sección 5: criterios de aceptación cumplidos, revisión cruzada del otro integrante, sin romper funcionalidad previa, integrado a la rama de desarrollo.
