# Backlog — Sprint 4

*Basado en `docs/02-planificacion/planificacion-sprint04.md` (puntos armados en conjunto con el dueño del taller), en los puntos de `sprint-3-backlog.md` que quedaron sin cerrar al final del Sprint 3 (restricciones de lectura del rol Empleado, separación completa de Compras/Control de Stock, propuesta visual bloqueada), y en las decisiones nuevas del feedback de cierre del Sprint 3 (`docs/01-analisis/reuniones/reunion-sprint03--2026-11-26.md`), trasladadas a `desiciones-alcance.md` sección 10 (y secciones 7.6/7.9 que esta actualiza) y a `entidades-dominio.md` secciones 10 y 14.*

## Objetivo del sprint

Cerrar los puntos del Sprint 3 que quedaron abiertos (restricciones de lectura del Empleado, separación definitiva de Compras y Control de Stock, propuesta visual), implementar el reparto automático editable entre lotes que el dueño aprobó para Ventas, rehacer desde cero el modelo de kilometraje/próximo mantenimiento siguiendo la regla real que el dueño precisó (reemplazando el modelo del Sprint 3, que se implementó sin confirmar con él), y entregar las mejoras puntuales pedidas en la reunión de cierre (modales en Productos/Compras/Pagos, ajustes de listado e inputs).

## Punto de partida

- El modelo de kilometraje implementado en el Sprint 3 (`tiposServicio.intervaloKm`, cálculo automático de `proximoMantenimientoKm`) **se descarta por completo**: el dueño precisó una regla distinta (intervalo por vehículo, no por tipo de servicio; carga manual, no cálculo automático). Este punto implica una migración que revierte lo hecho, no una extensión — ver `entidades-dominio.md`, sección 10.
- El reparto automático editable entre lotes ya tiene un prototipo validado por el dueño (`prototipos/prototipo_venta_reparto_automatico_editable.html`) y una decisión de modelo registrada en `entidades-dominio.md`, sección 14 — falta el diseño técnico detallado y la implementación.
- La separación de Compras/Stock (Sprint 3, punto 2) quedó a medio camino: las pantallas nuevas (`CompraScreen.tsx`, `HistorialComprasScreen.tsx`) ya existen, pero `StockScreen.tsx` todavía conserva el formulario de compra duplicado (`FormularioCompra` inline vía "+ Registrar compra"). Este sprint no vuelve a diseñar nada, solo termina de sacar ese botón/formulario de `StockScreen.tsx`.
- Las restricciones de lectura del Empleado (Sprint 3, punto 4) no llegaron a implementarse: siguen siendo válidas todas las tareas de `sprint-3-backlog.md`, punto 4, y se retoman tal cual en este backlog.
- La propuesta visual (Sprint 3, punto 5) sigue bloqueada: antes de tocar cualquier token de diseño hay que mostrarle al dueño una propuesta concreta y conseguir su aprobación explícita — no se avanza en base a criterio propio del equipo.
- Queda pendiente confirmar con el dueño si corresponde un precio de venta a crédito distinto del precio de contado (mencionado el 26/11/2026, sin pedido formal — ver `desiciones-alcance.md`, sección 7.6); no se implementa nada sobre esto en este sprint, solo se deja planteado como pregunta a llevar a la próxima reunión.

## 1. Ventas — reparto automático editable entre lotes (HU-40, actualizada)

*Reemplaza la selección manual de lote vigente desde el Sprint 2/3 — ver `desiciones-alcance.md`, sección 7.9, y `entidades-dominio.md`, sección 14 (actualización 26/11/2026). El dueño ya vio y aprobó el prototipo (`prototipos/prototipo_venta_reparto_automatico_editable.html`); este punto es la implementación real sobre `VentaScreen.tsx`/`FormularioItemEdicion.tsx`.*

