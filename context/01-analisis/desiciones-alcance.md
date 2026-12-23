# Decisiones de Alcance

*Documento elaborado a partir de la entrevista realizada al dueño del taller (30/06/2026), actualizado con los hallazgos de la segunda entrevista (10/09/2026) — ver `docs/01-analisis/entrevistas/entrevista--2026-09-10.md` — con el feedback recibido al cierre del Sprint 1 (23/10/2026) — ver `docs/01-analisis/entrevistas/reunion-sprint01--2026-10-23.md` y sección 8 —, con el feedback recibido al cierre del Sprint 2 (20/11/2026) — ver `docs/01-analisis/entrevistas/reunion-sprint02--2026-11-20.md` y sección 9 — y con el feedback recibido al cierre del Sprint 3 (26/11/2026) — ver `docs/01-analisis/reuniones/reunion-sprint03--2026-11-26.md` y sección 10.*

Este documento define qué funcionalidades formarán parte del sistema en su primera versión (MVP), cuáles quedan planificadas para etapas futuras, y cuáles quedan explícitamente fuera de alcance. El objetivo es acotar el trabajo de desarrollo y evitar ambigüedades sobre qué se va a construir.

## 1. Usuarios y roles del sistema

| Rol | Descripción | Permisos |
| --- | --- | --- |
| **Dueño** | Administrador del sistema | Acceso total: ventas, descuentos, gestión de stock, clientes, proveedores, reportes, configuración |
| **Esposa del dueño** | Usa las mismas credenciales que el dueño | Mismo nivel de acceso que el dueño (no se maneja como rol separado en el MVP) |
| **Empleado (Rey)** | Vendedor / operador básico | Rol acotado (ver sección 9.6, actualizada 20/12/2026): ve precio final (no precio de compra/costo) y cantidad de mercadería, puede usar Ventas como **calculadora** a precio base, puede ver la ficha de clientes y **dar de alta un cliente y un vehículo nuevos**, y registra una orden de servicio completa, a contado o a crédito. **No puede**: registrar/confirmar una venta (la registra el Administrador — corregido 23/10/2026, ver nota abajo), aplicar descuentos, descontar stock manualmente, editar o deshabilitar un cliente, cobrar pagos a crédito, ver el historial de compras, ver el historial de ventas, ni acceder a reportes o configuración |

**Decisión:** se implementan dos roles a nivel de sistema: `Administrador` y `Empleado`. La esposa no requiere un rol propio, ya que opera con las credenciales del dueño.

**Corrección 23/10/2026** (feedback del dueño al cierre del Sprint 1 — ver `docs/01-analisis/entrevistas/reunion-sprint01--2026-10-23.md`): se aclaró que la sección de Ventas debe ser fácil de usar y sin complicaciones, y que el Empleado accede a ella **únicamente para calcular precios** (arma el carrito, ve el total a precio base), pero **no registra la venta** — eso lo hace el Administrador después. Esto corrige la definición original (30/06/2026), que asumía que el Empleado también registraba la operación completa al precio base sin intervención del dueño. Ver `historias-usuario.md`, HU-17 (corregida) y HU-17.1 (nueva), y sección 8 más abajo.

**Corrección 20/11/2026** (feedback del dueño al cierre del Sprint 2 — ver `docs/01-analisis/entrevistas/reunion-sprint02--2026-11-20.md` y sección 9.6 más abajo): el dueño acotó el rol Empleado más de lo que estaba implementado hasta ahora. Además de no registrar ventas (ya resuelto el 23/10), el Empleado **tampoco puede ver el historial de compras ni el historial de ventas**, y en el detalle de un producto **no debe ver el precio de compra/costo**, solo el precio final y la cantidad en stock. Esto es una restricción nueva de **lectura**, no solo de escritura — impacta endpoints de consulta (`GET`), no solo los de alta/edición, y debe validarse en el servidor, no solo ocultarse en la interfaz (mismo criterio que ya se aplicó para el registro de ventas). Ver HU-36 (nueva) en `historias-usuario.md`.

## 2. Alcance funcional — MVP (primera versión)

### 2.1 Gestión de productos y stock

- Registro de productos (nombre, categoría/tipo, marca, precio, stock disponible).
- Gestión de categorías de producto por parte del Administrador (creación, edición, eliminación), para habilitar el filtrado del catálogo según las necesidades del taller. No se trabaja con una lista fija de categorías predefinidas.
- Gestión de marcas de producto por parte del Administrador (creación, edición, eliminación), con el mismo criterio que las categorías: entidad propia, no texto libre, sin lista fija predefinida *(agregado tras el feedback de cierre del Sprint 2, 20/11/2026 — ver sección 9.5 y HU-37/HU-37.1 en `historias-usuario.md`)*.
- Clasificación por tipo de producto (neumáticos, lubricantes, cubiertas, baterías, filtros de aire/aceite/caja, etc.) para búsqueda rápida.
- Consulta de existencias en tiempo real.
- Notificación de stock mínimo/escaso por producto. *(Incorporado al MVP el 12/10/2026; originalmente estaba en la sección 3 como funcionalidad post-MVP — ver nota en esa sección.)*
- Registro de garantía por producto, con manejo particular para baterías (fecha de garantía del proveedor vs. garantía ofrecida al cliente).
- Historial de movimientos de un producto: compra (proveedor, fecha, condición), venta (cliente, fecha, estado).

### 2.2 Gestión de clientes

- Registro de clientes: nombre, cédula, celular, RUC (opcional, para factura electrónica).
- Distinción entre cliente "casual" y cliente registrado con historial.
- Baja lógica de clientes: un cliente nunca se elimina (para no perder su historial de ventas/servicios), solo se deshabilita/habilita, acción restringida al Administrador. *(Decisión tomada durante la implementación del Sprint 1, sin pasar antes por una historia de usuario explícita — ver `entidades-dominio.md`, sección 2, nota sobre `activo`.)*
- Registro de ventas/servicios a crédito o cuota, con saldo pendiente por cliente.
- Registro de la fecha en la que el cliente debería pagar su próxima cuota, con un valor sugerido por defecto (créditos de hasta 2 meses, normalmente en 2 cuotas) pero sin bloquear al Administrador si quiere definir otra fecha *(agregado tras entrevista 10/09/2026 — ver HU-10.2)*.
- Aviso/listado de créditos vencidos (ítems de venta u órdenes de servicio con `fecha_pago_prevista` ya pasada y saldo pendiente), para que el Administrador le avise al dueño *(agregado tras entrevista 10/09/2026 — ver HU-10.2)*.
- Impresión de comprobante de saldo/deuda para firma del cliente.

### 2.3 Gestión de proveedores y compras

- Registro de proveedores.
- Asociación de un producto a múltiples proveedores (sin proveedor prioritario).
- Registro de compras: proveedor, precio de compra, garantía ofrecida, factura asociada.
- Las compras se gestionan en una **sección propia**, separada de Control de Stock/Productos, con su historial en **otra pantalla aparte** (mismo patrón que Ventas y Servicios) *(agregado tras el feedback de cierre del Sprint 2, 20/11/2026 — ver sección 9.2 y HU-38 en `historias-usuario.md`; hasta ahora se gestionaban juntas en la misma pantalla, lo cual el dueño identificó como poco práctico frente al sistema que ya usa)*.

### 2.4 Ventas de productos

- Registro de venta con descuento de stock automático. **Solo el rol Administrador registra/confirma la venta** *(corregido 23/10/2026 — ver sección 1 y sección 8)*; el Empleado puede armar el carrito y calcular el total a precio base para informar al cliente, pero no confirmar la operación. El Administrador es además el único rol que puede aplicar descuentos de precio.
- Métodos de pago: efectivo, tarjeta, transferencia bancaria, QR.
- Preparación para emisión de factura electrónica y factura común (impresión física).
- **Toda venta a crédito exige un pago inicial** al momento de registrarse, mayor a cero *(agregado tras el feedback de cierre del Sprint 2, 20/11/2026 — ver sección 9.1 y HU-39 en `historias-usuario.md`; decisión provisional del equipo, ya que el dueño no precisó un monto o porcentaje mínimo — pendiente de validar con él, ver sección 7.6)*.
- El flujo de carga de la venta se rediseña sobre un patrón de buscador (buscar producto → tabla de ítems del carrito → al seleccionar una fila se editan sus datos en una sección aparte), reemplazando el flujo actual *(agregado tras el feedback de cierre del Sprint 2, 20/11/2026 — ver sección 9.1; el detalle exacto del buscador — por nombre, código, o ambos — queda como pregunta abierta, ver sección 7.6)*.

