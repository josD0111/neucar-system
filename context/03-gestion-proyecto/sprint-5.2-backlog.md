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

- [ ] **Vista de Empleado: ocultar columnas y botones de Compras, no mostrar guion.**
  Verificado en `StockScreen.tsx`: hoy `esAdmin` ya controla qué ve el
  Empleado, pero en varios lugares se renderiza la celda igual con `'—'`
  (línea ~124, precio de compra) en vez de no renderizar la columna. Hay que
  revisar encabezado + celdas de esas columnas (precio de compra, costo de
  lote, botones Editar/Eliminar de lote) y quitarlas del todo para Empleado,
  ajustando el `colSpan`/grid donde corresponda — no alcanza con cambiar el
  contenido de la celda por un guion.

## 2. Nueva compra

- [ ] **El listado de productos no se actualiza tras registrar una compra del mismo producto.**
  Confirmado: `CompraScreen.tsx` usa `useProductos(...)` (hook con caché por
  dependencias — `api/hooks.ts`), que solo vuelve a pedir datos si cambian
  `categoriaId`, `marcaId`, `q`, etc. Registrar una compra no modifica
  ninguna de esas dependencias, así que el resultado queda desactualizado
  hasta salir y volver a entrar. Dos formas de resolverlo, a decidir por
  quien lo tome:
  - Exponer un `refrescar()` en `useProductos` (como ya tienen `useCategorias`/`useMarcas`/`useProveedores`) y llamarlo al terminar de registrar la compra.
  - O, más simple si no se quiere tocar el hook genérico: forzar un refetch cambiando alguna dependencia (ej. un contador interno) tras registrar.
  Cuidado: `elegido` (el producto seleccionado) también queda con el stock
  viejo en memoria si se vuelve a mostrar su ficha sin recargar — confirmar
  si hace falta actualizarlo también o si alcanza con el listado.

## 3. Orden de servicio