- [x] Definir junto al dueño (o, si no hay reunión antes de empezar este punto, dejarlo documentado como pregunta a confirmar en la próxima) **cómo se resuelve la garantía ofrecida al cliente** cuando el reparto automático toca lotes con distinta `garantía_proveedor` en un mismo ítem — pregunta abierta en `desiciones-alcance.md`, sección 7.6. No conviene empezar la implementación del reparto sin esta definición, para no repetir el patrón de decisiones "sobre la marcha" que motivó la alerta del punto 6 del Sprint 3. *(Resuelta por el equipo, sin necesidad de confirmación del dueño porque no cambia nada visible para él: una sola garantía por línea — ver `desiciones-alcance.md`, sección 7.10.)*
- [x] Diseñar el algoritmo de reparto: dado un Producto y una cantidad solicitada, repartir automáticamente entre los lotes (`Compra.cantidad_disponible`) disponibles del producto, más antiguos primero (mismo criterio FIFO ya usado como sugerencia en el Sprint 3), generando internamente un Ítem de Venta por lote afectado. *(Implementado en `src/renderer/src/lib/repartoLotes.ts` — `calcularAsignacionFIFO`, `reasignarLoteEnFila`, `aplicarCambioDeLote` —, con 16 tests en `repartoLotes.test.ts`. Diseño técnico completo en `plan-tecnico-reparto-lotes.md`.)*
- [x] Actualizar `services/ventas.ts` para aceptar, al registrar un Ítem de Venta, una cantidad que puede exceder un único lote, y persistir el reparto resultante como múltiples Ítems de Venta (cada uno con su propio `compra_id` y porción de `cantidad`), descontando `cantidad_disponible` de cada lote afectado. *(El servicio ya validaba/persistía un array de ítems, cada uno con su propio `compraId`, incluyendo el control de sobreventa del mismo lote entre dos ítems de la misma venta — `consumidoPorCompra`. El cliente arma ese array a partir del reparto, ver siguiente ítem.)*
- [x] Rediseñar `FormularioItemEdicion.tsx` (Franja B de `VentaScreen.tsx`) para mostrar el reparto propuesto por lote (cantidad y garantía por cada lote afectado) antes de confirmar el ítem, permitiendo al Administrador editarlo (cambiar de qué lote sale cada porción, dentro de lo disponible) — igual que el prototipo aprobado. *(Implementado: tabla "Lotes para cubrir el pedido" con `<select>` editable por fila, usando `calcularAsignacionFIFO`/`aplicarCambioDeLote` de `repartoLotes.ts`.)*
- [x] Actualizar la Franja C (tabla de detalle de la venta) para mostrar, cuando un mismo producto quedó repartido entre varios lotes, una fila por lote (ya es el comportamiento actual con Ítems de Venta separados, verificar que siga siendo legible con el reparto automático). *(Implementado en `VentaScreen.tsx`, `handleConfirmarItem`: una línea con N asignaciones de lote se traduce en N filas con el mismo `idLinea`.)*
- [x] Revisar el bloqueo por stock insuficiente (HU-20, sección 7.3 de `desiciones-alcance.md`) para que siga aplicando sobre la suma de `cantidad_disponible` de todos los lotes del producto, no sobre un único lote. *(`calcularAsignacionFIFO` devuelve `faltante` sobre la suma de todos los lotes; `FormularioItemEdicion.tsx` bloquea `puedeConfirmar` mientras `faltante > 0`.)*
- [x] Actualizar `entidades-dominio.md`, sección 14, dejando registrado el algoritmo de reparto implementado (no solo la decisión de alto nivel ya documentada) y la resolución tomada sobre la garantía mixta. *(Entrada "Resuelto por el equipo (02/12/2026) — algoritmo de reparto y garantía mixta entre lotes".)*
- [x] Actualizar `historias-usuario.md`, HU-40, con los criterios de aceptación del reparto automático editable (hoy describen la selección manual con sugerencia FIFO del Sprint 3). *(Criterio de lote de HU-40 reemplazado 02/12/2026 con el detalle completo del algoritmo FIFO editable.)*

**Defectos detectados y corregidos al cerrar este punto (03/12/2026):**

- [x] **Garantía comparada contra el valor crudo del proveedor, no contra la restante (defecto pre-existente, HU-06).** Al combinar en una misma línea lotes de fechas de compra muy distintas, el reparto automático hizo mucho más visible que tanto la validación del servidor (`services/ventas.ts`) como la agregada en el cliente durante este mismo punto comparaban la garantía ofrecida contra `compra.garantiaProveedor` crudo, sin descontar el tiempo transcurrido desde `compra.fecha` — ver `handoff-garantia-restante.md` para el detalle completo. Corregido:
  - [x] Función pura `mesesRestantesGarantia`/`restanteParaLote` en `src/shared/garantia.ts` (primer uso del patrón de carpeta compartida cliente/servidor), con tests en `src/shared/garantia.test.ts`.
  - [x] `tsconfig.web.json`/`tsconfig.node.json`: sumado `src/shared/**/*` al `include`.
  - [x] `services/ventas.ts`: la validación de garantía ahora compara contra la restante, no la cruda; mensaje de error actualizado.
  - [x] `FormularioItemEdicion.tsx`: `loteMasDebilAsignado` ahora calcula sobre la restante; placeholder dinámico `"máx: X meses"` agregado al input de Garantía.
  - [x] Grep de otros usos de `garantiaProveedor` (historial de Compras, gestión de stock de lotes, comprobante de venta): se confirmó que ninguno corresponde tocar, porque muestran el valor pactado originalmente o la garantía ya ofrecida, no una comparación que deba actualizarse con el tiempo.
  - [x] Prueba manual (script `scripts/prueba-manual-garantia.ts`): caso real de la captura (lote 23/04/2026, 25 m → restante 18 m a la fecha de hoy) y caso de garantía ya vencida (restante = 0, clamp correcto).
  - [x] Documentación actualizada: `historias-usuario.md` (nota de corrección en HU-06), `entidades-dominio.md` (sección 14, fórmula documentada como parte del modelo), `desiciones-alcance.md` (sección 7.11, registrado como defecto pre-existente). **`plan-tecnico-reparto-lotes.md` no se tocó a propósito**, por no ser parte del reparto automático en sí.
