# Backlog — Sprint 06

*Basado en `docs/02-planificacion/planificacion-sprint06.md` y en la reunión
de cierre de Sprint 05 (`reunion-sprint05--2026-12-16.md`). Incluye el
dashboard de ventas por período y el admin por defecto
(`desiciones-alcance.md`, sección 11.3). Cada ítem fue verificado contra el
código antes de redactarse.*

Dividido en tres bloques: **A** (mayor riesgo — requieren diseño o
decisión previa, uno por persona), **B** (acotados, para repartir en
paralelo) y **C** (responsividad de la interfaz, sumado el 21/12/2026,
ver `plan-responsividad-pantallas.md`).

---

## Bloque A — Ítems de mayor riesgo

### A.1 Gestión de usuarios del sistema (nuevo)

No existe nada hoy: `seedUsuarios` crea dos usuarios fijos (admin y
rey/Empleado) y solo muestra las contraseñas por consola; `crear-admin.mjs`
es un script de recuperación manual por línea de comandos, no un flujo de
uso normal; no hay función en `services/auth.ts` para crear usuario o
cambiar contraseña; no hay router `/api/usuarios` ni pantalla.

- [x] Seed: crear solo el Admin por defecto (ya no el Empleado fijo "rey").
  **Hecho:** se descartó el seed con contraseña fija (ni la del Admin ni la
  del Empleado "rey"): en su lugar, si el sistema arranca sin usuarios
  muestra una pantalla de **setup inicial** (`SetupInicialScreen.tsx`) donde
  el dueño define su propio usuario y contraseña de Administrador. Ver
  decisión 2 de `plan-gestion-usuarios.md`.
- [x] Diálogo de primer arranque en la UI mostrando la contraseña
  autogenerada del Admin (hoy solo sale por consola). Definir cómo se
  entera el renderer de que acaba de pasar (flag en login, IPC al arrancar).
  **Hecho:** resuelto distinto a como estaba planteado el ítem — no hay
  contraseña autogenerada que mostrar, porque la decisión final fue que el
  propio dueño la define en el setup inicial (`GET /api/auth/estado` le dice
  al renderer si mostrar login o setup).
- [x] Backend: función para crear usuario y para cambiar contraseña
  (reusar `hashContrasena`), router `/api/usuarios` (listar, crear, cambiar
  contraseña), todo restringido a Administrador. **Hecho:**
  `services/auth.ts` (`crearUsuario`, `cambiarContrasena`, `editarUsuario`,
  `eliminarUsuario`, `contarUsuarios`, `contarAdministradores`) +
  `routes/usuarios.ts` (`GET/POST /`, `PUT /:id`, `PUT /:id/contrasena`,
  `DELETE /:id`), todo bajo `requireAuth` + `requireRole('Administrador')`.
- [x] Pantalla nueva de gestión de usuarios, solo-admin (agregar al
  Sidebar con `soloAdmin: true`, mismo patrón que Historial de ventas).
  **Hecho:** `UsuariosScreen.tsx` — alta de usuario, edición de
  nombre/usuario/rol, cambio de contraseña y baja, con navegación por Enter
  en los tres formularios (igual que el resto del sistema). El propio
  usuario logueado se muestra separado en un panel "Tu usuario" arriba
  (sin botón Eliminar) y el resto en una tabla "Otros usuarios" debajo;
  editar el propio nombre desde acá actualiza el Sidebar al toque
  (`AuthContext.actualizarUsuarioActual`).

Decidido entre los dos (ambas cosas ya implementadas y probadas):
- Qué pasa si se intenta borrar/degradar al único Administrador: se
  rechaza en el backend (`contarAdministradores` en `editarUsuario` y
  `eliminarUsuario`), sin importar quién lo pida.
- El login de usuario (nombre de usuario y nombre completo) sí es editable
  después de creado, vía `PUT /api/usuarios/:id`.