- [ ] **Mensajes sobre el botón "Registrar orden de servicio" indicando qué falta.**
  Verificado en `OrdenServicioScreen.tsx`: `puedeRegistrar` (línea ~289)
  agrupa varias condiciones (vehículo elegido, precio válido en cada línea,
  cliente obligatorio si es a crédito, etc.), pero de todas esas, **solo
  una** tiene mensaje visible: `faltaClienteCredito` (línea ~871, "Sin
  cliente = cliente casual..."). El resto deja el botón deshabilitado sin
  explicación. Armar una lista de condiciones con su mensaje (similar al
  patrón ya usado para `faltaClienteCredito`) y mostrar las que falten,
  arriba o al lado del botón — no hace falta un tooltip, puede ser el mismo
  tipo de aviso en texto que ya existe para el caso de crédito.

## 4. Historial de servicios

- [ ] **Hover en el listado de días y de órdenes.**
  Confirmado en `HistorialServiciosScreen.tsx`: las filas ya tienen
  `cursor: 'pointer'` pero ninguna clase de hover — falta aplicar el mismo
  patrón ya resuelto en Sprint 5 (`.fila-clickeable`, `.tarjeta-clickeable` o
  `.contorno-resaltable` de `main.css`, según si el elemento es `<tr>`,
  `<button>` con estilos inline propios, o un contenedor con borde separado
  del clickeable — ver los comentarios de cada clase en `main.css` para
  elegir la correcta). Mismo criterio en dos niveles, como se hizo en
  Historial de Ventas (Sprint 5, punto 3): día y orden dentro de un día
  expandido.

## 5. Tipo de servicio

- [ ] **Renombrar el checkbox "Es un servicio de mantenimiento" → "Requiere kilometraje".**
  Cambio de texto únicamente (dos lugares en `TiposServicioScreen.tsx`: el
  formulario de alta, línea ~186, y la fila en edición, línea ~300, que dice
  solo "Mantenimiento" — unificar criterio de texto entre alta y edición de
  paso). No afecta el campo `esMantenimiento` del modelo ni el backend.
- [ ] **El botón "Editar" debe abrir un modal, no editar inline.**
  Confirmado: `FilaTipo` en `TiposServicioScreen.tsx` hoy reemplaza la fila
  completa por sus inputs (`editando` → la misma `<tr>` muestra el
  formulario). Convertir a modal reutilizando `Modal.tsx`, mismo patrón que
  Categorías/Marcas/Proveedores (Sprint 5, punto 2).

## 6. Clientes

*Varios puntos de esta sección se tocan entre sí (el modal de ficha incluye
o da acceso a los otros) — conviene que los tome una sola persona, o
coordinar bien el orden si se reparte.*

- [ ] **Altura máxima con scroll en el listado de créditos vencidos.**
  Confirmado en `ClienteScreen.tsx`: la tabla de "Créditos vencidos" (Panel,
  línea ~228) no tiene límite de alto. El listado general de clientes
  (línea ~313, más abajo en el mismo archivo) **ya tiene** este patrón
  resuelto (`maxHeight: 360, overflowY: 'auto'`, encabezado `sticky`) —
  replicar el mismo criterio acá, no inventar uno nuevo.
- [ ] **Hover en el listado de clientes.**
  Confirmado: la fila de cada cliente (línea ~323) no tiene clase de hover,
  solo un fondo fijo cuando está seleccionada. Aplicar el mismo criterio de
  hover ya usado en otras listas (ver punto 4).
- [ ] **Ficha, historial y saldo pendiente del cliente en un modal, no inline.**
  Confirmado: hoy, al seleccionar un cliente (`setSeleccionado`), se
  despliegan tres `Panel` seguidos debajo del listado — Ficha, Historial de
  servicios (`HistorialOrdenes`) y Saldo pendiente — todo inline en la misma
  pantalla. Pasarlo a un modal (reutilizando `Modal.tsx`) que se abre al
  clickear la fila, con esos mismos tres bloques adentro. Confirmar con el
  equipo si el modal necesita un ancho mayor al estándar (`Modal.tsx` admite
  `ancho`, ya usado en otras pantallas) dado que junta ficha + saldo + una
  tabla de deudas.
- [ ] **Botón "ver pagos registrados" en vez de mostrarlos inline, al lado de "Cobrar".**
  Confirmado en `CobroCredito.tsx`: el listado de pagos ya registrados se
  arma con `useState<Pago[] | null>` y se muestra siempre que `pagos.length
  > 0`, en el mismo bloque donde está el formulario de cobro (lo cual ya
  hoy ocupa espacio incluso antes de que el usuario pida verlos). Extraer
  ese listado a un modal aparte, con un botón "Ver pagos registrados" al
  lado del botón que abre el cobro — el fetch de pagos (`pagosApi.listarPorVenta`/`listarPorOrden`) puede quedar donde está o moverse al nuevo modal, a
  decidir según si todavía hace falta ese dato para sugerir el monto de la
  próxima cuota (comentario en el archivo, línea ~109, lo menciona).
- [ ] **Botón "ver historial del cliente" dentro del modal de ficha, para que el historial no ocupe espacio sin límite.**
  Aclaración de alcance (no es un modal independiente ni una funcionalidad
  aparte del punto anterior): el modal de ficha del punto anterior incluye
  el historial de servicios, pero hoy (`HistorialOrdenes` dentro de
  `ClienteScreen.tsx`) se muestra siempre expandido — eso es justamente el
  problema a resolver, porque un cliente con muchas órdenes de servicio
  haría crecer el modal de ficha sin límite. La solución es: dentro del
  modal de ficha, el historial se colapsa (un resumen corto, o directamente
  no se muestra el listado) y se agrega un botón "Ver historial del
  cliente" que abre un **segundo modal, superpuesto al de ficha**, con el
  listado completo de órdenes de servicio y los filtros de fecha pedidos.
  Este segundo modal reutiliza la lógica que ya tiene `HistorialOrdenes`
  (filtrado por `clienteId`), solo que ahora en un modal propio en vez de
  inline, y con el agregado de los filtros de fecha.

## 7. Login

- [ ] **Enter en "Usuario" avanza a "Contraseña"; Enter en "Contraseña" envía el formulario.**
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

## 8. Sistema

- [ ] **Hover de las opciones del sidebar: más oscuro y notorio.**
  Confirmado en `Sidebar.tsx`: los botones del menú no tienen ninguna clase
  ni estilo de hover propio — lo que se ve al pasar el mouse hoy es el
  resaltado por defecto del navegador/Chromium sobre un `<button>`, muy
  tenue. Agregar un hover propio (mismo criterio de reutilizar un token ya
  existente, ej. `--color-border` o `--color-bg`, sin tocar `tokens.css`),
  cuidando que no choque visualmente con el estado "activo" que ya usa
  `--color-bg` como fondo (mismo problema que se resolvió en Sprint 5, punto
  1, para `StockScreen.tsx` — no usar el mismo color para "hover" y para
  "ya seleccionado/activo").

## Fuera de este sprint

Arrastrado de `sprint-5-backlog.md`, sigue sin confirmar con el dueño:

- Precio de venta a crédito distinto del precio de contado.
- Renombrar "precio base" a "precio venta".
- Punto 11 (propuesta visual de paleta) — sigue bloqueado.
- Deuda técnica de lint (52 errores, ver `sprint-5-backlog.md`) — sigue
  opcional, no se volvió a revisar para esta ampliación.

## Reparto entre los dos integrantes

*A definir por el equipo al planificar esta ampliación.* Como referencia:

- El punto 6 (Clientes) es el más grande y con más decisiones de diseño
  propias (cómo se dividen los modales de ficha/historial/pagos) — conviene
  que lo tome una sola persona para no duplicar trabajo o terminar con dos
  modales que se pisan.
- El punto 7 (Login) no es una tarea todavía — resolver la duda con el
  dueño antes de asignarlo.
- Los puntos 1, 3, 4, 5 y 8 son acotados e independientes entre sí — buenos
  candidatos para repartir en paralelo.

## Definición de Hecho

Se aplica la misma definida en `plan-gestion-proyecto.md`, sección 5:
criterios de aceptación cumplidos, revisión cruzada del otro integrante, sin
romper funcionalidad previa, integrado a la rama de desarrollo.