- [x] **Garantía ofrecida negativa se podía agregar al detalle de la venta sin aviso.** El input de Garantía en `FormularioItemEdicion.tsx` tiene `min={0}`, pero eso no impide tipear un valor negativo con el teclado, y nada en `puedeConfirmar` lo bloqueaba (a diferencia de `precioUnitario`, que sí valida `>= 0`). El servidor (`services/ventas.ts`, `validarForma`) ya rechazaba un valor negativo si llegaba a la API — el agujero era solo del lado del cliente. Corregido agregando `garantiaEsNegativa` a `puedeConfirmar` y su mensaje inline correspondiente, mismo patrón que `garantiaExcedeLote`.

**Estado del punto 1 (03/12/2026): cerrado a nivel técnico y de documentación.** Todos los ítems originales de implementación, más los dos defectos detectados al cerrarlo, están resueltos. Queda un solo pendiente, no técnico: comunicarle al dueño la implicancia de negocio del primer defecto (ítem sin marcar más arriba).

## 2. Productos — modales y simplificación de pantalla

*Pedido explícito del dueño en la reunión de cierre de Sprint 3 ("simplificar el flujo de edición de un producto, con menos sobrecarga visual") — ver `docs/01-analisis/reuniones/reunion-sprint03--2026-11-26.md` y `docs/02-planificacion/planificacion-sprint04.md`. El dueño no precisó el cómo; se resuelve moviendo a modales lo que hoy vive inline en `StockScreen.tsx`.*

- [x] Convertir la edición de un Producto existente (hoy inline en `StockScreen.tsx`) en un modal.
- [x] Convertir el alta/edición de lotes de compra asociados a un producto en un modal (reutilizando o adaptando `FormularioCompra`, ya movido a `CompraScreen.tsx` en el Sprint 3).
- [A confirmar] Eliminar de `StockScreen.tsx` el botón "+ Registrar compra" y el `FormularioCompra` inline que todavía quedaba duplicado desde el Sprint 3 (punto 2, pendiente no cerrado) — a partir de ahora el alta de compra vive únicamente en `CompraScreen.tsx`.
- [x] Eliminar de `StockScreen.tsx` el botón de alta de nuevo producto inline, si corresponde moverlo también a modal (a confirmar con el dueño si prefiere mantenerlo accesible desde Stock o solo desde Compras, ver punto 3 de este backlog — `CompraScreen.tsx` ya permite alta de producto nuevo al registrar una compra).
- [x] Revisar que `StockScreen.tsx` quede, tras estos cambios, enfocada en consulta y filtrado de productos (nombre, categoría, marca, stock mínimo), con el alta/edición como acciones puntuales vía modal, no como formularios siempre visibles en pantalla.

## 3. Compras — marcas, stock mínimo y nuevo registro vía modales

*Puntos pedidos concretamente en `planificacion-sprint04.md`, sobre la pantalla de Compras ya separada en el Sprint 3 (`CompraScreen.tsx`).*

- [x] En la pestaña de "productos existentes" de `CompraScreen.tsx`: agregar la columna/dato de marca (ya disponible en el modelo desde el Sprint 3, falta mostrarla acá).
- [x] En la misma pestaña: agregar el stock mínimo de cada producto al listado.
- [x] En la pestaña de "nuevo producto": renombrar los botones "+Nuevo" para que cada uno aclare qué se va a agregar (ej. "+Nueva categoría", "+Nueva marca", "+Nuevo proveedor" — según corresponda a cada botón existente).
- [x] Convertir la carga de un nuevo registro desde esos botones (categoría, marca, proveedor, lo que corresponda) en modales, en vez de formularios inline.

## 4. Historial de compras — buscador y columnas (HU-38, ampliación)

*Ajustes puntuales sobre `HistorialComprasScreen.tsx`, ya creada en el Sprint 3.*

- [x] Agregar un buscador de producto y/o marca al historial de compras (hoy solo tiene filtro por rango de fecha y proveedor — ver `sprint-3-backlog.md`, punto 2).
- [x] Eliminar la columna "Disp." (cantidad disponible) del listado del historial — no es un dato relevante para esa vista según el pedido del dueño.
- [x] Agregar la columna de marca al listado del historial de compras.

## 5. Ventas — reparto automático editable en pantalla (ver punto 1)

*Nota: este punto se desdobla del punto 1 solo a efectos de `planificacion-sprint04.md`; en este backlog ya queda cubierto íntegramente por el punto 1 (algoritmo + pantalla). No se listan tareas nuevas acá para no duplicar.*

## 6. Servicios — rehacer kilometraje y próximo mantenimiento (HU-41 reescrita, HU-42 nueva)

*El dueño precisó en el cierre del Sprint 3 una regla distinta de la implementada: el intervalo varía por vehículo, no por tipo de servicio, y la carga es manual, no calculada — ver `desiciones-alcance.md`, sección 10.2, y `entidades-dominio.md`, sección 10. Este punto reemplaza, no ajusta, lo hecho en el Sprint 3.*