- Decisión adicional que surgió al probar el punto anterior (no estaba
  prevista en la planificación original): un Administrador tampoco puede
  bajarse su propio rol a Empleado, aunque haya otros Administradores —
  evita quedar con una sesión de Administrador a medias (Sidebar y datos
  de un rol que ya no tiene). Rechazado en `PUT /api/usuarios/:id` cuando
  `id === req.usuario.id` y se pide rol `'Empleado'`, y el selector de rol
  se deshabilita en el frontend al editar el propio usuario.

### A.2 Seguimiento/trazabilidad de un producto (nuevo)

Sin diseño todavía — es tarea de diseño + implementación. Pedido: ver para
un producto puntual cuándo se compró, cuándo se vendió y cuánto queda en
stock. Hoy no hay cruce entre Historial de ventas, Historial de compras y
Control de stock; el único filtro de texto de Historial de ventas busca
solo por cliente.

A definir entre los dos antes de implementar:
1. ¿Pantalla nueva ("ficha de producto") o extender el filtro de
   Historial de ventas/compras para aceptar también texto de producto?
2. Si es ficha de producto, ¿desde dónde se entra? (ej. link desde Control
   de stock)
3. Alcance de datos: todo el histórico o paginado por rango reciente.
4. Relación con B.4 (buscar por producto en Historial de ventas) — evaluar
   junto, no por separado, para no tocar `listarVentas` dos veces.

### A.3 Órdenes de servicio — nivel de acceso del Empleado (CONFIRMADO 20/12/2026)

**Decisión del dueño, puntual y confirmada (no es indicio):** en Órdenes de
servicio el Empleado tiene el mismo nivel de acceso que el Administrador.
Puede registrar una orden completa (contado o crédito) y dar de alta
cliente y vehículo nuevos desde ese flujo. **No** puede cobrar pagos ni
editar/deshabilitar clientes — eso sigue siendo solo Administrador (HU-36
sigue vigente para esas dos acciones puntuales).

**Estado (verificado contra el código el 21/12/2026): implementación,
tests y documentación completos.**

- [x] **Registro de orden, contado o crédito.** Ya funciona así:
  `crearOrden` nunca restringió `tipoPago` por rol. Cubierto con test de
  integración en `app/src/main/api/routes/permisosA3.test.ts` (Empleado → 201
  en Contado y Crédito).
- [x] **Alta de cliente desde Órdenes de servicio.** **Hecho y verificado
  (21/12/2026):** `POST /api/clientes` ya no tiene `requireRole`
  (ver comentario de "Reapertura parcial" al inicio de `routes/clientes.ts`);
  `PUT /:id` y `PATCH /:id/estado` siguen con `requireRole('Administrador')`
  sin cambios. `OrdenServicioScreen.tsx` muestra "+ Cliente nuevo" sin
  condicionar por rol (línea ~538, con comentario explícito citando esta
  decisión). Cubierto en `permisosA3.test.ts` (`POST` → 201, `PUT` y
  `PATCH .../estado` → 403).
- [x] **Alta de vehículo desde Órdenes de servicio.** **Verificado:** `POST
  /api/vehiculos` sigue sin restricción de rol (solo `requireAuth`), ya
  coincide con lo pedido. Cubierto en `permisosA3.test.ts` (`POST` → 201).
- [x] **Verificar que `CobroCredito.tsx` siga con `esAdmin`.** **Verificado
  (21/12/2026):** el componente sigue condicionando el cobro a `esAdmin`
  (líneas 114/176/225) y las rutas `POST /api/pagos/venta/:ventaId` y
  `/orden/:ordenServicioId` siguen con `requireRole('Administrador')`.
  Cubierto en `permisosA3.test.ts` (Empleado → 403 en ambas rutas de pagos,
  Administrador → 201 en pago de orden).
- [x] Actualizar `desiciones-alcance.md` con esta decisión. **Hecho:** ya
  existía la sección 12 (con el detalle de la decisión) y las secciones 1 y
  9.6 actualizadas; se corrigió el párrafo final de la sección 12, que
  todavía decía "Pendiente de implementación" pese a estar implementado —
  ahora refleja que solo falta el ítem de tests de abajo.