### 2.5 Gestión de servicios

- Registro de servicios ofrecidos: alineación, balanceo, corrección de pisada, mantenimiento, montaje, cambio de pico, gomería, venta de cubierta, entre otros.
- Un cliente puede solicitar múltiples servicios para un mismo vehículo en una misma orden.
- Datos mínimos por servicio realizado: fecha, marca del vehículo, número de chapa, color del vehículo, monto, y opcionalmente el detalle de la parte afectada (ej. cantidad de ruedas en alineación/balanceo) *(campo agregado tras entrevista 10/09/2026, en reemplazo del campo de garantía — ver abajo)*.
- Cotización previa: informar el costo antes de realizar el servicio.
- Historial de servicios por cliente/vehículo (para saber qué se le hizo al vehículo y cuándo).
- Posibilidad de servicio "a crédito" para clientes de confianza (se registra que el cliente queda debiendo).
- Registro de kilometraje del vehículo en los servicios de mantenimiento, con aviso de cuándo correspondería el próximo *(pedido tras el feedback de cierre del Sprint 2, 20/11/2026 — ver sección 9.4; **sin modelo de datos definido todavía**, queda como pregunta abierta, ver sección 7.6)*.

*Actualizado tras entrevista 10/09/2026: se elimina del alcance la garantía sobre servicios. El dueño aclaró explícitamente que no es necesario registrarla — alcanza con tener el historial de lo realizado. Ver `entidades-dominio.md`, sección 9, e historia HU-25 (descartada).*

### 2.6 Reportes e impresión

- Impresión de listado de existencias (stock), pensado para verificación física en el depósito.
- Impresión de comprobantes de saldo/crédito de clientes.

## 3. Alcance funcional — Futuras iteraciones (post-MVP)

Estas funcionalidades fueron mencionadas por el dueño como deseables, pero no son prioritarias para la primera versión:

- ~~Notificación automática de stock mínimo/escaso.~~ *(Movida al MVP el 12/10/2026 — ver sección 2.1. El equipo reconsideró la prioridad de esta funcionalidad por su conveniencia para el dueño desde el inicio.)*
- Reportes y estadísticas: ventas por período, gastos, ganancias, movimiento de recursos.
- Análisis de rentabilidad/salida de productos (qué tan bien se vende un producto).
- Acceso al sistema desde celular (el sistema es de escritorio en el MVP).

## 4. Explícitamente fuera de alcance

- **Registro de qué empleado atendió cada vehículo/servicio**: el dueño indicó que no es necesario.
- **Priorización automática de proveedores**: no aplica, ya que el dueño elige libremente según precio/servicio en cada compra.
- **Gestión de pedidos a proveedores dentro del sistema**: los pedidos se siguen haciendo por teléfono; el sistema no gestiona este flujo en el MVP.

## 5. Supuestos y restricciones técnicas

- El sistema funcionará principalmente en una notebook nueva (a adquirir) con conexión Wi-Fi disponible en el local.
- Se contará con una impresora para los comprobantes y reportes en físico.
- El sistema debe priorizar la simplicidad de uso por sobre funcionalidades avanzadas, dado el perfil de los usuarios (dueño, esposa, empleado).

## 6. Referencia técnica — Facturación electrónica en Paraguay (SIFEN)

Esta sección resume el marco técnico vigente para que el sistema quede *preparado* para emitir factura electrónica, tal como pidió el dueño, aunque su implementación completa no sea parte del MVP.

**Organismo y sistema:** la SET (Subsecretaría de Estado de Tributación) es responsable del SIFEN, la plataforma para la emisión, recepción y gestión de documentos tributarios electrónicos en Paraguay, que reemplaza progresivamente a las facturas preimpresas.

**Vías de emisión disponibles** (relevante para decidir cómo integrar a futuro):

- e-Kuatia'i: herramienta gratuita provista por la DNIT, pensada para pequeños y medianos contribuyentes con menor volumen de emisión, que permite emitir documentos electrónicos sin necesidad de un sistema propio. Es la opción más simple, ya que no requiere integración técnica.
- e-Kuatia (sistema transaccional): pensado para empresas con volumen y sistemas propios, que se integran al SIFEN mediante servicios web, y requiere desarrollo propio o un proveedor tecnológico habilitado. Es la vía relevante si más adelante se quiere emitir directamente desde Neucar-System.

**Flujo técnico general:** cada documento se estructura en formato XML y pasa por validaciones técnicas antes de ser aprobado, incorporando firma digital según los estándares de la autoridad tributaria. Según el caso se aplica validación previa (donde se asigna un Código de Control, CDC, que convierte al documento en DTE) o posterior; el documento validado se remite al receptor electrónico, y si este no es electrónico, se le entrega el KuDE en formato impreso o digital. Tanto emisor como receptor deben conservar los DTE durante 5 años.

**Obligatoriedad y contexto 2026:** para 2026 la obligatoriedad de SIFEN alcanza a grandes contribuyentes, medianos contribuyentes designados por resolución de la SET, y contribuyentes voluntarios. Un taller como Neucar probablemente no está aún obligado (según tamaño/categoría de contribuyente), pero puede adherirse de forma voluntaria.

**Implicancias para el diseño del sistema:**

- El modelo de datos de ventas/facturas debería contemplar desde ya los campos que exige un DTE (timbrado, punto de expedición, RUC/cédula del cliente, tipo de comprobante), aunque en el MVP solo se use para factura común.
- Conviene diseñar el módulo de facturación de forma desacoplada (ej. generación del comprobante separada de su "envío/timbrado"), para poder enchufar más adelante la integración con e-Kuatia o e-Kuatia'i sin rehacer el módulo de ventas.
- Dado el volumen de un taller pequeño, **e-Kuatia'i** es la opción más realista a futuro por no requerir desarrollo de integración propia; si el negocio crece, se podría evaluar el modelo transaccional (e-Kuatia) con servicios web.

*Nota: este es un resumen orientativo. Antes de implementar la integración real, se debe consultar el Manual Técnico del SIFEN publicado por la DNIT/SET para conocer las especificaciones exactas y vigentes.*

## 7. Preguntas abiertas / a confirmar con el cliente

### 7.1 Resueltas en la entrevista del 10/09/2026

- **¿Cómo se calcula exactamente el margen de garantía ofrecido al cliente respecto a la garantía del proveedor?** → No hay regla fija; el dueño lo calcula caso a caso. Se confirma el diseño actual (carga manual del campo, sin cálculo automático — ver HU-06).
- **¿El saldo de un cliente a crédito tiene fecha límite de pago o vencimiento?** → Sí, hasta 2 meses, normalmente dividido en 2 cuotas mensuales. Se implementa como un valor **sugerido por defecto**, no como un bloqueo — el Administrador puede definir otra fecha libremente (ver HU-10.2). Además, el dueño pidió que el sistema avise si el cliente no viene a pagar en la fecha prevista; esto se incorporó al alcance del MVP (ver sección 2.2).
- **¿Se requiere un histórico de cambios de precio de los productos?** → No. El dueño indicó que no le interesa el histórico, solo los datos presentes. No se agrega ningún mecanismo de historial de precios al modelo.

### 7.2 Siguen abiertas / nuevas tras la entrevista del 10/09/2026

- ¿Qué datos exactos requiere la factura electrónica en Paraguay para la integración futura (timbrado, punto de expedición, etc.)? El local ya cuenta con RUC, pero todavía no tiene firma digital — dato relevante para la sección 6, pendiente de confirmar el resto.
- **[Nueva]** Alcance exacto del campo `detalle`/"partes afectadas" en Servicio (ver `entidades-dominio.md`, sección 9.1): el dueño mencionó el caso de alineación/balanceo (cantidad de ruedas), pero no se definió si aplica a otros tipos de servicio ni con qué estructura (texto libre vs. campo numérico).

### 7.3 Resueltas por el equipo, sin pasar por el dueño (23/10/2026)

*Estas cuatro preguntas quedaban abiertas en `sprint-2-backlog.md` como decisiones de diseño técnico (no reglas de negocio del taller en sí), y el equipo las cerró directamente para poder avanzar con la implementación del Sprint 2:*