- [x] Eliminar `tiposServicio.intervaloKm` del esquema y el cálculo automático de `proximoMantenimientoKm` en `services/ordenesServicio.ts` (modelo del Sprint 3, descartado).
- [x] Agregar el campo `proximoMantenimientoKm` (entero, opcional) a `ordenesServicio` (o a `servicios`, si en el diseño técnico se prefiere asociarlo al Servicio de tipo mantenimiento puntual de esa orden — a definir al empezar este punto, ver `entidades-dominio.md`, sección 10), cargado manualmente por el Administrador, sin ningún cálculo automático.
- [x] Mantener sin cambios `ordenesServicio.kilometraje` (kilometraje de la visita, ya implementado en Sprint 3).
- [x] Actualizar `OrdenServicioScreen.tsx` para que el campo de próximo mantenimiento solo aparezca cuando la orden incluye un Servicio de tipo mantenimiento, como campo editable por el Administrador (no de solo lectura ni calculado).
- [x] Quitar de `TiposServicioScreen.tsx` el campo `intervaloKm` que se había agregado en el Sprint 3.
- [ ] Migración de datos: decidir qué hacer con los valores de `proximoMantenimientoKm` que puedan haberse generado automáticamente durante el Sprint 3 (si los hay en datos de prueba) — no debería haber datos reales de producción todavía, a confirmar antes de correr la migración.
- [x] HU-42 (nueva) — Historial de servicios por vehículo: implementar la búsqueda por chapa del vehículo o por nombre del cliente, que liste las Órdenes de Servicio de ese vehículo con `fecha` y `kilometraje` de cada visita (consulta sobre el modelo ya existente Vehículo → Órdenes de Servicio, sin entidad nueva — ver `entidades-dominio.md`, sección 10).
- [ ] Actualizar `entidades-dominio.md`, sección 10, dejando asentado el modelo final implementado (reemplazando la referencia al modelo descartado del Sprint 3 por el estado "implementado").
- [ ] Actualizar `historias-usuario.md`: reescribir HU-41 con los criterios de aceptación de la regla real (intervalo por vehículo, carga manual) y agregar HU-42 con los criterios del historial por vehículo.

## 7. Ficha del cliente — cobro de pagos vía modales

*Pedido concreto de `planificacion-sprint04.md` ("Registrar el cobro de pagos a través de modales"), con el mismo criterio de simplificación visual que los puntos 2 y 3. El formulario de cobro (`CobroCredito.tsx`, unificado en el Sprint 2 — ver `sprint-2-backlog.md`, actualización 17/11/2026) vivía inline en los 3 lugares donde se usa, no solo en la ficha del cliente.*

- [x] Extraer el formulario de cobro que vivía inline dentro de `CobroCredito.tsx` a un componente propio, `FormularioCobroPago.tsx`.
- [x] Refactorizar `CobroCredito.tsx` para abrir `FormularioCobroPago.tsx` dentro de `Modal.tsx` (componente genérico ya existente) en vez de desplegarlo inline, manteniendo el botón "Cobrar" en el mismo lugar.
- [x] **Alcance ampliado (decisión del equipo, no solo "la ficha del cliente" como decía literal el punto del backlog):** aplicar la conversión a modal en los 3 lugares donde se usa `CobroCredito` — `ClienteScreen.tsx`, `VentasScreen.tsx` (detalle de venta) y `HistorialServiciosScreen.tsx` (detalle de orden de servicio) —, ya que es un único componente compartido y dejar uno inline y los otros en modal hubiera sido inconsistente.
- [x] Simplificar los layouts que existían solo para darle ancho completo al formulario inline, ya innecesarios con el modal:
  - `ClienteScreen.tsx`: la tabla de "Saldo pendiente" pasó de dos filas por deuda (con `colSpan`) a una sola fila, con una 5ª columna "Cobro".
  - `HistorialServiciosScreen.tsx`: se dejó el botón de cobro como bloque propio debajo de la fila de datos de la orden, mismo criterio ya usado en `VentasScreen.tsx` (se había probado primero integrarlo en la misma franja flex que "Pago previsto"/"Saldo pendiente", pero se veía mal y se revirtió).
- [x] **Defecto de usabilidad detectado y corregido al implementar este punto:** en `FormularioCobroPago.tsx`, presionar Enter en el último campo ("Próxima cuota") no confirmaba el formulario. Se encontró que el formulario había reimplementado a mano un patrón de navegación con Enter que ya existía como hook compartido, `useNavegacionConEnter.ts` (usado por `FormularioEdicionLote`, `FormularioEdicionProducto`, `FormularioProductoNuevo`, `FormularioCompra`, `OrdenServicioScreen`) — se refactorizó para usar el hook en vez de mantener una tercera copia del mismo patrón.
- [x] **Mejora de alcance en el hook compartido, surgida al adoptarlo:** `useNavegacionConEnter.ts` tenía una limitación preexistente, no navegaba desde campos `<select>` (solo desde `<input>`). Se corrigió en el hook mismo — esto también mejora, como efecto colateral, a `OrdenServicioScreen.tsx`, que tiene dos `<select>` propios y nunca se había probado/reportado ese detalle ahí.