---

## Bloque B — Ítems acotados

### B.1 Control de stock — Renombrar "precio base" a "precio venta" (solo visual)

Confirmado con el equipo: no se toca la columna de la base de datos ni la
propiedad `precioBase` en el código — solo el texto que ve el usuario.

- [x] Unificar la etiqueta a "Precio de venta" en los lugares donde ya es
  inconsistente: `FormularioProductoNuevo.tsx` ("Precio base (venta)"),
  `FormularioEdicionProducto.tsx` ("Precio base") y `StockScreen.tsx`
  (encabezado "Precio base"). Revisar también `FormularioItemEdicion.tsx`,
  `BuscadorProductos.tsx`, `FooterVenta.tsx`, `VentaScreen.tsx`,
  `OrdenServicioScreen.tsx` y `HistorialServiciosScreen.tsx` por si alguno
  muestra el texto al usuario (no solo el nombre interno del campo).
  **Hecho:** actualizados 7 textos en `FormularioProductoNuevo.tsx`,
  `FormularioEdicionProducto.tsx`, `StockScreen.tsx`, `BuscadorProductos.tsx`
  (ajustado después a "Precio Venta" por ancho de columna) y `VentaScreen.tsx`.
  `OrdenServicioScreen.tsx`/`HistorialServiciosScreen.tsx` quedan sin tocar:
  su "precio base" es el de un tipo de servicio, otro concepto.

### B.2 Nueva compra — Más productos en el listado de "Producto existente"

*Corregido: la pantalla es `CompraScreen.tsx` ("Nueva compra"), no
`HistorialComprasScreen.tsx` como decía el documento de planificación.*

- [x] `useProductos({ ..., porPagina: 8 })` trae un tamaño fijo de 8.
  Aumentarlo (o agregar "cargar más") para ver más productos sin acotar
  la búsqueda. **Hecho:** `porPagina` como estado (arranca en 10, se
  reinicia al cambiar la búsqueda), con botón "Cargar más" (+10) visible
  solo si `total > items.length`, reusando `.tarjeta-clickeable` para el
  hover. De paso: botón "×" + Escape para limpiar el buscador, input a
  400px, y ajustes de tipografía/alineación en la lista de resultados.

### B.3 Nueva venta

- [x] Mejorar el mensaje de stock bajo tras una venta: hoy es un párrafo
  con todos los productos unidos por comas — pasar a lista, un ítem por
  línea. **Hecho:** `<ul>`/`<li>` en `VentaScreen.tsx`, un producto por
  línea con formato "nombre (stock: X - min: Y)"; se agregó `stockMinimo`
  al estado `productosStockBajo` (antes solo guardaba `nombre`/`stock`).
- [x] El modal de nuevo cliente no cierra con Esc porque no usa el
  componente compartido `Modal.tsx` (es un overlay armado a mano, sin el
  manejo de Esc que sí tiene `Modal.tsx`). Migrar a `Modal.tsx`. **Hecho:**
  migrado en `PanelClienteCondicion.tsx` (overlay, título y botón "×" ahora
  los pone `Modal.tsx`); el `<form>` y `guardarNuevoCliente` no se tocaron.

### B.4 Historial de ventas

- [ ] Agregar búsqueda por producto: hoy el filtro de texto solo busca por
  cliente (`listarVentas` solo consulta la tabla `clientes`). Revisar
  junto con A.2 antes de implementar.
- [ ] Agregar modal con dashboard de ventas por período (semana, mes,
  semestre, año — ver pedido en `reunion-sprint05--2026-12-16.md`). No
  existe nada hoy. Definir si se extiende `listarVentas` o se hace un
  endpoint de agregación nuevo, y qué librería de gráficos usar.

### B.5 Ficha de cliente