- ~~**Selección del lote al vender (ver `entidades-dominio.md`, sección 14):** se descarta PEPS/FIFO automático. El Administrador elige manualmente de qué Compra (lote) sale cada Ítem de Venta, viendo en pantalla las Compras disponibles del producto con su `cantidad_disponible` y `garantía_proveedor`. Si una venta debe repartirse entre varios lotes, el Administrador agrega manualmente un Ítem de Venta por lote.~~ **Revertida el 26/11/2026** — ver sección 7.9: el dueño validó un reparto automático editable entre lotes, no la selección manual.
- **Stock insuficiente al vender (HU-20):** el sistema **bloquea** la venta si la cantidad solicitada supera el stock disponible (sumando lo disponible en los lotes elegibles); no se permite continuar con una advertencia solamente.
- **Pago que supera el saldo pendiente (HU-10.1):** no se rechaza, pero tampoco se genera saldo a favor del cliente. El monto de Pago que se guarda en el sistema queda limitado al saldo pendiente exacto (el ítem/orden queda en `saldo_pendiente = 0`); si el cliente entrega más efectivo que eso, la diferencia es un "vuelto" que se calcula y muestra en pantalla al momento de cobrar, pero no se persiste como un pago ni como saldo a favor para compras futuras.
- **Cotización previa de un servicio (HU-24):** no se modela como un estado de la Orden de Servicio. Es un cálculo en pantalla (sumar servicios y montos, mostrar el total estimado) similar a la "calculadora" de Ventas del Empleado (HU-17) — no se crea ningún registro en la base de datos hasta que el trabajo se confirma y se registra la Orden de Servicio real.

### 7.4 Resueltas por el equipo (24/10/2026)

- **Anulación de venta:** queda **fuera del alcance de este MVP** (decisión del equipo). El endpoint de registro de venta (`POST /api/ventas`) no tiene contraparte de anulación; si se carga una venta por error, no hay forma de revertirla desde el sistema por ahora. Si surge la necesidad más adelante, es una funcionalidad a programar aparte, no una corrección menor sobre lo ya construido.
- **Comprobante de venta (HU-21):** se implementa **después** de tener registradas las bases del módulo de Ventas (servicio + endpoint + pantalla reconstruida), no en paralelo. Mismo criterio que el listado de stock (`pdfkit`) una vez que se llegue a esa tarea.

### 7.5 Resueltas por el equipo (25/10/2026)

- **Pago automático en ítems al contado (cierra la nota pendiente de `entidades-dominio.md`, sección 7.2):** un Ítem de Venta al contado genera automáticamente, en la misma transacción de registro de la venta, un Pago por su monto total. Así `saldo_pendiente` se calcula con la misma fórmula (`monto − suma(pagos)`) para Contado y Crédito, sin casos especiales en `services/pagos.ts` ni en el cálculo de saldo de cliente (Fase 6). *(Nota 22/11/2026: con el cambio de alcance de la sección 7.7, esto pasa a aplicarse a la Venta completa en vez de a cada Ítem — ver `entidades-dominio.md`, sección 12.)*

### 7.6 Nuevas tras el feedback de cierre de Sprint 2 (20/11/2026)

*Trasladado de `docs/01-analisis/entrevistas/reunion-sprint02--2026-11-20.md` — ver sección 9 más abajo. A diferencia de las preguntas de la sección 7.3 (que el equipo pudo cerrar por ser decisiones de diseño técnico), las siguientes son reglas de negocio que el dueño no precisó del todo y conviene confirmar con él antes o durante el Sprint 3, no decidirlas unilateralmente — es el mismo tipo de vacío que, sin querer, se dejó sin documentar en el Sprint 2 (ver la actualización del 20/11/2026 en `sprint-2-backlog.md`).*

- **Monto del pago inicial obligatorio en ventas a crédito:** el dueño pidió que toda venta a crédito incluya un pago inicial, pero no indicó un monto o porcentaje mínimo. **Decisión provisional del equipo (20/11/2026, sin pasar por el dueño):** alcanza con que sea mayor a cero, sin mínimo específico. Queda pendiente confirmar si esto es suficiente para el dueño o si en la práctica espera algo como "al menos el 30%", por ejemplo.
- ~~**Buscador de productos en Ventas:** el dueño describió un flujo de buscador similar al de su sistema actual, pero no se precisó si la búsqueda debe ser por nombre, por código de producto, o ambos.~~ **Resuelta 22/11/2026** — ver sección 7.7.
- **Marca de producto:** se definió como entidad propia (ver sección 9.5), pero no se confirmó con el dueño si es un dato obligatorio en todo producto o puede quedar vacío (ej. para productos genéricos sin marca relevante).
- ~~**Kilometraje y próximo mantenimiento (ver sección 9.4):** no hay todavía ningún modelo de datos propuesto.~~ **Resuelta el 26/11/2026, ver sección 10.2** — el dueño precisó la regla directamente en la reunión de cierre de Sprint 3: el intervalo varía por vehículo (no por tipo de servicio) y **es el dueño quien carga manualmente** el kilometraje del próximo servicio, sin cálculo automático del sistema. El modelo implementado durante el Sprint 3 (`intervaloKm` fijo por tipo de servicio en `tiposServicio`, cálculo automático de `proximoMantenimientoKm` en `services/ordenesServicio.ts`) **no coincide con esta regla y el equipo ya decidió rehacerlo** en Sprint 4 — ver `entidades-dominio.md`, sección 10, y HU-41 (actualizada).
- ~~**Estilo visual:** el dueño pidió mejorar el contraste/presentación de botones, sidebar y desplegables, pero no se le mostró ninguna propuesta concreta (paleta, modo oscuro, etc.) para que la apruebe. Conviene validar una propuesta visual con él antes de implementarla a fondo, en vez de rediseñar a criterio del equipo.~~ **Resuelta 16/12/2026** — el dueño eligió la paleta azulada entre las propuestas mostradas (ver `sprint-4-backlog.md`, punto 11, y `docs/01-analisis/reuniones/reunion-sprint05--2026-12-16.md`). Implementación pasa a `sprint-6-backlog.md`.
- ~~**Precio de venta a crédito distinto del precio de contado** *(mencionado por el dueño el 26/11/2026, sin pedido formal todavía — ver sección 10.1)*: en el sistema anterior existía un campo de precio de venta a crédito, distinto del precio normal. El dueño no indicó que el sistema actual deba tenerlo, pero el equipo lo anotó como algo a confirmar en una próxima reunión antes de decidir si se agrega al modelo de Producto.~~ **Resuelta 16/12/2026** — no se agrega ningún campo nuevo al modelo de Producto. El dueño confirmó que, para una venta a crédito, simplemente edita manualmente el precio de venta unitario (el mismo precio base que se carga por defecto) en el momento de cargar la venta, para darle un valor mayor. La pantalla de Nueva Venta ya permite editar ese campo — no requiere desarrollo adicional.
- ~~**Garantía ofrecida al cliente cuando el reparto automático entre lotes (sección 7.9) toca lotes con distinta `garantía_proveedor`:** sin definir todavía qué garantía se le ofrece al cliente en ese caso (¿la menor de los lotes involucrados? ¿se pide una por lote?). Surgida al cerrar el dilema de la sección 7.9, no se le consultó al dueño.~~ **Resuelta por el equipo (02/12/2026)** — ver sección 7.10.

### 7.7 Resueltas/surgidas durante la planificación técnica del Sprint 3 (22/11/2026)

*A diferencia de las secciones anteriores, estas decisiones surgieron al planificar en detalle el punto 1 del backlog del Sprint 3 (pantalla de Ventas), usando como referencia un prototipo construido por el equipo, no una entrevista con el dueño.*