**Archivos creados:** `app/src/renderer/src/components/FormularioCobroPago.tsx`.

**Archivos modificados:** `app/src/renderer/src/components/CobroCredito.tsx`, `app/src/renderer/src/screens/ClienteScreen.tsx`, `app/src/renderer/src/screens/HistorialServiciosScreen.tsx`, `app/src/renderer/src/screens/useNavegacionConEnter.ts`.

## 8. Sistema general — ajustes transversales

- [x] Reducir el padding del `main` (contenedor principal del layout) a 10px. *(Implementado en `App.tsx`: se hardcodeó `10px` en vez de tocar el token `--space-5` — ese token también lo usan `Sidebar.tsx` y `ClienteScreen.tsx`, y el pedido era puntual sobre este contenedor. El `paddingBottom` extra (07/11/2026, para que la última fila de tablas largas no quede pegada al borde) se mantuvo proporcional: `calc(10px * 3)`.)*
- [x] Actualizar los inputs de ingreso de dinero en el resto del sistema (Compras, Servicios, Pagos, etc.) para que se comporten igual que los ya implementados en Ventas (formato Gs. con miles en vivo — `formatoMoneda.ts`, Sprint 3), unificando el criterio en toda la app. *(Revisión completa: Compras y Productos (`FormularioCompra.tsx`, `FormularioEdicionLote.tsx`, `FormularioProductoNuevo.tsx`, `FormularioEdicionProducto.tsx`) y Pagos (`FormularioCobroPago.tsx`, `CobroCredito.tsx`) ya usaban `InputMonto` desde que se implementaron — nada que cambiar ahí. Servicios (`OrdenServicioScreen.tsx`) sí tenía una implementación propia (`precioParaMostrar`/`precioDesdeEscrito`) que, a diferencia del resto de la app, aceptaba hasta 2 decimales en el precio de una tarea — inconsistente con el guaraní, que no usa decimales.)*
  - [x] **Defecto corregido:** se reemplazó esa implementación propia por `InputMonto` en el campo de precio de cada tarea de `OrdenServicioScreen.tsx`, restringiéndolo a enteros como el resto de la app. Se eliminaron las funciones `precioParaMostrar`/`precioDesdeEscrito` (ya no se usan) y se ajustaron `montoValido`, `precioDeLinea` y `montoDeLinea` para trabajar con `number | ''` en vez de texto con decimales.
  - [x] **Cierre del defecto en el servidor (05/12/2026):** `aCentavos` (`services/ordenesServicio.ts`) exigía "hasta 2 decimales" en vez de un entero, igual que tenía el cliente antes de esta corrección. Se encontró, al revisar el alcance completo, que el mismo problema existía en un tercer lugar no listado originalmente: el `montoBase` del catálogo de tipos de servicio (`TiposServicioScreen.tsx`/`services/tiposServicio.ts`), que alimenta directamente el precio de referencia que usa este mismo punto — si ese campo seguía aceptando decimales, un tipo de servicio cargado con un monto base decimal habría bloqueado sin explicación la validación entera recién agregada en `OrdenServicioScreen.tsx`. Corregido en los tres lugares:
    - `services/ordenesServicio.ts`: `aCentavos` ahora exige `Number.isInteger(monto)` en vez de tolerar hasta 2 decimales; mensaje de error actualizado.
    - `services/tiposServicio.ts`: hereda el fix al reusar `aCentavos`; se actualizaron sus dos mensajes de error que repetían "con hasta 2 decimales".
    - `TiposServicioScreen.tsx`: se reemplazó la implementación propia (`leerMontoBase`/`precioParaMostrar`/`precioDesdeEscrito`, que aceptaba decimales) por `InputMonto`, mismo criterio que el resto de la app — el campo "Monto base" pasa a ser `number | ''` en vez de texto.
    - No hizo falta ninguna migración de esquema: la columna sigue siendo `numeric(12,2)`, solo cambió qué valores se le permite escribir.

## 9. Rol Empleado — restricciones de lectura (HU-36) *(arrastrado de Sprint 3, punto 4, sin cambios)*

- [x] Revisar todos los endpoints `GET` de historial de Compras y de Ventas (`GET /api/ventas`, `GET /api/ventas/:id`, `GET /api/compras`) y agregar `requireRole('Administrador')` donde hoy solo exigen `requireAuth` — restricción de **lectura**, nueva respecto del Sprint 2.
  - `GET /api/compras` ya lo tenía desde antes de este sprint (sin fecha registrada) — nada que hacer ahí.
  - `GET /api/ventas`, `GET /api/ventas/:id` y `GET /api/ventas/:id/comprobante-pdf` (`routes/ventas.ts`) no lo tenían: el comentario del archivo documentaba una decisión explícita de dejarlos abiertos a Empleado ("puede necesitar reimprimir un comprobante sin llamar al Administrador"), pero esa decisión era anterior a que HU-36 quedara confirmada con el dueño y describía literalmente el comportamiento de Sprint 2 que HU-36 pidió cerrar. Confirmado con el equipo: se sigue HU-36 al pie de la letra, los 3 endpoints pasan a `requireRole('Administrador')` y se actualizó el comentario que documentaba la decisión vieja.