- [ ] Agregar hover a la tabla de "Créditos vencidos" en `ClienteScreen.tsx`
  (hoy tiene `onClick` y cursor pointer pero no la clase `.fila-clickeable`
  que ya usan el resto de las tablas de la app).

### B.6 Sistema

- [x] Cambiar la paleta al tema azul elegido por el dueño. **Hecho:** el
  dueño confirmó que aprobó el prototipo completo (no solo el tono de
  acento), así que se adoptó la base de `[data-tema="claro"]` +
  overrides de `[data-tema="azul"]` de `propuesta_visual_neucar.html`.
  `tokens.css` suma `--color-on-accent`, `--color-sidebar-bg`,
  `--color-sidebar-text`, `--color-control-border` y `--color-focus`
  (antes no existían, confirmado que no había equivalente ni usos
  previos de `--color-focus`, salvo el `outline` puntual de edición en
  `TablaDetalleVenta.tsx`, que se dejó aparte a propósito). `--color-info`
  y `--color-ok` (y sus `-bg`) son valores nuevos propuestos para no
  chocar con el acento azul, no definidos en el prototipo — quedan
  sujetos a ajuste si no convencen visualmente. Se agregó
  `:focus-visible` global con `--color-focus` (pendiente del backlog, se
  resolvió de paso). Se encontraron y corrigieron ~19 colores
  hardcodeados en 16 archivos que no usaban variables (badges de
  info/ok, texto blanco sobre botones) y se sacó un badge de rol
  redundante en `VentaScreen.tsx` (el rol ya se muestra en el Sidebar).
  Ajustes adicionales de pulido pedidos después de ver el resultado:
  recuadro por ítem del Sidebar (antes solo fondo sin borde, se
  parecía poco al prototipo), ítem activo con fondo azul sólido en vez
  de gris oscuro (mejor contraste de texto), hover agregado al botón
  "Cerrar sesión" (no tenía), menos separación entre el título del
  Sidebar y la lista de opciones, y el anillo de `:focus-visible` pegado
  al borde del campo (`outline-offset` de 2px a 0). El color naranja de
  `--color-focus` se mantuvo a propósito pese a no ser azul: es el valor
  que ya definía el prototipo para el tema azul, y un foco de alto
  contraste contra el acento es práctica común de accesibilidad (ej.
  GOV.UK), no un resto de la paleta vieja. Verificado manualmente en
  Control de stock, Proveedores y Nueva venta; falta recorrer el resto
  de las pantallas listadas en el plan de QA.
- [x] Resolver errores de lint (51, bajó de 52) y type (0). **Hecho:**
  `npm run lint` y `npm run typecheck` dan 0 errores y 0 warnings.
  `eslint --fix` resolvió ~1548 warnings de formato (prettier) que no
  estaban contadas en la cifra original del ítem. De las 3 warnings reales
  de `react-hooks/exhaustive-deps` que quedaron: se eliminó
  `AppDataContext.tsx` (código muerto de un prototipo inicial, sin
  consumidores reales — confirmado que ya no se usa), se agregó `token` a
  las dependencias del `useEffect` de `FormularioItemEdicion.tsx`, y se
  copió `idPila.current` a una variable local en `Modal.tsx` para el
  cleanup. Verificado manualmente: los lotes se siguen cargando en
  `FormularioItemEdicion` y los modales apilados siguen cerrando con Esc.
- [x] Emparejar esquema de autenticación — movido al Bloque A (A.3). **Hecho
  (21/12/2026):** la parte de Órdenes de servicio quedó cerrada en A.3, y se
  agregó `router.use(requireAuth)` a `routes/productos.ts` (el único router
  que conservaba endpoints sin sesión: `/`, `/stock-bajo` y `/listado-pdf`),
  actualizando el frontend (`productosApi`, `hooks.ts`, `BuscadorProductos.tsx`,
  `StockAlertContext.tsx`, `CompraScreen.tsx` y `StockScreen.tsx`) para
  enviar `token` en todas las llamadas. Cubierto en `permisosA3.test.ts`.