- **Buscador de productos en Ventas — resuelto:** se confirma que la búsqueda es por **nombre, marca o código de producto** (los tres criterios combinados en un mismo campo de búsqueda), según el prototipo de pantalla construido por el equipo. Ver HU-40 en `historias-usuario.md`.
- **Crédito: por venta completa, no por ítem (cambio de alcance de HU-10) — decisión del equipo, NO confirmada con el dueño:** se revirtió la decisión del 23/10/2026 (sección 7.3) de manejar `tipo_pago`/`saldo_pendiente`/`fecha_pago_prevista` por Ítem de Venta. A partir de ahora, el crédito se define a nivel de toda la Venta — mismo criterio que ya usa Orden de Servicio. Motivo: evitar la asimetría entre Venta y Orden de Servicio, y porque el caso que motivó el modelo por ítem (mezclar contado y crédito dentro de una misma venta) nunca fue un pedido explícito del dueño, sino una hipótesis de validación del equipo. **Implicancia importante a comunicarle al dueño:** una venta ya no podrá mezclar productos al contado y a crédito en una misma operación; si eso ocurre en la práctica, habría que registrar dos ventas separadas. Ver el recorrido completo en `entidades-dominio.md`, sección 12, y el detalle técnico en `sprint-3-backlog.md`, punto 1.
- **Ubicación de método de pago, pago inicial y garantía en la nueva pantalla de Ventas — decisión del equipo:** método de pago se ubica en la sección de totales/confirmación (Sección D del prototipo); pago inicial y `fecha_pago_prevista` se piden en un modal que aparece al confirmar el registro de una venta a crédito; la garantía ofrecida se ubica en la sección de edición de cada ítem (Sección B del prototipo). Ver HU-39 y HU-40 en `historias-usuario.md`.
- **Componente de Ventas compartido entre Administrador y Empleado — decisión del equipo:** la pantalla de Ventas es un único componente, con comportamiento condicionado por rol (props/condicionales), en vez de dos pantallas separadas — igual criterio que ya se usa en otras partes del sistema para las restricciones de Empleado. Ver HU-40 en `historias-usuario.md`.

### 7.8 Ajuste del equipo durante la implementación del punto 1 de Sprint 3 (24/11/2026) — decisión del equipo, NO confirmada con el dueño

*Surgió al terminar de ensamblar `VentaScreen.tsx`: el equipo notó, comparando con el sistema anterior (Java) que el dueño tomó como referencia para el rediseño de esta pantalla (ver sprint-3-backlog.md, punto 1), que ese sistema no pide elegir lote de compra al vender — descuenta directo del stock total del producto. Esto puso en duda si la selección manual de lote (decisión de la sección 7.3) es realmente lo que el dueño espera, o si fue una necesidad que el equipo infirió para poder trazar la garantía por lote (ver `entidades-dominio.md`, sección 14) sin haberla confirmado explícitamente. Ver el análisis completo de este dilema, con los dos prototipos HTML construidos para discutirlo con el dueño, en `prototipos/pantalla_de_ventas_taller_automotriz.html` (con lotes, ya en uso) y `prototipos/prototipo_venta_sin_lotes.html` (alternativa sin lotes, construida para esta discusión).*

- **El dilema de fondo (lotes vs. sin lotes) queda abierto — bloqueado hasta la próxima reunión con el dueño,** igual criterio que los demás puntos bloqueados de `sprint-3-backlog.md`, sección 7.6: no se decide en base a preferencia del equipo, se le presentan ambos flujos al dueño para que elija.
- **Mientras tanto, se aplicó un ajuste intermedio de bajo riesgo, que no prejuzga ese dilema:** la selección de lote sigue existiendo (no se tocó el modelo de datos ni se quitó el selector), pero ahora el sistema **sugiere automáticamente el lote más antiguo** (ordenado por `fecha` de Compra, criterio FIFO) en vez de dejar el campo vacío esperando que el Administrador elija entre varios. Es una sugerencia, no una regla estricta: el selector sigue habilitado y el Administrador puede cambiarlo a cualquier otro lote disponible antes de confirmar el ítem.
- **Por qué se hizo este ajuste y no se esperó a la reunión:** reduce la fricción del caso más común (vender sin que el lote de origen le importe al usuario en ese momento) sin cerrar la pregunta de fondo — si el dueño confirma que el lote no le importa en absoluto, este ajuste queda obsoleto junto con el resto del mecanismo de lotes en Ventas; si confirma que sí le importa (por la garantía), este ajuste se mantiene como mejora de usabilidad sobre la selección manual ya existente.
- **Esto modifica, pero no revierte, la decisión de la sección 7.3** ("se descarta PEPS/FIFO automático"): el reparto entre varios lotes para una misma cantidad sigue siendo enteramente manual, solo cambió el valor por defecto con el que arranca el selector de un ítem nuevo. Ver el detalle técnico completo en `entidades-dominio.md`, sección 14 (actualización 24/11/2026).
- Implementado en `app/src/renderer/src/components/FormularioItemEdicion.tsx`.

### 7.9 Resuelta en la reunión de cierre de Sprint 3 (26/11/2026)

- **Dilema lotes vs. sin lotes (sección 7.8) — resuelto, ninguna de las dos alternativas originales:** se le presentaron al dueño los dos prototipos de la sección 7.8 (`pantalla_de_ventas_taller_automotriz.html`, con selección manual de lote, y `prototipo_venta_sin_lotes.html`, sin lotes) más un tercero construido sobre la marcha, `prototipo_venta_reparto_automatico_editable.html` (el sistema reparte automáticamente la cantidad vendida entre los lotes disponibles, pero el Administrador puede editar ese reparto antes de confirmar). **El dueño eligió esta tercera opción.** Esto revierte la decisión de la sección 7.3 ("se descarta PEPS/FIFO automático... el Administrador elige manualmente de qué Compra sale cada Ítem") y reemplaza el ajuste intermedio de la sección 7.8 (sugerencia del lote más antiguo, selector igual habilitado). Pendiente para Sprint 4: actualizar `entidades-dominio.md` sección 14 y HU-40 con el modelo de reparto automático editable, y **definir cómo se resuelve la garantía ofrecida al cliente** cuando el reparto automático toca varios lotes con distinta `garantía_proveedor` en un mismo ítem — esto no se le consultó puntualmente al dueño y queda como pregunta nueva, ver sección 7.6.

### 7.10 Resuelta por el equipo durante la planificación técnica del Sprint 4 (02/12/2026)

- **Garantía ofrecida al cliente cuando el reparto automático entre lotes toca lotes con distinta `garantía_proveedor` (pregunta surgida en la sección 7.9, trasladada desde 7.6) — resuelta, decisión del equipo, no requiere confirmación del dueño porque no cambia nada visible para él:** se ofrece **una sola garantía por línea de producto** (un único campo "Garantía (meses)", no una garantía distinta por cada lote afectado). No hizo falta ningún cálculo nuevo: la validación ya existente en `services/ventas.ts`, que rechaza un Ítem de Venta si su `garantiaOfrecida` supera la `garantía_proveedor` de su propio lote, ya impone en los hechos la regla "no puede superar la garantía del lote más débil entre los afectados por el reparto" — si el Administrador carga una garantía que no entra en el lote más débil tocado, el servidor rechaza la venta completa señalando el ítem/lote problemático. Ver el detalle técnico en `plan-tecnico-reparto-lotes.md`, sección 2, y la actualización de `entidades-dominio.md`, sección 14.

### 7.11 Defecto pre-existente detectado y corregido durante la implementación del punto 1 de Sprint 4 (03/12/2026) — no es una decisión de diseño nueva

- **No es una decisión de alcance ni una ambigüedad de criterio: es un defecto de implementación.** HU-06 (`historias-usuario.md`, línea ~55) ya pedía, desde que se escribió, que la garantía ofrecida al cliente no supere "la garantía restante del proveedor del lote correspondiente a la fecha de venta". Tanto la validación del servidor (`services/ventas.ts`) como la agregada en el cliente durante la implementación del reparto automático (sección 7.10 de arriba) comparaban en cambio contra el valor **crudo** de `Compra.garantía_proveedor` — la duración total que otorgó el proveedor, sin descontar el tiempo ya transcurrido desde `Compra.fecha`. Es decir, el sistema permitía ofrecer garantías mayores a las que realmente quedaban disponibles.
- Quedó en evidencia al probar el reparto automático de Sprint 4 (que combina en una misma línea lotes de fechas de compra muy distintas, haciendo mucho más visible la diferencia entre crudo y restante), pero el defecto en sí es anterior: viene desde la función original de garantía por lote (sección 14 de `entidades-dominio.md`), no es parte del reparto automático.
- Corregido: se agregó el cálculo de "garantía restante" (`app/src/shared/garantia.ts`, fórmula documentada en `entidades-dominio.md`, sección 14) y se lo usa en ambas validaciones, servidor y cliente, en vez del valor crudo.
- **Implicancia de negocio real, no solo técnica — comunicar al dueño:** mientras el defecto estuvo presente, el taller pudo haber ofrecido a clientes garantías mayores a la garantía restante real del proveedor del lote correspondiente, sin que nadie se diera cuenta. Esto es información que el dueño no tiene y que le corresponde conocer, más allá de que ya esté corregido hacia adelante — no se decide acá si corresponde revisar ventas ya cerradas, eso queda a criterio del dueño una vez informado.