- [x] Revisar la respuesta de los endpoints de Producto/Compra que el Empleado sí puede consultar (precio, stock) para que no incluyan `compras.precioCompra` en ningún campo visible para ese rol, incluyendo el detalle de lotes disponibles de un producto al armar una Venta (ahora más relevante por el reparto automático del punto 1, que muestra varios lotes a la vez).
  - **Alcance real, más amplio que lo anticipado:** `GET /api/productos/:id` (usado tanto por `FormularioItemEdicion.tsx` al repartir lotes en una Venta, como por `StockScreen.tsx` al expandir el detalle de un producto) devolvía las filas completas de `compras`, con `precioCompra` incluido — y no tenía ningún `requireAuth`, a diferencia de lo que ya se sabía del resto de `productos.ts`/`categorias.ts`/`marcas.ts`/`proveedores.ts` (deuda técnica del Sprint 1): acá el problema no era solo "falta requireRole", era que el servidor no tenía ninguna forma de saber quién preguntaba.
  - **Decisión tomada con el equipo:** en vez de sacar `precioCompra` de la respuesta para todos (lo que le quitaría a Administrador la columna "Precio compra" que ya usa en `StockScreen.tsx`), se agregó `requireAuth` puntual a este único endpoint (no al resto del router, eso sigue como deuda técnica aparte) y el servidor decide incluir o no `precioCompra` según `req.usuario.rol`. Se actualizó el cliente HTTP correspondiente (`api/productos.ts`, función `obtener`) para que mande el token — pasó del cliente sin sesión al mismo patrón que `historialComprasApi`/`ventasApi` — y los 3 lugares que lo llaman (`FormularioItemEdicion.tsx`, `StockScreen.tsx`, `VentaScreen.tsx`) para que le pasen el token de sesión. `precioCompra` queda como campo opcional en el tipo `LoteDeProducto` (nuevo, en `api/types.ts`); `FormularioEdicionLote.tsx` ya no asume que siempre está.
- [x] Actualizar el frontend (ocultar los puntos de menú/botones de historial de compras y ventas para Empleado) como defensa adicional, nunca como único mecanismo de protección.
  - "Historial de compras" ya tenía `soloAdmin: true` en `Sidebar.tsx` desde antes.
  - "Historial de ventas" no lo tenía — agregado.
- [x] Confirmar que el acceso de lectura a la ficha de clientes se mantiene sin cambios para Empleado. *(Confirmado: `routes/clientes.ts` solo exige `requireAuth`, sin restricción de rol en sus `GET`; no se tocó.)*
- [x] **Hallazgo adicional durante esta misma revisión (06/12/2026), fuera del alcance original de HU-36 pero de la misma naturaleza — ver `desiciones-alcance.md`, sección 7.12:** `POST`/`PATCH`/`DELETE /api/compras` (`routes/compras.ts`) no tenían ningún middleware de autenticación ni de rol — a diferencia de `GET /api/compras`, que sí lo tenía desde antes. Cualquiera sin sesión podía registrar, editar o eliminar un lote. Los botones "Editar"/"Eliminar" de lote en `StockScreen.tsx` tampoco estaban restringidos por rol en la interfaz.
  - Corregido: `router.use(requireAuth)` + `requireRole('Administrador')` en los tres verbos de escritura de `routes/compras.ts` (mismo patrón que `marcas.ts`).
  - Como `comprasApi` (`api/compras.ts`) usaba el cliente sin sesión (`api`, ver `client.ts`), se le agregó un parámetro `token` opcional a `api.post/patch/delete` — aditivo, no rompe otros usos del mismo cliente — y se actualizaron los 4 puntos de llamada: `FormularioCompra.tsx`, `FormularioProductoNuevo.tsx`, `FormularioEdicionLote.tsx`, `StockScreen.tsx`.
  - `StockScreen.tsx` (`DetalleLotes`): se agregó `esAdmin = usuario?.rol === 'Administrador'`, ocultando Editar/Eliminar lote para Empleado.
  - Validado con `curl` (sin token → 401, token Empleado → 403, token Administrador → 201) y manualmente en la interfaz con ambos roles.
