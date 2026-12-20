# Backlog — Sprint 06

*Basado en `docs/02-planificacion/planificacion-sprint06.md` y en la reunión
de cierre de Sprint 05 (`reunion-sprint05--2026-12-16.md`). Incluye el
dashboard de ventas por período y el admin por defecto
(`desiciones-alcance.md`, sección 11.3). Cada ítem fue verificado contra el
código antes de redactarse.*

Dividido en dos bloques: **A** (mayor riesgo — requieren diseño o decisión
previa, uno por persona) y **B** (acotados, para repartir en paralelo).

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

### A.3 Órdenes de servicio — nivel de acceso del Empleado sin decidir

*Ver auditoría: `resultado-punto2-plan-preparcion-sprint06.md`. El
Empleado sí puede interactuar con Historial de servicios — eso no es un
hueco, HU-36 no lo restringe. Lo que falta decidir es el alcance del
Empleado en el **registro** de una orden, con dos partes de la misma
pregunta.*

**Actualización 20/12/2026 — indicio fuerte, todavía NO confirmado
puntualmente con el dueño:** releyendo `reunion-sprint05--2026-12-16.md`
(y su traslado a `desiciones-alcance.md`, sección 11.1), el dueño vio el
sistema funcionando con el rol Empleado y confirmó sin objeciones, entre
otras cosas, que el Empleado "puede registrar una orden de servicio" y
"ver el historial de servicios". Esto apunta a **registro completo**
(no modo calculadora) para la primera parte de este ítem, y refuerza que
el historial de servicios no necesita restricción `soloAdmin`.

**Por qué esto no cierra el ítem todavía:**
- Esa confirmación fue general, al mostrarle la pantalla tal cual está hoy
  (sin distinción de rol en ningún campo) — no hubo una pregunta puntual
  del tipo "¿y si deja la orden a crédito?". El caso de crédito (HU-27:
  "Como Administrador, quiero registrar... a crédito") sigue sin
  confirmación explícita.
- Ya pasó antes en este proyecto que una confirmación de palabra en
  reunión no reflejaba lo que el dueño terminaba de querer al precisarlo
  después (ver HU-41: el equipo implementó un modelo de kilometraje a
  partir de una mención rápida y tuvo que rehacerlo cuando el dueño
  precisó la regla real — nota de cambio de alcance 26/11/2026). Por eso
  no se da este punto por cerrado solo con el acta: se trata como
  indicio a confirmar, no como decisión tomada.
- No tocar código de este punto hasta tener esa confirmación puntual
  (sigue aplicando la nota original de este ítem).

- [ ] **¿Qué tan completo es el registro para el Empleado?** HU-22 dice en
  general "Administrador y Empleado pueden registrar", pero no estaba
  definido si eso es registro completo (persiste, como el Administrador) o
  si, igual que en Nueva Venta (donde el Empleado solo usa la pantalla como
  calculadora, sin persistir — HU-36), Órdenes de Servicio debería
  limitarse del mismo modo. Hoy `OrdenServicioScreen.tsx` no distingue nada
  por rol en el registro general, y `crearOrden` lo permite a cualquier
  rol autenticado. **Indicio (sin confirmar puntualmente): registro
  completo**, según sección 11.1 de `desiciones-alcance.md` — pendiente
  confirmar con el dueño antes de dar por buena la implementación actual.
- [ ] **El caso de crédito depende de esta misma decisión, y sigue sin
  ningún indicio.** HU-27 dice "Como Administrador, quiero registrar... a
  crédito" — hoy cualquier Empleado puede hacerlo (`tipoPago: 'Crédito'`
  no valida rol ni en `crearOrden` ni en el frontend). Si se confirma
  "registro completo" para el Empleado en general, este caso puntual
  (solo crédito) probablemente necesite su propia validación de rol de
  todos modos, dado el texto de HU-27 — pero es una pregunta aparte que
  todavía no se le hizo al dueño y conviene llevarle junto con la
  anterior.

No tocar código de este punto hasta resolver la pregunta general.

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
- [ ] Emparejar esquema de autenticación — movido al Bloque A (A.3).

---

## Plan de acción

- Repartir el backlog. Sugerencia: A.1 y A.3 tocan piezas relacionadas
  (roles, auth) y conviene que los tome la misma persona; A.2 y B.4
  también están relacionados entre sí y conviene la otra persona. El resto
  de B es independiente y se reparte según vaya quedando tiempo.
- Daily scrum para verificar el estado del desarrollo.

## Definición de Hecho

La misma de `plan-gestion-proyecto.md`, sección 5.
