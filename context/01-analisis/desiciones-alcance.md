# Decisiones de Alcance

*Documento elaborado a partir de la entrevista realizada al dueño del taller (30/06/2026), actualizado con los hallazgos de la segunda entrevista (10/09/2026) — ver `docs/01-analisis/entrevistas/entrevista--2026-09-10.md` — con el feedback recibido al cierre del Sprint 1 (23/10/2026) — ver `docs/01-analisis/entrevistas/reunion-sprint01--2026-10-23.md` y sección 8 —, con el feedback recibido al cierre del Sprint 2 (20/11/2026) — ver `docs/01-analisis/entrevistas/reunion-sprint02--2026-11-20.md` y sección 9 — y con el feedback recibido al cierre del Sprint 3 (26/11/2026) — ver `docs/01-analisis/reuniones/reunion-sprint03--2026-11-26.md` y sección 10.*

Este documento define qué funcionalidades formarán parte del sistema en su primera versión (MVP), cuáles quedan planificadas para etapas futuras, y cuáles quedan explícitamente fuera de alcance. El objetivo es acotar el trabajo de desarrollo y evitar ambigüedades sobre qué se va a construir.

## 1. Usuarios y roles del sistema

| Rol | Descripción | Permisos |
| --- | --- | --- |
| **Dueño** | Administrador del sistema | Acceso total: ventas, descuentos, gestión de stock, clientes, proveedores, reportes, configuración |
| **Esposa del dueño** | Usa las mismas credenciales que el dueño | Mismo nivel de acceso que el dueño (no se maneja como rol separado en el MVP) |
| **Empleado (Rey)** | Vendedor / operador básico | Rol de **solo consulta** (acotado tras el feedback del 20/11/2026 — ver sección 9.6): ve precio final (no precio de compra/costo) y cantidad de mercadería, puede usar Ventas como **calculadora** a precio base, y puede ver la ficha de clientes. **No puede**: registrar/confirmar una venta (la registra el Administrador — corregido 23/10/2026, ver nota abajo), aplicar descuentos, descontar stock manualmente, cargar ni modificar ningún dato, ver el historial de compras, ver el historial de ventas, ni acceder a reportes o configuración |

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
- **Estilo visual:** el dueño pidió mejorar el contraste/presentación de botones, sidebar y desplegables, pero no se le mostró ninguna propuesta concreta (paleta, modo oscuro, etc.) para que la apruebe. Conviene validar una propuesta visual con él antes de implementarla a fondo, en vez de rediseñar a criterio del equipo.
- **Precio de venta a crédito distinto del precio de contado** *(mencionado por el dueño el 26/11/2026, sin pedido formal todavía — ver sección 10.1)*: en el sistema anterior existía un campo de precio de venta a crédito, distinto del precio normal. El dueño no indicó que el sistema actual deba tenerlo, pero el equipo lo anotó como algo a confirmar en una próxima reunión antes de decidir si se agrega al modelo de Producto.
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

- El Empleado no puede cargar ni modificar ningún dato, solo consultar.
- El Empleado ve el precio final de la mercadería, pero **no** el precio de compra/costo.
- El Empleado puede ver la cantidad de mercadería disponible.
- El Empleado **no** puede ver el historial de compras.
- El Empleado **no** puede ver el historial de ventas.
- En Ventas, el Empleado sigue limitado a calcular el precio final de una venta (sin cambios respecto de HU-17, ya vigente desde el Sprint 2).
- El Empleado puede ver la ficha de clientes.

## 10. Feedback del dueño — cierre de Sprint 3 (26/11/2026)

*Resumen trasladado de `docs/01-analisis/reuniones/reunion-sprint03--2026-11-26.md`, recibido luego de presentarle al dueño el trabajo del Sprint 3.*

### 10.1 Ventas y productos

- Al dueño le gustó más el flujo actual de la pantalla de Ventas (HU-40) que el anterior.
- Se le mostró el prototipo con reparto automático editable entre lotes y lo aprobó — ver sección 7.9 para el detalle y las implicancias pendientes.
- Pidió simplificar el flujo de edición de un producto, con menos sobrecarga visual (sin precisar todavía cómo — a definir en la planificación de Sprint 4, ver `docs/02-planificacion/planificacion-sprint04.md`).
- Mencionó que el sistema anterior tenía un precio de venta a crédito distinto del precio de contado, sin pedirlo formalmente para este sistema — queda como pregunta abierta (sección 7.6).
- Las funciones que más le interesa pulir son: asignación de precio de venta, precio de compra y registro de nuevas compras.

### 10.2 Servicios — kilometraje (reemplaza el modelo del Sprint 3)

El dueño precisó la regla de negocio que en el Sprint 3 había quedado sin confirmar (ver HU-41 original y sección 7.6, ahora resuelta):

- El intervalo de kilometraje para el próximo mantenimiento **varía según el vehículo**, no es un valor fijo por tipo de servicio. Los valores que suele manejar el taller son 5.000, 8.000 y 10.000 km, a modo de referencia, no como catálogo cerrado.
- **Es el dueño (Administrador) quien carga manualmente** el kilometraje del próximo servicio — el sistema no debe calcularlo automáticamente a partir de un intervalo.
- El kilometraje **solo aplica a la tarea de mantenimiento**, no a otros tipos de servicio del catálogo.
- Pidió poder buscar por chapa del vehículo o por nombre del cliente y ver el historial de servicios realizados a ese vehículo: fecha de cada visita y kilometraje con el que ingresó en cada Orden de Servicio.

**Esto reemplaza, no ajusta, el modelo implementado durante el Sprint 3** (`intervaloKm` por tipo de servicio en `tiposServicio`, cálculo automático de `proximoMantenimientoKm`): el equipo ya decidió rehacerlo para Sprint 4 siguiendo esta regla. Ver el modelo de datos actualizado en `entidades-dominio.md`, sección 10, y los criterios de aceptación en HU-41 (actualizada) y HU-42 (nueva, historial por vehículo) en `historias-usuario.md`.

Esto acota más de lo implementado hasta ahora: hasta el Sprint 2, el Empleado no podía *registrar* ventas ni compras, pero sí podía *consultar* su historial y ver precios de compra. Ver HU-36 (nueva) en `historias-usuario.md`.