- [x] **Segundo hallazgo durante esta misma revisión (06/12/2026), mismo patrón que el anterior pero en Producto — ver `desiciones-alcance.md`, sección 7.13:** `PATCH /api/productos/:id` (`routes/productos.ts`) tampoco tenía ningún middleware de autenticación ni de rol. Cualquiera sin sesión podía editar un producto. El componente raíz de `StockScreen.tsx` (no `DetalleLotes`, ya corregido en el hallazgo anterior) leía solo `token` de `useAuth()`, nunca `usuario`, así que nunca ocultó "+ Nuevo producto" ni "Editar" (producto) para Empleado.
  - Corregido: `requireAuth, requireRole('Administrador')` en `PATCH /:id` de `routes/productos.ts`. El resto del router (`GET /`, `/stock-bajo`, `/listado-pdf`) sigue intencionalmente sin exigir sesión (deuda técnica de `sprint-2-backlog.md`, punto 5).
  - `productosApi.editar` (`api/productos.ts`) ganó un parámetro `token` opcional, mismo patrón que `comprasApi`; único punto de llamada actualizado: `FormularioEdicionProducto.tsx`.
  - `StockScreen.tsx` (componente raíz): se agregó `esAdmin = usuario?.rol === 'Administrador'`, ocultando "+ Nuevo producto" y "Editar" (producto) para Empleado, y condicionando por `esAdmin` los modales de alta y edición como segunda barrera.
  - Validado con `curl` (sin token → 401, token Empleado → 403, token Administrador → 200) y manualmente en la interfaz con ambos roles.
- [x] **Tercer hallazgo durante esta misma revisión (06/12/2026), mismo patrón que los dos anteriores pero en Cliente/Pagos — ver `desiciones-alcance.md`, sección 7.14 (incluye nota sobre por qué este caso sí corresponde comunicar al dueño, a diferencia de los dos anteriores):** `POST`/`PUT /api/clientes` (crear/editar cliente) y `POST /api/pagos/venta|orden/:id` (registrar un pago) no exigían rol Administrador, solo `requireAuth`. Un Empleado podía crear clientes, editarlos y cobrar pagos de ventas/órdenes a crédito — exactamente lo que HU-36 excluye ("solo puede consultar"). A diferencia de los hallazgos de Compra y Producto, acá los botones correspondientes ("Nuevo cliente", "Editar" en `ClienteScreen.tsx`; "Cobrar" en `CobroCredito.tsx`, compartido con `VentasScreen.tsx` e `HistorialServiciosScreen.tsx`) estaban visibles y funcionales en la interfaz normal, no solo accesibles por API directa.
  - Corregido: `requireRole('Administrador')` en los 4 endpoints de escritura (`routes/clientes.ts`, `routes/pagos.ts`); comentarios de encabezado actualizados (se sacaron citas que no sostenían la restricción: HU-09, anterior a HU-36, y un documento inexistente referenciado en `pagos.ts`).
  - `ClienteScreen.tsx`: se agregó `esAdmin = usuario?.rol === 'Administrador'`, ocultando "Nuevo cliente" y "Editar" (por fila) para Empleado, con el panel de alta/edición condicionado por `esAdmin` como segunda barrera.
  - `CobroCredito.tsx`: mismo criterio, centralizado ahí (no en los 3 llamadores, que comparten el componente) — oculta el botón "Cobrar" y su modal para Empleado; el historial de pagos ya registrados (solo lectura) queda visible para ambos roles.
  - Validado con `curl` (sin token → 401, token Empleado → 403, token Administrador → 400 con body de prueba vacío, lo esperado al pasar la barrera de rol) y manualmente en la interfaz con ambos roles, en las 3 pantallas donde vive `CobroCredito`.
- [x] **Cuarto hallazgo durante esta misma revisión (06/12/2026), mismo patrón que los tres anteriores pero en Categorías/Proveedores, y el más grave de los cuatro — ver `desiciones-alcance.md`, sección 7.15:** `routes/categorias.ts` y `routes/proveedores.ts` no exigían sesión en ninguna ruta, ni siquiera `requireAuth` — a diferencia de los tres hallazgos anteriores, que al menos tenían autenticación y les faltaba el chequeo de rol. Cualquiera sin login podía listar, crear, editar y (en categorías) eliminar. HU-01.1 y HU-14/HU-15 son explícitas: gestionar estas dos entidades es tarea exclusiva del Administrador.
  - Corregido: `router.use(requireAuth)` agregado a ambos routers; `requireRole("Administrador")` agregado a `POST`/`PATCH`/`DELETE` de categorías y `POST`/`PATCH` de proveedores. El GET queda abierto a ambos roles (igual que `marcas.ts`), porque `StockScreen.tsx` (filtro por categoría, HU-02) y `StockScreen.tsx`/`FormularioItemEdicion.tsx` (nombre de proveedor por lote) lo necesitan para el Empleado.
  - Efecto colateral detectado y corregido en el cliente: `categoriasApi`/`proveedoresApi` nunca mandaban token (ni `api.get()` lo soportaba), porque antes no hacía falta. Se agregó soporte de `token` opcional en `client.ts`, en ambos clientes API y en los hooks `useCategorias`/`useProveedores`, y se actualizaron los 10 puntos de llamada en todo el frontend (`StockScreen.tsx`, `CompraScreen.tsx`, `HistorialComprasScreen.tsx`, `FormularioItemEdicion.tsx`, 4 formularios de alta rápida, y las propias `CategoriaScreen.tsx`/`ProveedorScreen.tsx`) para que lo pasaran — sin este paso, el `requireAuth` nuevo hubiera roto estas pantallas para los dos roles.
  - `Sidebar.tsx`: "Categorías" y "Proveedores" pasan a `soloAdmin: true` (mismo criterio que "Marcas"). `CategoriaScreen.tsx`/`ProveedorScreen.tsx`: agregado `esAdmin` como segunda barrera, mismo patrón que `TiposServicioScreen.tsx` (mensaje en vez de contenido, y ni siquiera se pide el listado si no es Administrador).
  - Validado con `curl` (sin token → 401 en los 4 endpoints de escritura y en los 2 GET; token Empleado → GET 200, escritura 403; token Administrador → GET 200, escritura 400 con body de prueba vacío) y manualmente en la interfaz con ambos roles.