### 7.12 Defecto pre-existente detectado y corregido durante la revisión del punto 9 de Sprint 4 (06/12/2026) — no es una decisión de diseño nueva

- **No es una decisión de alcance ni una ambigüedad de criterio: es un defecto de implementación, de la misma clase que el de la sección 7.11 (ahí garantía, acá autorización).** Al revisar las restricciones de rol Empleado del punto 9 (HU-36), se detectó que `POST`, `PATCH` y `DELETE /api/compras` (`routes/compras.ts`) no tenían **ningún** middleware de autenticación ni de rol, a diferencia de `GET /api/compras` (ya protegido con `requireAuth` + `requireRole('Administrador')` desde antes). Cualquiera con acceso a la API local podía registrar, editar o eliminar un lote de Compra sin iniciar sesión — no es un problema de "falta de restricción de lectura" (eso es lo que pedía HU-36 explícitamente), sino de autorización de escritura, descubierto como efecto colateral de revisar ese mismo punto.
- En la interfaz, los botones "Editar"/"Eliminar" de un lote (`StockScreen.tsx`, componente `DetalleLotes`) tampoco estaban restringidos por rol — el Empleado los veía y podía accionarlos, aunque el servidor los hubiera rechazado si hubiesen tenido autenticación.
- Corregido: `routes/compras.ts` ahora exige sesión (`router.use(requireAuth)`) y rol Administrador (`requireRole('Administrador')`) en los tres verbos de escritura. Como el cliente de compras (`api/compras.ts`) usaba el cliente HTTP sin sesión (`api`, ver `client.ts`), se le agregó soporte de token opcional a `api.post/patch/delete` (sin migrar a `apiFetch`, para no reescribir el manejo de errores por excepción ya usado en los formularios — ver nota de diseño en `client.ts`) y se actualizaron los 4 puntos de llamada: `FormularioCompra.tsx`, `FormularioProductoNuevo.tsx` (alta de producto nuevo con su primer lote), `FormularioEdicionLote.tsx` y `StockScreen.tsx`. En la interfaz, `DetalleLotes` ahora oculta Editar/Eliminar si `usuario.rol !== 'Administrador'`, mismo criterio ya usado ahí mismo para ocultar `precioCompra`.
- Validado con `curl`: sin token → 401; con token de Empleado → 403; con token de Administrador → 201. Validado también en la interfaz con ambos roles.
- **Implicancia de negocio — no hace falta comunicar nada al dueño:** a diferencia del defecto de la sección 7.11, acá no hay evidencia de que se haya explotado (exige acceso técnico a la API, no es un flujo que un Empleado hubiera encontrado por accionar la interfaz, que sí estaba visualmente disponible para él pero sin servidor habilitado detrás no llegaba a ejecutarse — igual, la interfaz desprotegida no es un detalle menor y queda corregida). Se deja igualmente registrado acá por la misma razón que la sección 7.11: trazabilidad de defectos de seguridad, se hayan explotado o no.

### 7.13 Defecto pre-existente detectado y corregido durante la revisión del punto 9 de Sprint 4 (06/12/2026) — no es una decisión de diseño nueva

- **No es una decisión de alcance ni una ambigüedad de criterio: es un defecto de implementación, de la misma clase que el de la sección 7.12 (ahí Compra, acá Producto).** Al revisar `StockScreen.tsx` tras cerrar el hallazgo de la sección 7.12, se detectó que `PATCH /api/productos/:id` (`routes/productos.ts`) tampoco tenía ningún middleware de autenticación ni de rol, a diferencia de `GET /api/productos/:id` (ya protegido con `requireAuth` desde el punto 9 de este mismo sprint). Cualquiera con acceso a la API local podía editar un producto (nombre, categoría, marca, precio base, stock mínimo) sin iniciar sesión. El resto del router (`GET /`, `/stock-bajo`, `/listado-pdf`) sigue intencionalmente sin exigir sesión — es la deuda técnica ya registrada en `sprint-2-backlog.md`, punto 5, y no se tocó.
- En la interfaz, el componente raíz de `StockScreen.tsx` (no `DetalleLotes`, que ya estaba corregido) leía solo `token` de `useAuth()` y nunca `usuario`: nunca calculó `esAdmin` y por lo tanto nunca ocultó "+ Nuevo producto" ni "Editar" (de producto) para el rol Empleado. El alta de producto nuevo (`FormularioProductoNuevo` → `comprasApi.registrar`) ya estaba protegida en el servidor desde la corrección de la sección 7.12 (va junto al primer lote, por `POST /api/compras`); lo que faltaba corregir era la edición, y ocultar ambos botones en la interfaz.
- Corregido: `routes/productos.ts` ahora exige sesión y rol Administrador (`requireAuth, requireRole('Administrador')`) en `PATCH /:id`. Como `productosApi.editar` (`api/productos.ts`) usaba el cliente sin sesión (`api`, ver `client.ts`, que ya soportaba token opcional desde la corrección de la sección 7.12), se le agregó un parámetro `token` opcional, sin migrar a `apiFetch`. Se actualizó el único punto de llamada: `FormularioEdicionProducto.tsx`. En la interfaz, el componente raíz de `StockScreen.tsx` ahora lee `usuario` de `useAuth()`, calcula `esAdmin` y oculta "+ Nuevo producto" y "Editar" (producto) para Empleado, además de condicionar por `esAdmin` los modales `FormularioProductoNuevo` y `FormularioEdicionProducto` como segunda barrera — mismo criterio ya usado en `DetalleLotes`.
- Validado con `curl`: sin token → 401; con token de Empleado → 403; con token de Administrador → 200. Validado también en la interfaz con ambos roles.
- **Implicancia de negocio — no hace falta comunicar nada al dueño:** mismo razonamiento que la sección 7.12 — exige acceso técnico a la API, no un flujo que un Empleado hubiera podido accionar desde la interfaz (que sí mostraba los botones, pero sin autorización de servidor detrás no llegaban a ejecutarse). Se deja registrado igualmente por trazabilidad de defectos de seguridad, se hayan explotado o no.

### 7.14 Defecto pre-existente detectado y corregido durante la revisión del punto 9 de Sprint 4 (06/12/2026) — no es una decisión de diseño nueva

