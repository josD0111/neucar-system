# Backlog — Sprint 05.2 (ampliación)

*Basado en `docs/02-planificacion/planificacion-sprint05.2.md`: revisión del
equipo, sin el dueño, sobre qué pulir mientras se espera la reunión para
cerrar el sprint 05. Mismo criterio que `sprint-5-backlog.md`: ajustes de
interacción sobre pantallas ya cerradas, no cambios de modelo de datos ni de
paleta de colores (`design/tokens.css` no se toca).*

*Cada punto fue verificado contra el código actual antes de redactarse acá
(no solo contra el documento de planificación), para no repetir imprecisiones
ya detectadas en el backlog del sprint 05 (ver notas de verificación en cada
ítem).*

## 1. Control de stock

- [x] **Vista de Empleado: ocultar columnas y botones de Compras, no mostrar guion.**
  Verificado en `StockScreen.tsx`: hoy `esAdmin` ya controla qué ve el
  Empleado, pero en varios lugares se renderiza la celda igual con `'—'`
  (línea ~124, precio de compra) en vez de no renderizar la columna. Hay que
  revisar encabezado + celdas de esas columnas (precio de compra, costo de
  lote, botones Editar/Eliminar de lote) y quitarlas del todo para Empleado,
  ajustando el `colSpan`/grid donde corresponda — no alcanza con cambiar el
  contenido de la celda por un guion.
  - Resuelto en las dos tablas de `StockScreen.tsx`: en `DetalleLotes`
    (lotes de un producto), el `<th>` de "Precio compra" y el `<th>` vacío
    de acciones (Editar/Eliminar lote) quedaron envueltos en
    `{esAdmin && (...)}`, igual que ya estaban sus celdas; en el listado
    principal de productos, el `<th>`/`<td>` de acciones (botón "Editar"
    producto) se condicionó igual, y el `colSpan` de la fila de detalle
    expandida pasó a `esAdmin ? 6 : 5` para no dejar una columna de más
    (antes fijo en 6, asumiendo siempre la columna de Administrador).

## 2. Nueva compra

- [x] **El listado de productos no se actualiza tras registrar una compra del mismo producto.**
  Confirmado: `CompraScreen.tsx` usa `useProductos(...)` (hook con caché por
  dependencias — `api/hooks.ts`), que solo vuelve a pedir datos si cambian
  `categoriaId`, `marcaId`, `q`, etc. Registrar una compra no modifica
  ninguna de esas dependencias, así que el resultado quedaba desactualizado
  hasta salir y volver a entrar.
  - **No hizo falta decidir entre las dos opciones que dejaba abiertas este
    ítem.** Al revisar `api/hooks.ts` se confirmó que `useRecursoAsync` (la
    base de `useProductos`) **ya expone `refrescar()`** (incrementa un
    `tick` interno que está en las deps del efecto) — el mismo mecanismo que
    ya usan `categorias.refrescar`, `marcas.refrescar` y
    `proveedores.refrescar` en esta misma pantalla. No era necesario tocar
    el hook genérico ni forzar un refetch con un contador propio: solo
    faltaba invocar el `refrescar()` que ya existía.
  - Cambio único, en `CompraScreen.tsx`: se agregó `resultados.refrescar()`
    al `onGuardado` de `FormularioCompra`, junto al `setAviso(...)` que ya
    estaba.
  - **`elegido` (duda abierta en la redacción original):** se confirmó que
    `elegido` solo se usa para `productoId={elegido.id}` y para mostrar su
    nombre (título del panel y mensaje de aviso) — ni `CompraScreen.tsx` ni
    `FormularioCompra.tsx` muestran el stock del producto elegido en
    ningún lado. Por lo tanto el stock desactualizado que pudiera quedar en
    `elegido` no llega a mostrarse al usuario en esta pantalla: no hizo
    falta actualizarlo, alcanza con refrescar el listado (`resultados`).

## 3. Orden de servicio