---

## Bloque C — Responsividad de la interfaz (nuevo, 21/12/2026)

Surgió al revisar capturas de la app en resoluciones menores a la de
desarrollo (1024x576, 960x720): el sistema no tiene ningún diseño
responsivo (cero `@media` en todo el proyecto, sidebar y varios
contenedores de ancho fijo, factor de zoom fijo 1.15x, y la ventana no
respetaba su propio mínimo declarado). Plan completo, con diagnóstico
archivo por archivo y decisiones ya tomadas con el equipo, en
`plan-responsividad-pantallas.md`. Rama: `feature/responsividad`.

- [x] Resolución mínima soportada fijada en 800x600 (antes decía 1000x600
  sin cumplirlo) y corregido el bug por el que `setBounds()` no respetaba
  ese mínimo contra pantallas reales más chicas. **Hecho:** `main/index.ts`.
- [x] Zoom (antes constante fija `ESCALA = 1.15` en `App.tsx`) configurable
  por el usuario, guardado localmente en el equipo (no por cuenta de
  usuario, sin migración de base de datos). **Hecho:** nuevo
  `data/EscalaContext.tsx` (Context + localStorage, 3 valores: Pequeña/
  Normal/Grande); control como ícono ⚙ junto al título "Neucar" en
  `Sidebar.tsx`, abre el `Modal` genérico ya existente. Ver Paso 3 del plan.
- [x] Sidebar angostado proporcionalmente con `clamp()` en vez de ancho
  fijo (220px). **Hecho:** `tokens.css`, `--sidebar-width`.
- [x] Revisado los anchos fijos de contenedores/tarjetas con riesgo de
  desbordar aplicando el patrón `min(Npx, 90vw)` ya usado en
  `VentaScreen.tsx:476`. **Hecho** (22/12/2026): `LoginScreen.tsx`,
  `SetupInicialScreen.tsx`, `CompraScreen.tsx` (2 casos),
  `VentaScreen.tsx`. De paso, unificado `width` + `maxWidth: '90%'`
  redundante en los paneles de ítem de Compra/Venta a un solo
  `width: min(440px, 90vw)`.
- [x] Agregado `flexWrap: 'wrap'` a las filas de filtros/formularios que
  no lo tenían. **Hecho** (22/12/2026), solo 3 archivos lo necesitaban
  (`CategoriaScreen.tsx`, `ProveedorScreen.tsx`, `MarcaScreen.tsx`): al
  revisar, los otros 6 de la lista original del plan ya lo tenían. Ver
  nota en el plan — el listado del Paso 5 quedó desactualizado.
- [x] Casos puntuales (`StockScreen.tsx`, `SelectorBuscable.tsx`):
  revisados, sin cambios de código. Ver nota en el plan.
- [x] Verificación manual en 800x600, 960x720, 1024x576 y 1280x720 (Paso 6
  del plan). **Hecho** (22/12/2026). Se ve bien en general. Un glitch de
  repintado del sidebar observado en un equipo del desarrollo resultó ser
  un problema de driver de GPU de esa máquina (ver nota en el plan), no
  del código. Queda un hallazgo nuevo pendiente de decidir en equipo:
  `HistorialComprasScreen.tsx` se ve amontonado en 800x600 (8 columnas de
  tabla sin ancho mínimo) — no es parte del alcance ya cerrado de este
  plan, ver "Hallazgo pendiente de decisión" en
  `plan-responsividad-pantallas.md`.

---

## Plan de acción

- Repartir el backlog. Sugerencia: A.1 y A.3 tocan piezas relacionadas
  (roles, auth) y conviene que los tome la misma persona; A.2 y B.4
  también están relacionados entre sí y conviene la otra persona. El resto
  de B es independiente y se reparte según vaya quedando tiempo.
- Daily scrum para verificar el estado del desarrollo.

## Definición de Hecho

La misma de `plan-gestion-proyecto.md`, sección 5.