- **No es una decisión de alcance ni una ambigüedad de criterio: es un defecto de implementación, de la misma clase que los de las secciones 7.12 y 7.13 (ahí Compra y Producto, acá Cliente/Pagos), pero con una diferencia importante en la implicancia de negocio — ver más abajo.** Se detectó que un usuario con rol Empleado podía crear clientes, editar sus datos, y cobrar pagos de ventas/órdenes de servicio a crédito. HU-36 (20/11/2026, pedido explícito del dueño, posterior a HU-09) acota al Empleado a solo lectura de la ficha de clientes; la sección 9.6 de este documento y la tabla de roles de la sección 1 son explícitas: "el Empleado no puede cargar ni modificar ningún dato, solo consultar". *Precisión sobre la cita: el comentario agregado en `routes/clientes.ts` al corregir esto dice que esto es "el propio criterio de aceptación de HU-36" — no es exacto. La frase literal está en las secciones 1 y 9.6 de este documento (que resumen el pedido del dueño), no en los criterios de aceptación de HU-36 tal como quedaron redactados en `historias-usuario.md` (que hablan de compras/ventas/precio de costo, no mencionan clientes explícitamente). El criterio sigue siendo correcto — HU-36 es inequívoca en que el Empleado es de solo consulta, sin excepciones — pero conviene corregir esa cita en el código para que apunte a la sección 9.6, no a HU-36 directamente.*
- `routes/clientes.ts` tenía `POST /` y `PUT /:id` (crear y editar cliente) sin ningún `requireRole`, solo `requireAuth` (heredado del router). El comentario original citaba HU-09 ("Como Administrador o Empleado, quiero registrar los datos de un cliente...") para justificarlo — HU-09 es anterior a HU-36 y habla de "registrar", no de "editar"; no sostenía la decisión tal como estaba. `routes/pagos.ts` tenía el mismo problema en `POST /venta/:ventaId` y `POST /orden/:ordenServicioId` (registrar un pago), y citaba una decisión supuestamente registrada en un documento (`tareas-ventas-creditopagos-deudatecnica.md`) que no existe en el proyecto — no se pudo verificar esa decisión.
- En la interfaz, `ClienteScreen.tsx` mostraba "Nuevo cliente" y "Editar" (por fila) a cualquier rol — no leía `usuario` de `useAuth()`, solo `token`. `CobroCredito.tsx` (compartido por `ClienteScreen.tsx`, `VentasScreen.tsx` e `HistorialServiciosScreen.tsx`) mostraba el botón "Cobrar" y su modal de registro sin ningún chequeo de rol tampoco.
- Corregido: `requireRole('Administrador')` agregado a los 4 endpoints de escritura mencionados (`routes/clientes.ts`, `routes/pagos.ts`); comentarios de encabezado de ambos archivos actualizados (se sacó la cita a HU-09 en el sentido en que se usaba, y la cita al documento inexistente). En la interfaz, `ClienteScreen.tsx` ahora calcula `esAdmin` y oculta "Nuevo cliente"/"Editar" para Empleado (el panel de alta/edición queda condicionado por `esAdmin` como segunda barrera); `CobroCredito.tsx` ahora hace lo mismo con el botón "Cobrar" y su modal, centralizado ahí (no en los 3 llamadores) porque los tres montan el mismo componente. El historial de pagos ya registrados, al ser de solo lectura, se mantiene visible para ambos roles en los tres casos.
- Validado con `curl`: sin token → 401; con token de Empleado → 403; con token de Administrador → 400 (body vacío de prueba; confirma que pasa la barrera de rol y llega a la validación de negocio, que es lo que corresponde revisar en otro momento, no en este hallazgo). Validado también en la interfaz con ambos roles, en las 3 pantallas donde vive `CobroCredito`.
- **Implicancia de negocio real, no solo técnica — a diferencia de las secciones 7.12 y 7.13, acá sí corresponde comunicar al dueño.** El patrón de fondo es el mismo (una regla de rol que no se aplicó a todos los endpoints de escritura), pero la vía de explotación no es la misma: en 7.12/7.13 el agujero exigía acceso técnico directo a la API (la interfaz, aunque también desprotegida en el caso de 7.13, no era necesariamente el camino por el que se llegó al defecto). Acá, en cambio, el Empleado tenía los botones "Nuevo cliente", "Editar" y "Cobrar" visibles y funcionales en la interfaz normal del sistema — el mismo flujo que usaría para atender a un cliente — y el servidor no los rechazaba. No hay forma de saber, desde el código, si esto se usó en la operación real del taller mientras el defecto estuvo presente; no se afirma que haya ocurrido, pero a diferencia de 7.12/7.13, acá no hay nada en el diseño que lo hiciera improbable. Corresponde informarle al dueño que esto fue posible hasta esta corrección, en los mismos términos que la sección 7.11.

### 7.15 Defecto pre-existente detectado y corregido durante la revisión del punto 9 de Sprint 4 (06/12/2026) — cuarto hallazgo de la misma clase, el más grave hasta ahora

- Mismo patrón que las secciones 7.12, 7.13 y 7.14: una regla de rol que no se aplicó de forma pareja a todos los endpoints de escritura de una entidad. Acá el caso es `routes/categorias.ts` y `routes/proveedores.ts` — pero más grave: estos dos routers **no exigían sesión en ninguna ruta, ni siquiera `requireAuth`**, a diferencia de los tres hallazgos anteriores, que al menos tenían autenticación y les faltaba el chequeo de rol. Cualquiera con acceso a la API, sin loguearse, podía listar, crear, editar y (en categorías) eliminar.
- HU-01.1 ("Como Administrador, quiero crear, editar y eliminar las categorías de producto...") y HU-14/HU-15 (mismo patrón para proveedores) son explícitas: la gestión de estas dos entidades es tarea exclusiva del Administrador. Ninguna HU le da al Empleado un rol en estas pantallas, ni siquiera de lectura — a diferencia de Cliente (sección 7.14), donde el Empleado sí tiene lectura legítima por HU-36.
- Sin embargo, la **lectura** (GET) de categorías y proveedores sí es necesaria para el Empleado, pero no a través de estas pantallas de gestión: `StockScreen.tsx` usa `categoriasApi.listar()` para el filtro "por categoría" del listado de productos (HU-02, explícitamente disponible para ambos roles), y tanto `StockScreen.tsx` como `FormularioItemEdicion.tsx` (al repartir lotes en una Venta) usan `proveedoresApi.listar()` para mostrar el nombre del proveedor de cada lote. Por eso la corrección distingue lectura de escritura, igual que en `clientes.ts`/`productos.ts`: el GET queda abierto a cualquier usuario autenticado, no reservado a Administrador.
- Corregido en el backend: `router.use(requireAuth)` agregado a ambos routers (no existía); `requireRole("Administrador")` agregado a `POST`/`PATCH`/`DELETE` de `categorias.ts` y a `POST`/`PATCH` de `proveedores.ts` (no tiene DELETE). El GET de ambos queda con `requireAuth` nomás, mismo criterio que `marcas.ts`, que gestiona el mismo tipo de catálogo libre y ya tenía el patrón correcto.
- Esta corrección del servidor dejó en evidencia un problema aparte en el cliente: `categoriasApi`/`proveedoresApi` (y los hooks `useCategorias`/`useProveedores` que los envuelven) nunca habían necesitado enviar token, porque el GET no lo exigía — y ni siquiera `api.get()` (en `client.ts`) tenía soporte para mandarlo. Al exigir sesión también en el GET, las ocho pantallas/componentes que consumen estos dos recursos (`StockScreen.tsx`, `CompraScreen.tsx`, `HistorialComprasScreen.tsx`, `FormularioItemEdicion.tsx`, `FormularioProductoNuevo.tsx`, `FormularioCompra.tsx`, `FormularioEdicionProducto.tsx`, `FormularioEdicionLote.tsx`, más las propias `CategoriaScreen.tsx`/`ProveedorScreen.tsx`) hubieran empezado a fallar con 401 para cualquier rol. Se agregó soporte de `token` opcional a `api.get()`, a los métodos de `categoriasApi`/`proveedoresApi` y a los hooks `useCategorias`/`useProveedores`, y se actualizaron los diez puntos de llamada para pasarlo. Este tipo de corrección (habilitar sesión en el cliente al exigirla en el servidor) ya tiene precedente en la sección 7.12 (compras).
- En la interfaz: `Sidebar.tsx` ahora oculta los ítems "Categorías" y "Proveedores" para Empleado (`soloAdmin: true`, mismo mecanismo que "Marcas"), porque a diferencia de Cliente, acá ninguna HU le da al Empleado un motivo para entrar a estas pantallas de gestión. Como segunda barrera (mismo criterio que `TiposServicioScreen.tsx`), `CategoriaScreen.tsx` y `ProveedorScreen.tsx` ahora calculan `esAdmin` y, si no lo es, muestran un mensaje en vez del contenido, sin siquiera pedir los datos (`useCategorias`/`useProveedores` reciben `token: null` cuando no es Administrador, y con eso no hacen la petición — mismo patrón que `useMarcas`/`useTiposServicio`).
- Validado con `curl`: sin token → 401 en los 4 endpoints de escritura y también en los 2 GET (antes de esta corrección, el GET daba 200 sin ningún token); con token de Empleado → GET 200, escritura 403; con token de Administrador → GET 200, escritura 400 con body de prueba vacío (validación de nombre obligatorio; un DELETE sobre una categoría en uso por productos da 400 también, por la validación de integridad referencial ya existente — no es un problema de permisos). Validado también en la interfaz con ambos roles.
- **Implicancia de negocio:** a diferencia de la sección 7.14 (Cliente/Pagos), acá no corresponde avisarle al dueño con el mismo nivel de preocupación — el riesgo real (cualquiera, sin login, pudiendo operar sobre categorías/proveedores) exigía acceso técnico directo a la API, ya que la interfaz nunca mostró estas pantallas de forma distinta al Empleado de lo normal (ambos roles las veían, pero ninguno de los dos llegaba a esto por accidente). Igual que en 7.12/7.13, es un defecto a corregir, no un incidente a reportar — pero sí vale la pena mencionarle al dueño, de forma agregada junto con 7.12/7.13, que esta clase de problema (falta de `requireAuth`/`requireRole` en algún endpoint puntual) ya apareció cuatro veces en Sprint 4 y conviene una revisión sistemática de todos los routers antes de cerrar el sprint, no solo de los que se fueron encontrando por HU puntuales.