- [x] **Mensajes sobre el botón "Registrar orden de servicio" indicando qué falta.**
  Verificado en `OrdenServicioScreen.tsx`: `puedeRegistrar` (línea ~289)
  agrupa varias condiciones (vehículo elegido, precio válido en cada línea,
  cliente obligatorio si es a crédito, etc.), pero de todas esas, **solo
  una** tiene mensaje visible: `faltaClienteCredito` (línea ~871, "Sin
  cliente = cliente casual..."). El resto deja el botón deshabilitado sin
  explicación. Armar una lista de condiciones con su mensaje (similar al
  patrón ya usado para `faltaClienteCredito`) y mostrar las que falten,
  arriba o al lado del botón — no hace falta un tooltip, puede ser el mismo
  tipo de aviso en texto que ya existe para el caso de crédito.
  - Resuelto: `faltaClienteCredito` dejó de ser la única condición con
    mensaje propio. Ahora hay un array `faltantes: string[]` que acumula un
    mensaje por cada condición que falte (vehículo, al menos una tarea,
    tipo de servicio y precio válido por cada tarea —recorriendo `lineas`
    una por una para poder decir cuál está incompleta—, cliente si es a
    crédito, kilometraje válido y, si aplica, intervalo de próximo
    mantenimiento). `puedeRegistrar` pasó a ser simplemente
    `faltantes.length === 0 && !guardando`. Debajo del botón, si
    `faltantes.length > 0`, se lista cada mensaje en un `<div>` por línea
    (mismo estilo de texto en `--color-alert` que ya existía para el aviso
    de crédito), sin agregar tooltip.

## 4. Historial de servicios

- [x] **Hover en el listado de días y de órdenes.**
  Confirmado en `HistorialServiciosScreen.tsx`: las filas ya tienen
  `cursor: 'pointer'` pero ninguna clase de hover — falta aplicar el mismo
  patrón ya resuelto en Sprint 5 (`.fila-clickeable`, `.tarjeta-clickeable` o
  `.contorno-resaltable` de `main.css`, según si el elemento es `<tr>`,
  `<button>` con estilos inline propios, o un contenedor con borde separado
  del clickeable — ver los comentarios de cada clase en `main.css` para
  elegir la correcta). Mismo criterio en dos niveles, como se hizo en
  Historial de Ventas (Sprint 5, punto 3): día y orden dentro de un día
  expandido.
  - Resuelto en `HistorialServiciosScreen.tsx` con el mismo par de clases
    que en Historial de Ventas: `contorno-resaltable` en el contenedor con
    borde y `tarjeta-clickeable` en el botón, aplicado una vez para la fila
    de cada día y otra vez para cada orden dentro de un día expandido.

## 5. Tipo de servicio

- [x] **Renombrar el checkbox "Es un servicio de mantenimiento" → "Requiere kilometraje".**
  Cambio de texto únicamente (dos lugares en `TiposServicioScreen.tsx`: el
  formulario de alta, línea ~186, y la fila en edición, línea ~300, que dice
  solo "Mantenimiento" — unificar criterio de texto entre alta y edición de
  paso). No afecta el campo `esMantenimiento` del modelo ni el backend.
  - Resuelto: el checkbox dice "Requiere kilometraje" tanto en el
    formulario de alta como en el de edición. El campo `esMantenimiento` y
    el nombre de su variable de estado no se tocaron, solo el texto
    visible; la columna de la tabla (que ya decía "Requiere kilometraje" en
    el encabezado) sigue mostrando "Sí"/"—" según el valor, sin cambios.
- [x] **El botón "Editar" debe abrir un modal, no editar inline.**
  Confirmado: `FilaTipo` en `TiposServicioScreen.tsx` hoy reemplaza la fila
  completa por sus inputs (`editando` → la misma `<tr>` muestra el
  formulario). Convertir a modal reutilizando `Modal.tsx`, mismo patrón que
  Categorías/Marcas/Proveedores (Sprint 5, punto 2).
  - Resuelto: `editando` ahora controla un `<Modal titulo={...} ancho={460}
    onCerrar={...}>` (mismo componente que Categorías/Marcas/Proveedores)
    en vez de reemplazar la fila; la fila original queda intacta debajo y
    solo se le baja la opacidad mientras el tipo está inactivo (criterio ya
    existente, no relacionado a este punto).

## 6. Clientes

*Varios puntos de esta sección se tocan entre sí (el modal de ficha incluye
o da acceso a los otros) — conviene que los tome una sola persona, o
coordinar bien el orden si se reparte.*

- [x] **Altura máxima con scroll en el listado de créditos vencidos.**
  Resuelto en `ClienteScreen.tsx`: la tabla de "Créditos vencidos" (`Panel`,
  línea ~232) replica el mismo patrón que ya tenía el listado general de
  clientes — `maxHeight: 360, overflowY: 'auto'` con encabezado `sticky`.
  Sin sorpresas respecto a lo planificado.
- [x] **Hover en el listado de clientes.**
  Resuelto: se aplicó `.fila-clickeable` (`main.css`) a la fila de cada
  cliente, pero **solo cuando no está seleccionada**
  (`seleccionado?.id === c.id ? 'fila-seleccionada' : 'fila-clickeable'`) —
  la fila ya seleccionada se distingue con su propio fondo fijo y no
  necesita además un hover, que le pisaría esa distinción. De las dos
  alternativas que dejaba abiertas el plan, se probó primero la más simple
  (esta) y alcanzó, sin necesitar la otra (una clase propia con los dos
  estados, reposo y hover).
- [x] **Ficha, historial y saldo pendiente del cliente en un modal, no inline.**
  Resuelto: los tres `Panel` (Datos del cliente, Historial de servicios,
  Saldo pendiente) se movieron a un único `Modal` en `ClienteScreen.tsx`,
  que se abre con el mismo `onClick` que ya hacía `setSeleccionado(c)` en la
  fila de la tabla — sin estado nuevo, alcanza con `seleccionado !== null`.
  - **Ancho** (pregunta abierta en el plan): se definió en 820px (default de
    `Modal.tsx` es 640) — la tabla de Saldo pendiente tiene 5 columnas y se
    veía apretada al ancho default.
  - **Ajuste de fondo encontrado al implementar, no previsto en la redacción
    original:** `Modal.tsx` posicionaba su overlay con `100vw`/`100vh`, que
    siempre miden la ventana real, sin importar el `transform: scale()` de
    `<EscalaApp>` (zoom de la app) — un ancestro con `transform` crea un
    nuevo *containing block* para los `position: fixed` descendientes, así
    que el overlay quedaba calculado contra la ventana real en vez de
    contra la caja (más chica) de `<EscalaApp>`, y terminaba desbordándola.
    Se corrigió a `%` (mide contra su propio *containing block*), igual
    criterio que ya seguía el resto de la app.
  - Un solo scroll para todo el contenido del modal (`Modal.tsx`), no uno
    por cada `Panel` — dos scrollbars distintas se veían confusas.
- [x] **Botón "ver historial del cliente" dentro del modal de ficha, para que el historial no ocupe espacio sin límite.**
  Resuelto, con un cambio real de alcance respecto al plan (ver abajo).
  Dentro del modal de ficha, el bloque "Historial de servicios" quedó con
  un solo botón, "Ver historial del cliente" — sin resumen ni conteo
  (decisión tomada al implementar: no hay forma barata de traer un conteo
  sin pedir el listado completo, y pedirlo solo para contar costaría lo
  mismo que mostrarlo directamente). El botón abre un segundo `Modal`
  (componente nuevo, `ModalHistorialCliente.tsx`), apilado sobre el de
  ficha, con `HistorialOrdenes` (`clienteId`) + dos `<input type="date">`
  (Desde/Hasta) + "Limpiar filtros".
  - **Cambio sobre lo planificado:** el plan asumía que había que agregar
    filtros de fecha desde cero. Al revisar el backend se encontró que ya
    existía un endpoint más completo (`GET /api/ordenes-servicio/historial`,
    servicio `historialOrdenes`) con la lógica de fecha local ya resuelta,
    pero paginado por días calendario completos — pensado para el historial
    general de todo el taller, no para un solo cliente. Se decidió, en
    cambio, extender el endpoint simple que ya usaba `HistorialOrdenes`
    (`GET /api/ordenes-servicio`, servicio `listarOrdenes`, sin paginar,
    tope 100) con `fechaDesde`/`fechaHasta`, reutilizando la validación y el
    cálculo de fecha local de `historialOrdenes` en vez de copiarlo: se
    extrajo a una función compartida, `condicionesFecha`
    (`main/services/ordenesServicio.ts`), para no tener dos copias de esa
    cuenta (límite exclusivo + fecha local, no UTC) que pudieran
    desincronizarse.
    `listarOrdenes` pasó de devolver el array directo a devolver un
    `Resultado<...>` (como ya hacía `historialOrdenes`), porque ahora puede
    fallar la validación de fecha — se actualizó la ruta
    `GET /api/ordenes-servicio` (`main/api/routes/ordenesServicio.ts`) para
    usar `responder()` en vez de `sendOk()` directo.
  - Primer caso real en la app de dos `Modal` apilados a la vez: se
    generalizó el cierre con Esc en `Modal.tsx` (una pila de modales en
    memoria) para que Esc cierre solo el de más arriba — antes no hacía
    falta porque no existía ningún caso con dos instancias montadas al
    mismo tiempo.
- [x] **Botón "ver pagos registrados" en vez de mostrarlos inline, al lado de "Cobrar".**
  Resuelto en `CobroCredito.tsx` (único archivo que hubo que tocar: es el
  punto de entrada compartido por `ClienteScreen.tsx`, `VentasScreen.tsx` e
  `HistorialServiciosScreen.tsx`, así que ninguno de los otros dos necesitó
  cambios). El listado de pagos, que se mostraba siempre inline cuando
  `pagos.length > 0`, se movió a un `Modal` propio (`ancho={420}`, igual que
  el de "Registrar cobro"), con un botón al lado de "Cobrar".
  - El `useEffect` que pide los pagos **no se movió**, tal como anticipaba
    el plan: `montoSugerido` depende de `pagos` y tiene que estar listo
    antes de abrir "Cobrar", no recién cuando se abre el historial de pagos.
  - **Decisión tomada al implementar, no estaba en el plan:** los dos
    modales ("Ver pagos" y "Registrar cobro") se hicieron mutuamente
    excluyentes — abrir uno cierra el otro si estuviera abierto. Son dos
    `useState` independientes; sin esto, nada impedía tenerlos montados los
    dos a la vez (el stacking genérico de `Modal.tsx`, recién generalizado
    en el punto anterior, lo soporta sin romperse, pero se veían mal
    superpuestos).
  - **Texto del botón, dos ajustes tras probarlo:** primero se agregó el
    conteo de pagos ("Ver pagos registrados (N)"), pero ese texto resultaba
    más ancho que la columna "Cobro" de la tabla de Saldo pendiente
    (`tableLayout: 'fixed'`, 28% de ancho) y, al no haber nada que lo
    recortara, el botón desbordaba la celda — se veía esa fila más ancha
    que las demás (no más alta: que una fila con 2 botones sea más alta que
    una con 1 solo es esperado, y ya pasa en otras tablas de la app; el
    problema real era el ancho). Se probó acortar a "Ver pagos (N)" y
    finalmente se sacó el conteo del todo, quedando solo "Ver pagos" — con
    eso alcanzó, sin necesidad de forzar el ancho de los botones por CSS
    (alternativa evaluada como repuesto si no alcanzaba: `flexDirection:
    column` + `width: 100%` en cada botón).

## 7. Login

- [x] **Enter en "Usuario" avanza a "Contraseña"; Enter en "Contraseña" envía el formulario.**
  Alcance confirmado por el equipo (no es una duda para el dueño): hoy
  `LoginScreen.tsx` ya envía el formulario con Enter en cualquiera de los
  dos campos (es un `<form onSubmit={manejarEnvio}>` con
  `<button type="submit">`), pero no hay navegación entre campos — Enter en
  "Usuario" intenta enviar directamente, y como el botón está deshabilitado
  mientras falte la contraseña (`!contrasena`), ese Enter no hace nada
  visible. Lo que falta es justamente el paso intermedio: Enter en
  "Usuario" → foco a "Contraseña"; Enter en "Contraseña" (último campo) →
  recién ahí se envía.
  El proyecto ya tiene un hook para esto, `useNavegacionConEnter`
  (`screens/useNavegacionConEnter.ts`), usado en otras pantallas con
  formularios (ej. `OrdenServicioScreen.tsx`) para navegar campos con Enter
  y ejecutar una acción en el último. Es reutilizable tal cual acá sin
  adaptarlo: la lógica que excluye selectores con lista desplegable
  (`SelectorBuscable`, que consume el Enter para elegir una opción de su
  propia lista) no aplica a este formulario, porque Login solo tiene dos
  `<input>` de texto simples — no hay ningún campo con comportamiento
  propio de Enter que el hook deba respetar.
  Implementación: envolver los dos campos con el `ref`/`onKeyDown` que
  devuelve el hook (mismo patrón `const nav = useNavegacionConEnter(...)` →
  `<div {...nav}>` ya usado en otros formularios), pasando como `alUltimo`
  una función que dispare el envío (el hook espera `() => void`, no
  `(e: FormEvent) => Promise<void>` como es hoy `manejarEnvio` — puede
  resolverse con un wrapper que llame a `manejarEnvio` con un evento
  sintético, o separando la lógica de envío de `manejarEnvio` en una
  función sin argumentos que ambos casos —submit del form y Enter del
  hook— puedan llamar).
  Un detalle a revisar al implementar: el hook ya enfoca el primer campo al
  montarse (su propio `useEffect`), lo mismo que hace hoy el atributo
  `autoFocus` del input "Usuario" — quedan dos mecanismos haciendo lo mismo;
  lo prolijo es sacar el `autoFocus` manual y dejar que lo maneje el hook,
  igual que en los demás formularios del proyecto que ya lo usan.
  - Resuelto siguiendo la segunda alternativa: se extrajo `enviar()` (una
    función `async () => void`, sin evento) de `manejarEnvio`, que ahora
    solo hace `preventDefault` y llama a `enviar()`. `useNavegacionConEnter`
    se usa igual que en otros formularios (`const nav =
    useNavegacionConEnter(() => void enviar())`, `<div {...nav}>`
    envolviendo los dos campos). El `autoFocus` manual del input "Usuario"
    se sacó, tal como anticipaba el ítem: el foco inicial queda a cargo
    del propio hook.

## 8. Sistema

- [x] **Hover de las opciones del sidebar: más oscuro y notorio.**
  Confirmado en `Sidebar.tsx`: los botones del menú no tienen ninguna clase
  ni estilo de hover propio — lo que se ve al pasar el mouse hoy es el
  resaltado por defecto del navegador/Chromium sobre un `<button>`, muy
  tenue. Agregar un hover propio (mismo criterio de reutilizar un token ya
  existente, ej. `--color-border` o `--color-bg`, sin tocar `tokens.css`),
  cuidando que no choque visualmente con el estado "activo" que ya usa
  `--color-bg` como fondo (mismo problema que se resolvió en Sprint 5, punto
  1, para `StockScreen.tsx` — no usar el mismo color para "hover" y para
  "ya seleccionado/activo").
  - **Base:** el botón fija su fondo inline en reposo (igual problema que
    `.tarjeta-clickeable` — un inline le gana a cualquier `:hover` de CSS),
    así que se agregó una clase nueva, `.item-sidebar` (`main.css`), con el
    fondo de reposo y el hover; se aplica solo al ítem que no está activo
    (mismo criterio que `fila-clickeable`/`fila-seleccionada` en
    `ClienteScreen.tsx`: el activo no recibe además un hover). Transición
    idéntica a `.tarjeta-clickeable` (`background 0.1s ease-out`).
  - **Ajuste de color, en tres pasadas, probadas en la app real:**
    1. Primera versión: activo en `--color-bg`, hover en `--color-border`.
       Funcionalmente correcta (son dos colores distintos), pero el hover
       terminó viéndose más oscuro/destacado que el ítem realmente activo
       — un efecto raro, por tener la jerarquía de intensidad invertida
       respecto a como ya lo resuelve `ClienteScreen.tsx` (ahí lo
       seleccionado es siempre más oscuro que el hover).
    2. Segunda versión: se intercambiaron los dos tokens (activo a
       `--color-border`, hover a `--color-bg`). Con esto el hover quedó
       demasiado tenue —`--color-bg` es un cambio casi imperceptible contra
       el fondo blanco del sidebar— y, además, activo y hover seguían
       viéndose parecidos entre sí: `--color-bg` (`#f4f3f0`) y
       `--color-border` (`#dedad2`) están demasiado cerca en luminosidad
       como para que alcance usar uno para cada estado sin más.
    3. **Versión final:** el hover vuelve a `--color-border` (el que ya
       funcionaba bien desde la primera versión, sin tocarlo) y el activo
       se resuelve oscureciendo ese mismo token con `color-mix()` —mismo
       mecanismo que ya usa `.fila-seleccionada` en `ClienteScreen.tsx` para
       el mismo problema (hover y seleccionado compitiendo por el mismo
       token base)—, pero al **24%** en vez del 12% de `fila-seleccionada`:
       ahí el hover de partida es un token más claro, así que con 12% ya se
       notaba la diferencia; acá el hover de partida es el mismo
       `--color-border` que se oscurece, así que hizo falta un porcentaje
       mayor para que la diferencia se note. No se agregó ningún color
       nuevo a `tokens.css` en ningún momento del ajuste.

## Fuera de este sprint

Arrastrado de `sprint-5-backlog.md` — estado actualizado tras la reunión de
cierre de Sprint 5 (16/12/2026, ver sección "Cierre de Sprint 05" abajo):

- ~~Precio de venta a crédito distinto del precio de contado.~~ Resuelta: no
  requiere desarrollo (ver `desiciones-alcance.md`, sección 7.6/11.1).
- Renombrar "precio base" a "precio venta" — confirmado con el dueño, pasa a
  `sprint-6-backlog.md`.
- ~~Punto 11 (propuesta visual de paleta) — sigue bloqueado.~~ Desbloqueado:
  el dueño eligió la paleta azulada; implementación pasa a
  `sprint-6-backlog.md`.
- Deuda técnica de lint (52 errores, ver `sprint-5-backlog.md`) — sigue
  pendiente de re-auditar antes de planificar Sprint 6.

## Cierre de Sprint 05 (16/12/2026)

Reunión de cierre registrada en
`docs/01-analisis/reuniones/reunion-sprint05--2026-12-16.md` (resumen
completo en `desiciones-alcance.md`, sección 11). Sin objeciones del dueño
sobre lo construido en este sprint; confirmó paleta azulada y el nivel de
acceso del rol Empleado, y resolvió la pregunta abierta de precio de venta
a crédito (ver arriba). Surgieron dos pedidos nuevos, fuera del alcance
construido hasta ahora, que pasan a `sprint-6-backlog.md`:

- Seguimiento/trazabilidad de un producto (compra → venta → stock actual) —
  ver `desiciones-alcance.md`, sección 11.2. Sin diseño de pantalla/flujo
  todavía, a definir entre los dos integrantes antes de implementar.
- Gestión de usuarios del sistema (alta, cambio de contraseña, rol admin),
  incluyendo generación de un usuario Administrador por defecto con
  contraseña autogenerada mostrada en un diálogo al primer arranque — ver
  `desiciones-alcance.md`, sección 11.3.

Sprint 05 (incluyendo esta ampliación 05.2) queda cerrado con este
documento y `sprint-5-backlog.md`. Continúa en `sprint-6-backlog.md`.

## Reparto entre los dos integrantes

*A definir por el equipo al planificar esta ampliación.* Como referencia:

- El punto 6 (Clientes) es el más grande y con más decisiones de diseño
  propias (cómo se dividen los modales de ficha/historial/pagos) — conviene
  que lo tome una sola persona para no duplicar trabajo o terminar con dos
  modales que se pisan.
- El punto 7 (Login) ya quedó resuelto e implementado (ver sección 7) —
  no requiere reparto. *(Corregido 16/12/2026: esta nota decía que no era
  una tarea todavía y que faltaba resolver una duda con el dueño, lo cual
  había quedado desactualizado.)*
- Los puntos 1, 3, 4, 5 y 8 son acotados e independientes entre sí — buenos
  candidatos para repartir en paralelo.

## Definición de Hecho

Se aplica la misma definida en `plan-gestion-proyecto.md`, sección 5:
criterios de aceptación cumplidos, revisión cruzada del otro integrante, sin
romper funcionalidad previa, integrado a la rama de desarrollo.