## 10. Compras/Stock — cierre definitivo de la separación (HU-38) *(arrastrado de Sprint 3, punto 2, parte pendiente)*

*Nota: la tarea concreta de sacar el formulario duplicado ya está listada en el punto 2 de este backlog (simplificación de Productos), para no duplicarla. Este ítem queda como recordatorio de cierre del punto del Sprint 3.*

- [x] Confirmar, al cerrar el punto 2 de este backlog, que `StockScreen.tsx` ya no tiene ningún camino para registrar una Compra fuera de `CompraScreen.tsx`.
- [x] Evaluar si corresponde agregar la Marca a la impresión de listado de existencias (HU-05, adenda) — sigue sin resolverse desde el Sprint 3 porque no se encontró ninguna función de impresión implementada en `StockScreen.tsx`; confirmar con el compañero si existe en otro lado antes de dar este punto por no aplicable.
- [x] La impresión del listado de existencias sí existe (`GET /listado-pdf` en `routes/productos.ts`, no en `StockScreen.tsx`). Se agregó la columna Marca al PDF.
## 11. Visual — propuesta a validar con el dueño *(arrastrado de Sprint 3, punto 5, sin cambios — sigue bloqueado)*

- [ ] **Bloqueado**: armar una propuesta visual concreta (paleta de colores, contraste de botones/sidebar/desplegables) y validarla con el dueño antes de aplicarla a toda la app.
- [ ] Una vez validada, aplicar los cambios a nivel de tokens de diseño (`design/tokens.css`).

## Fuera de este sprint

- Precio de venta a crédito distinto del precio de contado — mencionado por el dueño el 26/11/2026 sin pedido formal; queda como pregunta a confirmar en la próxima reunión, no se implementa (ver `desiciones-alcance.md`, sección 7.6).
- HU-28, HU-29 (reportes de ventas y de ganancias) — post-MVP, sin cambios.
- HU-30 (acceso móvil) — post-MVP, sin cambios.
- Emparejar el esquema de autenticación de categorías/productos/proveedores/compras con el resto de la API (deuda técnica registrada en `sprint-2-backlog.md`, punto 5) — a evaluar si entra en este sprint según el tiempo disponible tras los puntos de arriba.
- Validación de persistencia de PGlite en la notebook real del taller (deuda técnica heredada del Sprint 1, todavía pendiente).
- Anulación de venta — fuera de alcance del MVP (ver `desiciones-alcance.md`, sección 7.4).

## Reparto entre los dos integrantes

*A definir por el equipo al planificar el sprint.* Como referencia:

- El punto 1 (reparto automático de lotes en Ventas) es el de mayor riesgo técnico: toca el modelo de datos de Ítem de Venta y el flujo central de la pantalla de Ventas, y depende de resolver primero la pregunta de la garantía mixta — conviene no subestimarlo, mismo criterio que el punto 1 del Sprint 3.
- El punto 6 (kilometraje) es autocontenido y no depende de los demás puntos — buen candidato para dividir en paralelo con el punto 1.
- Los puntos 2, 3, 4 y 7 (modales y ajustes de Compras/Productos/Pagos) son de alcance acotado y similares entre sí — buenos candidatos para repartir entre ambos una vez cerrados los puntos 1 y 6.
- El punto 9 (restricciones Empleado) conviene resolverlo en conjunto, ya que toca endpoints construidos por ambos integrantes en sprints anteriores — mismo criterio que el Sprint 3.
- El punto 11 (Visual) sigue bloqueado hasta validar una propuesta con el dueño; no conviene asignarle tiempo de desarrollo hasta tener esa validación.

## Definición de Hecho

Se aplica la misma definida en `plan-gestion-proyecto.md`, sección 5: criterios de aceptación cumplidos, revisión cruzada del otro integrante, sin romper funcionalidad previa, integrado a la rama de desarrollo. Para el punto 1 (reparto automático), se agrega: la pregunta sobre la garantía mixta entre lotes debe quedar resuelta y trasladada a `desiciones-alcance.md`/`entidades-dominio.md` antes de dar la tarea por completada — mismo aprendizaje que dejó el punto 6 del Sprint 3 (no repetir decisiones de negocio "sobre la marcha" sin documentar ni confirmar con el dueño).