## 8. Feedback del dueño — cierre de Sprint 1 (23/10/2026)

*Resumen trasladado de `docs/01-analisis/entrevistas/reunion-sprint01--2026-10-23.md`, con el detalle de en qué documento quedó reflejado cada punto.*

### 8.1 Interfaz

- El dueño pidió letra más grande y más clara en toda la aplicación. Queda registrado como tarea de usabilidad en `docs/03-gestion-proyecto/sprint-2-backlog.md`, sección "Feedback de usabilidad" — aplica tanto a las pantallas nuevas de Sprint 2 como, si el ajuste se hace a nivel de tokens de diseño, a las ya construidas en Sprint 1.

### 8.2 Flujo de carga en formularios

- En los formularios de alta de Producto y de Compra (Sprint 1), el dueño pidió que el cursor arranque ya posicionado en el primer campo, y que la tecla Enter mueva el foco al siguiente campo en vez de intentar enviar el formulario. Se toma como criterio general a aplicar también en los formularios nuevos de Sprint 2 (Venta, Orden de Servicio, Vehículo, Pago) — ver tarea en `sprint-2-backlog.md`.

### 8.3 Impresión de existencias (amplía HU-05)

- El dueño pidió poder filtrar qué productos se incluyen en la impresión del listado de existencias (HU-05, ya implementada en Sprint 1), ya sea por categoría puntual o mostrando solo los de stock bajo. No es una historia nueva, sino una adenda a HU-05 — ver `historias-usuario.md` y la tarea correspondiente en `sprint-2-backlog.md`.

### 8.4 Rol Empleado en Ventas — corrección (ver también sección 1)

- El dueño aclaró que la sección de Ventas debe ser simple, y que el Empleado accede a ella solo para calcular precios y así poder informar al cliente — **no para registrar la venta**, operación que queda exclusivamente a cargo del Administrador. Esto corrige el supuesto original (30/06/2026) de que el Empleado también registraba la venta completa al precio base. Impacta: la tabla de roles (sección 1), el alcance de Ventas (sección 2.4), HU-17 (corregida) y HU-17.1 (nueva) en `historias-usuario.md`, y el punto 1 (Ventas) de `sprint-2-backlog.md`.

## 9. Feedback del dueño — cierre de Sprint 2 (20/11/2026)

*Resumen trasladado de `docs/01-analisis/entrevistas/reunion-sprint02--2026-11-20.md`, recibido luego de presentarle al dueño el trabajo del Sprint 2. A diferencia del feedback de cierre del Sprint 1 (sección 8, mayormente ajustes puntuales), varios de estos puntos implican rediseñar pantallas ya construidas, no solo agregar funcionalidad — se abordan en el Sprint 3 (ver `docs/03-gestion-proyecto/sprint-3-backlog.md`).*

### 9.1 Ventas

- El dueño no encontró práctico el flujo actual de Ventas. Está acostumbrado a un sistema en Java que permite: buscar un producto directamente, ver sus datos para la venta, tener una tabla con los productos que se van a vender, y que al seleccionar una fila de esa tabla se carguen sus datos en una sección de edición aparte — con una sección separada para los datos del cliente cuando la venta es a crédito. Esto implica rediseñar la pantalla de Ventas (HU-17/HU-17.1/HU-18), no solo ajustarla. *(Precisado 22/11/2026: el equipo construyó un prototipo de esta pantalla para planificar el punto 1 del Sprint 3; de ese trabajo salieron varias decisiones adicionales — buscador por nombre/marca/código, cambio del crédito a nivel de venta completa, ubicación de método de pago/garantía — ver sección 7.7 y HU-40.)*
- **Toda venta a crédito debe llevar un pago inicial** al momento de registrarse — el taller no da crédito "puro" sin cobrar nada primero. Ver HU-39 (nueva) en `historias-usuario.md` y la pregunta abierta sobre el monto mínimo (sección 7.6).

### 9.2 Compras

- El dueño, por el mismo sistema en Java, está acostumbrado a gestionar las compras en una sección separada del catálogo de productos, con su propio historial. No le gustó tener que gestionar todo desde Control de Stock. Ver HU-38 (nueva). *(Precisado 21/11/2026: el historial va en una pantalla separada de la de registrar compras, siguiendo el mismo patrón ya usado en Ventas y Servicios — ver `sprint-3-backlog.md`, punto 2.)*

### 9.3 Visual

- El tono claro actual dificulta identificar botones, elementos del sidebar y desplegables. El dueño pidió una mejor presentación general de los componentes — sin una propuesta concreta todavía (ver pregunta abierta, sección 7.6).

### 9.4 Servicios

- Para servicios de mantenimiento, el dueño quiere poder registrar el kilometraje del vehículo y saber a qué kilometraje correspondería el próximo mantenimiento. No se definió ningún modelo de datos para esto (ver pregunta abierta, sección 7.6).

### 9.5 Productos

- El dueño pidió poder registrar la marca de un producto y gestionar las marcas disponibles. Se decide modelarla como entidad propia, con el mismo criterio que Categoría (ver `entidades-dominio.md`, sección 4.1, y HU-37/HU-37.1).

### 9.6 Rol Empleado — acotado (ver también sección 1)

*Actualizado 20/12/2026 (ver sección 12): el punto "no puede cargar ni
modificar ningún dato" ya no es absoluto — el Empleado puede crear un
cliente y un vehículo nuevos desde Órdenes de servicio, y registrar una
orden completa, a contado o a crédito. El resto de esta lista sigue
vigente sin cambios.*

- El Empleado no puede cargar ni modificar datos **salvo las excepciones de
  Órdenes de servicio detalladas en la sección 12** (alta de cliente, alta
  de vehículo, registro de orden a contado o a crédito).
- El Empleado ve el precio final de la mercadería, pero **no** el precio de compra/costo.
- El Empleado puede ver la cantidad de mercadería disponible.
- El Empleado **no** puede ver el historial de compras.
- El Empleado **no** puede ver el historial de ventas.
- En Ventas, el Empleado sigue limitado a calcular el precio final de una venta (sin cambios respecto de HU-17, ya vigente desde el Sprint 2).
- El Empleado puede ver la ficha de clientes, **puede crear un cliente nuevo**, pero **no** puede editarlo, deshabilitarlo ni cobrarle un pago a crédito — eso sigue siendo solo Administrador (sección 7.14, sin cambios).

## 10. Feedback del dueño — cierre de Sprint 3 (26/11/2026)

*Resumen trasladado de `docs/01-analisis/reuniones/reunion-sprint03--2026-11-26.md`, recibido luego de presentarle al dueño el trabajo del Sprint 3.*

### 10.1 Ventas y productos

- Al dueño le gustó más el flujo actual de la pantalla de Ventas (HU-40) que el anterior.
- Se le mostró el prototipo con reparto automático editable entre lotes y lo aprobó — ver sección 7.9 para el detalle y las implicancias pendientes.
- Pidió simplificar el flujo de edición de un producto, con menos sobrecarga visual (sin precisar todavía cómo — a definir en la planificación de Sprint 4, ver `docs/02-planificacion/planificacion-sprint04.md`).
- Mencionó que el sistema anterior tenía un precio de venta a crédito distinto del precio de contado, sin pedirlo formalmente para este sistema. **Resuelto 16/12/2026, ver sección 7.6** — no se agrega campo nuevo al modelo; se edita manualmente el precio base en el momento de la venta.
- Las funciones que más le interesa pulir son: asignación de precio de venta, precio de compra y registro de nuevas compras.

### 10.2 Servicios — kilometraje (reemplaza el modelo del Sprint 3)

El dueño precisó la regla de negocio que en el Sprint 3 había quedado sin confirmar (ver HU-41 original y sección 7.6, ahora resuelta):

- El intervalo de kilometraje para el próximo mantenimiento **varía según el vehículo**, no es un valor fijo por tipo de servicio. Los valores que suele manejar el taller son 5.000, 8.000 y 10.000 km, a modo de referencia, no como catálogo cerrado.
- **Es el dueño (Administrador) quien carga manualmente** el kilometraje del próximo servicio — el sistema no debe calcularlo automáticamente a partir de un intervalo.
- El kilometraje **solo aplica a la tarea de mantenimiento**, no a otros tipos de servicio del catálogo.
- Pidió poder buscar por chapa del vehículo o por nombre del cliente y ver el historial de servicios realizados a ese vehículo: fecha de cada visita y kilometraje con el que ingresó en cada Orden de Servicio.

**Esto reemplaza, no ajusta, el modelo implementado durante el Sprint 3** (`intervaloKm` por tipo de servicio en `tiposServicio`, cálculo automático de `proximoMantenimientoKm`): el equipo ya decidió rehacerlo para Sprint 4 siguiendo esta regla. Ver el modelo de datos actualizado en `entidades-dominio.md`, sección 10, y los criterios de aceptación en HU-41 (actualizada) y HU-42 (nueva, historial por vehículo) en `historias-usuario.md`.

Esto acota más de lo implementado hasta ahora: hasta el Sprint 2, el Empleado no podía *registrar* ventas ni compras, pero sí podía *consultar* su historial y ver precios de compra. Ver HU-36 (nueva) en `historias-usuario.md`.

## 11. Feedback del dueño — cierre de Sprint 5 (16/12/2026)

*Trasladado de `docs/01-analisis/reuniones/reunion-sprint05--2026-12-16.md`. A diferencia de las secciones 8, 9 y 10 (todas correcciones o acotaciones sobre funcionalidad ya construida), esta reunión no generó ningún pedido de cambio sobre lo ya implementado: las pantallas mostradas (comprobante de venta, comprobante de saldo, órdenes de servicio, Nueva Venta con reparto FIFO, historial de ventas, ficha de cliente, nivel de acceso del rol Empleado) fueron todas confirmadas/aprobadas sin objeciones. Lo nuevo de esta reunión son dos pedidos que **no estaban en el alcance del sistema hasta ahora** y quedan como entrada para `sprint-6-backlog.md`.*

### 11.1 Confirmaciones sin cambio de alcance

- El comprobante de venta y el comprobante de saldo de cliente fueron validados por la esposa del dueño: el diseño está acorde a lo esperado.
- El dueño confirmó el nivel de acceso actual del rol Empleado (ver sección 1 y sección 9.6, sin cambios): no ve precio de compra, usa Ventas solo como calculadora, puede ver historial de servicios, ficha de cliente (saldo y qué debe) y registrar una orden de servicio.
- Paleta de colores: ver sección 7.6 (resuelta) — eligió la paleta azulada.
- Precio de venta a crédito: ver sección 7.6 (resuelta) — no requiere cambio de modelo.

### 11.2 Pedido nuevo — seguimiento/trazabilidad de un producto

La esposa del dueño pidió poder hacer seguimiento de un producto puntual: cuándo se compró, cuándo se vendió y cuánto queda actualmente en stock. Se confirmó que el sistema **no tiene hoy una forma simple de hacer esto** — no hay búsqueda por nombre de producto en la pantalla de Ventas, y aun agregándola, el seguimiento completo implicaría cruzar manualmente Historial de Ventas, Historial de Compras y Control de Stock.

**Resuelto e implementado (verificado contra el código 23/12/2026, sin pasar antes por el dueño — es una decisión de diseño del equipo sobre cómo resolver el pedido, no una funcionalidad nueva que requiriera su confirmación).** Decisión del equipo sobre las 4 preguntas que dejaba abiertas este ítem en `sprint-6-backlog.md` (A.2):

1. **Pantalla nueva**, no extender el filtro de texto de Historial de ventas/compras: `SeguimientoProductoScreen.tsx` ("Seguimiento"), exclusiva para Administrador (mismo criterio que HU-07, que ya hablaba de ver el historial de compra y venta de un producto) y fuera del Sidebar — no es una sección de uso diario, sino una consulta puntual.
2. **Entrada:** botón "Seguir" en Control de stock (por producto), y también desde el Historial de ventas una vez elegido un producto en el nuevo filtro (ver sección 11.2.1 / B.4 del backlog) con el link "Ver seguimiento de \<producto\>". Un clic en un movimiento de la pantalla de Seguimiento abre esa venta o compra puntual en su historial respectivo.
3. **Alcance de datos:** las tarjetas resumen (stock actual, comprado, vendido, ganancia estimada) y la tabla de lotes de compra usan **todo el histórico** del producto, sin paginar — un producto no acumula un volumen de lotes que lo justifique. El listado de movimientos (compras y ventas mezcladas, más nuevo primero) sí se pagina (de a 15) y admite filtro por rango de fecha y por tipo (solo compras / solo ventas / ambos), porque ahí sí puede haber muchas operaciones a lo largo del tiempo.
4. **Relación con la búsqueda por producto en Historial de ventas (B.4):** se resolvió junto, con un único cambio en `listarVentas` (`productoId` agregado a `FiltrosListarVentas`), reutilizado tanto por el filtro del historial como por el link de entrada a Seguimiento — tal como se había previsto, para no tocar esa función dos veces.

La ganancia mostrada es estimada (precio de venta del ítem menos costo del lote de compra correspondiente, sumado por producto) y no contempla otros gastos; no se le pidió al dueño precisión contable sobre esto.

Pendiente, no bloqueante: no hay tests automatizados para `services/seguimiento.ts` (a diferencia de otros servicios de Sprint 6, como `permisosA3.test.ts`).

### 11.3 Pedido nuevo — gestión de usuarios del sistema

Decisión interna del equipo (no pedido explícito del dueño, pero sí necesidad detectada): hoy el alta de usuarios se hace manualmente (`scripts/crear-admin.mjs`) con contraseñas autogeneradas poco prácticas de comunicar. Se necesita:

- Una pantalla de gestión de usuarios, exclusiva para el rol Administrador (alta de nuevos usuarios, cambio de contraseña).
- Al ejecutarse el sistema por primera vez (sin ningún usuario todavía), debe **generarse automáticamente un usuario Administrador por defecto**, mostrando su contraseña autogenerada en un diálogo para poder copiarla antes de cerrarlo — no hay otro modo de ingresar la primera vez. El Administrador puede luego cambiar esa contraseña desde la pantalla de gestión de usuarios.

Queda como tarea nueva en `sprint-6-backlog.md` ("Agregar una pantalla para gestionar los usuarios del sistema solo para el rol admin").

## 12. Feedback del dueño — alcance del Empleado en Órdenes de servicio (20/12/2026)

*Pregunta puntual del equipo durante Sprint 6 (`sprint-6-backlog.md`, A.3),
a raíz de una ambigüedad entre HU-22/HU-27 (registro de orden y crédito) y
HU-36/sección 7.14 (el Empleado es de solo lectura en clientes).
Respuesta puntual del dueño, no una confirmación general de pantalla —
distinto del caso de HU-41 citado en 7.8.*

**Decisión:** en el flujo de Órdenes de servicio, el Empleado tiene el
mismo nivel de acceso que el Administrador para:
- Registrar una orden completa, a contado o a crédito (HU-27 pasa a
  aplicar también al Empleado, no solo al Administrador como decía su
  redacción original).
- Dar de alta un cliente nuevo.
- Dar de alta un vehículo nuevo (sin cambios: nunca estuvo restringido).

**El Empleado sigue sin poder** cobrar pagos (crédito) ni editar o
deshabilitar un cliente — en eso HU-36 y la sección 7.14 **no cambian**.

**Implicancia sobre decisiones anteriores:**
- Reabre parcialmente 7.14 y 11.1: la restricción de **crear** cliente
  deja de aplicar al Empleado; la de **editar/deshabilitar/cobrar** se
  mantiene igual que antes.
- La tabla de la sección 1 y el punto "el Empleado puede ver la ficha de
  clientes" de la sección 9.6 quedan desactualizados en cuanto a
  "solo consulta" — corresponde actualizarlos para reflejar que el
  Empleado ahora también puede **crear** un cliente, aunque siga sin
  poder editarlo, deshabilitarlo ni cobrarle.

**Implementado y verificado en código y tests** (`sprint-6-backlog.md`,
A.3, 21/12/2026): se sacó `requireRole('Administrador')` solo de
`POST /api/clientes`, dejando `PUT /:id` y `PATCH /:id/estado` sin
cambios; se habilitó "+ Cliente nuevo" para el Empleado en
`OrdenServicioScreen.tsx`; `ClienteScreen.tsx` y `CobroCredito.tsx`
conservan `esAdmin` para editar/deshabilitar y cobrar, respectivamente.
Cubierto con tests de integración HTTP en
`app/src/main/api/routes/permisosA3.test.ts` (Empleado → 201 en orden al
contado/crédito, alta de cliente y vehículo; Empleado → 403 en edición/estado
de cliente y en `POST /api/pagos/...`).