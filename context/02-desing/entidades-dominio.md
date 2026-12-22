# Entidades del Dominio

*Elaborado a partir de `docs/01-analisis/entrevistas/entrevista--2026-06-30.md`, `desiciones-alcance.md` e `historias-usuario.md`. Actualizado con los hallazgos de `entrevista--2026-09-10.md` (ver secciones 9, 9.1 y 12.1).*

*Actualizado el 20/11/2026, al cierre del Sprint 2, en una revisión de consistencia entre esta documentación y el código real: durante la implementación se tomaron decisiones de diseño que no se habían trasladado acá. Se agregó el catálogo **Tipo de Servicio** (sección 9.2, nueva) y su referencia desde Servicio (sección 9.1); se agregaron los campos `método_pago` de Venta (sección 7) y `precio_base` de Ítem de Venta (sección 7.1), ambos ya presentes en el esquema desde el 24/10/2026; y se completaron las reglas de negocio de Vehículo (sección 8) que ya estaban implementadas y en `sprint-2-backlog.md`, pero no en este documento de dominio.*

*Actualizado nuevamente el mismo día (20/11/2026), tras presentarle al dueño el trabajo del Sprint 2 — ver `docs/01-analisis/entrevistas/reunion-sprint02--2026-11-20.md` y `desiciones-alcance.md`, sección 9: se agregó la entidad **Marca** (sección 4.1, nueva) y su relación con Producto. El pedido de registrar kilometraje de vehículo y aviso de próximo mantenimiento (sección 9.4 de `desiciones-alcance.md`) queda **deliberadamente sin modelar todavía** — ver sección 10 — porque faltan definiciones de negocio básicas (dónde se registra el kilometraje, cómo se calcula el intervalo) que conviene no inventar sin confirmar con el dueño o el equipo.*

Este documento identifica las entidades principales del sistema, sus atributos y sus relaciones, como base para el diseño de la base de datos y del modelo de clases.

## 1. Usuario

Representa a quien opera el sistema (dueño, esposa o empleado).

| Atributo | Descripción |
|---|---|
| id | Identificador único |
| nombre | Nombre del usuario |
| usuario/login | Credencial de acceso |
| contraseña | Credencial de acceso (hasheada) |
| rol | `Administrador` \| `Empleado` |

**Relaciones:**
- Un Usuario **registra** muchas Ventas.
- Un Usuario **registra** muchas Órdenes de Servicio.

*Nota: la esposa no es una entidad/rol separado — usa el mismo registro de Usuario que el dueño (rol Administrador), según lo definido en `desiciones-alcance.md`.*

*Nota (23/10/2026): el campo `usuario_id` de Venta no distingue roles a nivel de modelo, pero la regla de negocio (ver `desiciones-alcance.md`, sección 1 y 8.4) es que solo un Usuario con rol Administrador puede registrar una Venta; un Empleado solo puede calcular el total sin persistirlo — ver HU-17/HU-17.1 en `historias-usuario.md`. Esta restricción se valida en la capa de servicio/API, no en el modelo de datos.*

## 2. Cliente

| Atributo | Descripción |
|---|---|
| id | Identificador único |
| nombre | Nombre completo |
| cédula | Documento de identidad |
| celular | Teléfono de contacto |
| RUC | Opcional, para factura electrónica |
| activo | Booleano, por defecto `true`. Ver nota de baja lógica más abajo |
| saldo_pendiente | Calculado: suma de `saldo_pendiente` de todos sus Ítems de Venta a crédito, más el saldo pendiente de sus Órdenes de Servicio a crédito (monto_total − Pagos asociados) |

**Relaciones:**
- Un Cliente **compra** Productos a través de Ventas (la Venta es la transacción; el Cliente no "realiza" la venta, sino que es el comprador en ella).
- Un Cliente **solicita** muchas Órdenes de Servicio.
- Un Cliente puede tener muchos Vehículos asociados (ver entidad Vehículo).

*Nota: un cliente "casual" (sin registrar) puede realizar una Venta sin estar asociado a esta entidad, salvo que la operación sea a crédito (ver HU-10), donde el registro es obligatorio.*

*Nota — baja lógica (`activo`, agregada durante la implementación del Sprint 1, sin HU propia): un Cliente nunca se borra físicamente, porque eso rompería el historial de Ventas y Órdenes de Servicio que lo referencian. En cambio, se marca como `activo = false` ("deshabilitado"): deja de aparecer en los listados normales, pero conserva su historial completo y puede volver a habilitarse. Deshabilitar/habilitar queda restringido al rol Administrador (ver `src/main/api/routes/clientes.ts`). Este campo no estaba contemplado en el análisis original (`historias-usuario.md`/`desiciones-alcance.md`) — conviene sumarle una historia de usuario explícita si todavía no la tiene, para dejar registrada la regla de negocio en vez de que solo viva en el código.*

*Nota — permisos de escritura (corregida 06/12/2026, ver `desiciones-alcance.md`, sección 7.14): el resto del CRUD de Cliente (crear, editar) también queda reservado a Administrador, igual que deshabilitar/habilitar — **no** disponible para ambos roles como decía esta misma nota hasta esta corrección. HU-09 ("Como Administrador o Empleado, quiero registrar los datos de un cliente...") es anterior a HU-36 (20/11/2026), que acota al Empleado a solo lectura de la ficha de clientes; esa redacción de HU-09 quedó desactualizada por HU-36 y convendría ajustarla en `historias-usuario.md` para que no siga sugiriendo que el Empleado puede registrar clientes. El Empleado conserva acceso de solo lectura (listar, ver, saldo, saldo en PDF, créditos vencidos) — eso no cambió.*

## 3. Proveedor

| Atributo | Descripción |
|---|---|
| id | Identificador único |
| nombre | Nombre / razón social |
| contacto | Teléfono u otro dato de contacto |

**Relaciones:**
- Un Proveedor **provee** muchos Productos, y un Producto puede tener muchos Proveedores → relación **muchos-a-muchos**, resuelta mediante la entidad **Compra**.

*Nota — permisos (corregida 06/12/2026, ver `desiciones-alcance.md`, sección 7.15): gestionar Proveedores (crear, editar) es tarea exclusiva del Administrador, como piden HU-14/HU-15. El Empleado no tiene acceso a la pantalla de gestión, pero sí consulta el nombre del proveedor de un lote desde Stock y desde Ventas — esa lectura (`GET /api/proveedores`) sigue habilitada para ambos roles.*

## 4. Categoría

Se modela como entidad propia (y no como texto libre dentro de Producto) pensando en que el taller podría ampliar su rubro a futuro (por ejemplo, vender accesorios u otros productos no contemplados hoy). Tener la categoría como entidad permite agregar/renombrar categorías sin tocar el modelo de Producto.

*Actualizado 12/10/2026: el Administrador gestiona las categorías libremente (creación, edición, eliminación) — no se trabaja con una lista fija predefinida por el sistema. El objetivo principal es habilitar el filtrado de productos por categoría (ver `historias-usuario.md`, HU-01.1 y HU-02).*

| Atributo | Descripción |
|---|---|
| id | Identificador único |
| nombre | Nombre de la categoría (neumático, lubricante, batería, filtro, etc.) |

**Relaciones:**
- Una Categoría **clasifica** muchos Productos.

*Nota — permisos (corregida 06/12/2026, ver `desiciones-alcance.md`, sección 7.15): gestionar categorías (crear, editar, eliminar) es tarea exclusiva del Administrador, tal como dice HU-01.1 arriba — el Empleado no tiene acceso a la pantalla de gestión. El Empleado sí consulta el listado de categorías para el filtro "por categoría" en Stock (HU-02) — esa lectura (`GET /api/categorias`) sigue habilitada para ambos roles.*

## 4.1 Marca

*Entidad agregada el 20/11/2026, a partir del feedback del dueño al cierre del Sprint 2 (ver `desiciones-alcance.md`, sección 9.5). Se modela con el mismo criterio que Categoría: entidad propia, no texto libre dentro de Producto, para poder gestionar/filtrar por marca sin tocar el modelo de Producto después, y para evitar que la misma marca quede escrita de formas distintas en productos distintos.*

| Atributo | Descripción |
|---|---|
| id | Identificador único |
| nombre | Nombre de la marca |

**Relaciones:**
- Una Marca **clasifica** muchos Productos.

*Nota — pendiente de confirmar con el dueño: si `marca_id` en Producto es obligatorio (todo producto debe tener una marca) u opcional (hay productos sin marca relevante) — ver `desiciones-alcance.md`, sección 7.6. Se modela acá como **opcional** hasta tener esa confirmación, a diferencia de `categoria_id`, que sí es obligatorio.*

## 5. Producto

| Atributo | Descripción |
|---|---|
| id | Identificador único |
| nombre | Nombre del producto |
| categoría_id | Categoría a la que pertenece (ver entidad Categoría) |
| marca_id | Marca a la que pertenece (ver entidad Marca, sección 4.1). Opcional — ver nota ahí. Agregado el 20/11/2026 |
| precio_base | Precio de venta estándar |
| stock | Cantidad disponible total. Corresponde a la suma de `cantidad_disponible` de todas las Compras (lotes) de este Producto — ver sección 14. **Denormalización deliberada** (igual que `producto_id` en Ítem de Venta, sección 14): se mantiene como columna propia por conveniencia de consulta rápida (HU-03, HU-04), en vez de calcularse con un `SUM` en cada lectura. La capa de lógica de negocio debe mantenerlo sincronizado en cada Compra y cada Venta — ver también el comentario en `schema.ts` |
| stock_mínimo | Umbral opcional por producto, para la notificación de stock bajo. Incorporado al MVP el 12/10/2026 — ver `historias-usuario.md`, HU-08 |

**Relaciones:**
- Un Producto **pertenece** a una Categoría.
- Un Producto **pertenece** (opcionalmente) a una Marca.
- Un Producto es **comprado** a través de muchas Compras (lotes), a distintos Proveedores.
- Un Producto es **vendido** a través de muchos ítems de Venta.

*Nota (06/12/2026 — corrección de seguridad, ver `desiciones-alcance.md`, sección 7.13): editar un Producto es una acción exclusiva de Usuario con rol Administrador, igual que la regla ya documentada para Compra en la sección 6. Antes de esta fecha, esa restricción no existía ni en el servidor ni en la interfaz — defecto corregido, no era la regla de negocio prevista. El alta de un Producto nuevo ya estaba protegida (ocurre junto a su primer lote, vía `POST /api/compras` — ver sección 6); lo que faltaba corregir era la edición.*

## 6. Compra

Registra la adquisición de uno o más unidades de un Producto a un Proveedor, en una fecha determinada. Funciona como un **lote de stock**: cada Compra mantiene su propia cantidad disponible, de forma que sea posible saber, al momento de una venta, de qué lote específico proviene la unidad vendida, y por lo tanto qué garantía de proveedor le corresponde (ver corrección detallada en la sección 14).

| Atributo | Descripción |
|---|---|
| id | Identificador único |
| producto_id | Producto comprado |
| proveedor_id | Proveedor al que se le compró |
| fecha | Fecha de la compra |
| cantidad | Cantidad de unidades compradas originalmente en este lote |
| cantidad_disponible | Unidades de este lote que aún no fueron vendidas (se descuenta con cada venta que provenga de este lote) |
| precio_compra | Precio pagado al proveedor (unitario) |
| garantía_proveedor | Duración de la garantía ofrecida por el proveedor para las unidades de este lote, **en meses** (relevante sobre todo en baterías). Opcional: queda vacío en productos sin garantía aplicable (ej. un filtro) |
| factura | Referencia a la factura de compra |

**Relaciones:**
- Una Compra **pertenece** a un Producto.
- Una Compra **pertenece** a un Proveedor.
- Una Compra (como lote de origen) es referenciada por muchos **Ítems de Venta**.

*Nota (06/12/2026 — corrección de seguridad, ver `desiciones-alcance.md`, sección 7.12): registrar, editar o eliminar un lote de Compra es una acción exclusiva de Usuario con rol Administrador, igual que la regla ya documentada para Venta en la sección 1. Antes de esta fecha, esa restricción solo existía para la lectura del historial (`GET /api/compras`); la escritura no la exigía en el servidor ni en la interfaz — defecto corregido, no era la regla de negocio prevista.*

## 7. Venta

Registra la venta de uno o más Productos a un Cliente (o cliente casual). El tipo de pago (contado/crédito) vive acá, a nivel de la Venta completa — **no por Ítem**, mismo criterio que usa Orden de Servicio (sección 9). *Nota histórica: entre el 23/10/2026 y el 22/11/2026 este documento tuvo el tipo de pago a nivel de Ítem de Venta (ver el recorrido completo, ya superado, en la sección 12); se revirtió a nivel de Venta completa — ver sección 12 para el detalle de por qué.*

| Atributo | Descripción |
|---|---|
| id | Identificador único |
| cliente_id | Cliente asociado (opcional si es venta casual y ningún ítem es a crédito) |
| usuario_id | Usuario que registró la venta |
| fecha | Fecha de la operación |
| monto_total | Suma de los ítems vendidos |
| tipo_comprobante | Factura común \| Factura electrónica (futuro) |
| método_pago | Efectivo \| Tarjeta \| Transferencia \| QR (HU-19). Columna agregada durante la implementación del Sprint 2 (24/10/2026), sin reflejarse antes en este documento. Vive a nivel de Venta completa, no por Ítem, porque así lo pide la HU; para una venta a crédito es el método "de referencia" de la operación, y el método real de cada cuota se registra aparte en `Pago.método_pago` al cobrarla |
| tipo_pago | Contado \| Crédito (HU-10). **Agregado 22/11/2026**, movido desde Ítem de Venta (ver nota ahí): el crédito se decidió a nivel de la venta completa, no por ítem — mismo criterio que ya usa Orden de Servicio (sección 9, `tipo_pago`). Una venta no puede tener ítems mixtos contado/crédito |
| fecha_pago_prevista | Fecha sugerida (editable) para la próxima cuota, solo si `tipo_pago = 'Crédito'` (HU-10.2). **Agregado 22/11/2026**, movido desde Ítem de Venta por el mismo motivo que `tipo_pago` |
| saldo_pendiente | No se guarda como columna fija: se calcula en la capa de lógica de negocio a partir de (`monto_total` − suma de `Pago.monto` asociados a esta Venta), solo si `tipo_pago = 'Crédito'`. **Agregado 22/11/2026**, movido desde Ítem de Venta |

**Relaciones:**
- Una Venta **pertenece** a (opcionalmente) un Cliente.
- Una Venta **es registrada por** un Usuario.
- Una Venta tiene muchos **Ítems de Venta**.
- Una Venta (cuando es a crédito) tiene muchos **Pagos**. **Agregado 22/11/2026**: antes era el Ítem de Venta el que tenía esta relación — ver nota de cambio en sección 12 y en sección 7.1.

### 7.1 Ítem de Venta

Detalle de cada producto dentro de una Venta (una Venta puede incluir varios Productos). El tipo de pago **no se define acá**: vive a nivel de toda la Venta (sección 7) — ver nota de cambio en sección 12. **Siempre referencia el lote de Compra específico del cual se descontó stock**, ya que el propio mecanismo de descuento de stock lo requiere (ver corrección detallada en sección 14) — no es una decisión opcional de negocio, sino una consecuencia de cómo se modela el stock.

| Atributo | Descripción |
|---|---|
| id | Identificador único |
| venta_id | Venta a la que pertenece |
| producto_id | Producto vendido. Se mantiene como campo propio (aunque sea derivable a través de `compra_id`) por conveniencia de consulta — ver nota de diseño en sección 14. |
| compra_id | Lote de Compra específico del cual se descontó esta unidad. **Obligatorio**: dado que `Producto.stock` es la suma de `Compra.cantidad_disponible` (ver sección 5), toda venta debe descontar de algún lote puntual; no puede existir una unidad vendida "sin lote de origen". Debe corresponder al mismo `producto_id` del ítem. |
| cantidad | Unidades vendidas |
| precio_base | Snapshot del `precio_base` del Producto vigente al momento de la venta. Columna agregada durante la implementación del Sprint 2 (24/10/2026), sin reflejarse antes en este documento. Necesaria porque `Producto.precio_base` puede editarse después, y el dueño no pidió un histórico de cambios de precio (ver `desiciones-alcance.md`, sección 7.1) — sin este snapshot, la trazabilidad de precio base vs. precio final que exige HU-18 se perdería en cuanto alguien edite el producto. |
| precio_unitario | Precio aplicado (puede diferir del precio_base si hubo descuento — ver HU-18) |
| garantía_ofrecida | Garantía otorgada al cliente para ese producto en esa venta. No debe superar la `garantía_proveedor` del lote referenciado en `compra_id` — ver HU-06. Si ese lote no tiene garantía de proveedor cargada (producto sin garantía aplicable), este campo queda a criterio del Administrador. |

*Nota — campos removidos (22/11/2026): este detalle tuvo, entre el 23/10/2026 y el 22/11/2026, sus propios `tipo_pago`, `saldo_pendiente` y `fecha_pago_prevista` a nivel de ítem individual. Se revirtió esa decisión y esos tres campos ahora viven únicamente en Venta (sección 7) — ver el porqué en la sección 12.*

**Relaciones:**
- Un Ítem de Venta **pertenece** a una Venta.
- Un Ítem de Venta **referencia** un Producto.
- Un Ítem de Venta **referencia** una Compra (obligatorio: el lote específico de origen de la unidad vendida).

*Nota — reparto entre lotes (actualizada 23/10/2026, ver resolución en sección 14): si la cantidad solicitada de un Producto en una Venta supera la `cantidad_disponible` de un solo lote, hacen falta **más de un Ítem de Venta** para ese mismo Producto dentro de la misma Venta, uno por cada lote del cual efectivamente se descontó stock, cada uno con su propio `compra_id` y la porción de `cantidad` correspondiente a ese lote. Se resolvió que esto **no es automático**: el equipo decidió selección manual de lote (no PEPS/FIFO), así que es el Administrador quien arma, ítem por ítem, de qué Compra sale cada porción — viendo en pantalla las Compras disponibles con su `cantidad_disponible` y `garantía_proveedor`. Actualización 24/11/2026: la elección sigue siendo manual, pero el lote más antiguo ahora se preselecciona como sugerencia (FIFO no estricto) — ver detalle en sección 14.*

## 7.2 Pago

Registra cada abono/cuota que un cliente realiza para saldar una deuda, ya sea de una Venta o de una Orden de Servicio. Es la pieza que faltaba para poder registrar pagos parciales en el tiempo.

| Atributo | Descripción |
|---|---|
| id | Identificador único |
| venta_id | Venta que se está pagando (nulo si el pago corresponde a una Orden de Servicio). **Modificado 22/11/2026**: antes era `item_venta_id` (referenciaba el Ítem de Venta puntual); ahora referencia la Venta completa, acompañando el cambio de `tipo_pago` a nivel de Venta — ver sección 12 |
| orden_servicio_id | Orden de Servicio que se está pagando (nulo si el pago corresponde a una Venta) |
| monto | Monto abonado en este pago |
| fecha | Fecha del pago |
| método_pago | Efectivo, tarjeta, transferencia, QR |

**Relaciones:**
- Un Pago **pertenece** a (excluyentemente) una Venta **o** una Orden de Servicio, nunca ambos ni ninguno.

**Resuelto por el equipo (25/10/2026) — Pago automático en ventas al contado:** una Venta al contado genera automáticamente, dentro de la misma transacción de `registrarVenta`, un Pago por su monto total completo (ver `services/ventas.ts`). Motivo: con un único mecanismo, `saldo_pendiente` (= monto_total − suma de Pagos) se calcula exactamente igual para Contado y Crédito, sin que `services/pagos.ts` ni ninguna pantalla posterior (Fase 6, saldo de cliente) tenga que distinguir el `tipo_pago` como caso especial. La contrapartida (un Pago "de sistema" por cada venta al contado, no uno que el cliente entregó en mano en ese momento como abono) se consideró aceptable frente a la simplicidad de tener una sola fórmula de saldo. *(Nota 22/11/2026: esta regla originalmente se aplicaba por Ítem de Venta; con el cambio de alcance de HU-10 pasa a aplicarse a la Venta completa — ver sección 12.)*

## 8. Vehículo

Representa el vehículo sobre el cual se realiza un Servicio. Se modela como entidad propia (y no solo como campos sueltos) porque un mismo Cliente puede traer distintos vehículos, y conviene poder consultar el historial por vehículo (ver HU-26).

| Atributo | Descripción |
|---|---|
| id | Identificador único |
| cliente_id | Dueño del vehículo (opcional si es cliente casual) |
| marca | Marca del vehículo |
| chapa | Número de chapa/matrícula |
| color | Color del vehículo |

**Relaciones:**
- Un Vehículo **pertenece** a (opcionalmente) un Cliente.
- Un Vehículo tiene muchas Órdenes de Servicio asociadas.

*Nota — reglas agregadas durante la implementación del Sprint 2 (18/11/2026), sin reflejarse antes en este documento (sí estaban en `sprint-2-backlog.md`, pero no en el modelo de dominio):*
- *Normalización de `chapa`: se guarda en mayúsculas y sin espacios (ej. "abc 123" → "ABC123"), para que la misma chapa escrita de distintas formas no genere registros duplicados.*
- *Un vehículo exige al menos `marca` o `chapa` cargada (no puede quedar sin ningún dato de identificación).*
- *La misma `chapa` no puede repetirse para un mismo Cliente (o entre los vehículos de cliente casual, si `cliente_id` es nulo), pero sí puede existir bajo distintos clientes: un vehículo puede cambiar de dueño.*
- *Asignación de dueño (`asignarDuenoVehiculo`): vincular un Cliente registrado a un vehículo que no tenía dueño (por ejemplo, uno cargado como de cliente casual) lo puede hacer cualquier rol. Cambiar o quitar el dueño de un vehículo que ya tenía uno asignado es una acción exclusiva del Administrador, validada en el servicio, no solo en la interfaz.*

## 9. Orden de Servicio

Representa la **visita** del cliente al taller. Agrupa los datos que son comunes a todo lo que se hace en esa visita (cliente, vehículo, fecha, quién atendió), evitando repetirlos en cada servicio individual.

| Atributo | Descripción |
|---|---|
| id | Identificador único |
| vehículo_id | Vehículo atendido en la visita |
| cliente_id | Cliente que solicitó la visita |
| usuario_id | Usuario que registró la visita |
| fecha | Fecha de la visita |
| tipo_pago | Contado \| Crédito (aplica al total de la visita, no a cada Servicio individual — ver nota) |
| monto_total | Suma de los montos de los Servicios incluidos |
| saldo_pendiente | Calculado: monto_total − suma de Pagos asociados a esta Orden. Si tipo_pago es Contado, siempre es 0. |
| fecha_pago_prevista | Fecha en la que el cliente debería venir a pagar (toda o la próxima cuota) cuando tipo_pago es Crédito. Nulo si es Contado. Ver nota de diseño en sección 12.1 |
| tipo_comprobante | Factura común \| Factura electrónica (futuro) |

**Relaciones:**
- Una Orden de Servicio **pertenece** a un Vehículo.
- Una Orden de Servicio **pertenece** a un Cliente.
- Una Orden de Servicio **es registrada por** un Usuario.
- Una Orden de Servicio tiene uno o muchos **Servicios** (detalle).
- Una Orden de Servicio (cuando es a crédito) tiene muchos **Pagos**.

*Nota: en la Orden de Servicio el crédito es sobre el total de la visita, no por Servicio individual — mismo criterio que, desde el 22/11/2026, también usa Venta (ver sección 12). Esto es coherente con cómo el dueño maneja el crédito en la práctica: no se mencionó en la entrevista que quiera cobrar una tarea al contado y otra a crédito dentro de la misma visita, sino que el acuerdo de "fiar" se hace sobre el trabajo completo. Si esa necesidad surgiera más adelante (cobrar un Servicio individual al contado y otro a crédito dentro de la misma Orden), haría falta mover `tipo_pago` de la Orden al Servicio de detalle — el mismo tipo de ajuste que, para Venta, se probó y luego se revirtió (ver sección 12).*

*Nota — eliminación de `garantía_dias` (actualizado tras entrevista 10/09/2026): el modelo original incluía un campo `garantía_dias` opcional sobre el trabajo completo de la visita. La entrevista del 10/09/2026 aclaró explícitamente que **no es necesario registrar la garantía de los servicios ofrecidos**: cuando se termina una orden, se prueba el vehículo con el cliente en el momento, y los pocos casos de reclamo posterior los gestiona el dueño directamente, sin que el sistema necesite llevar un control formal de vigencia de garantía. Por eso se quita el campo del modelo. Lo que sí se mantiene (y es lo que el dueño pidió explícitamente) es el **historial de servicios aplicados al vehículo** — ver sección 9.1 y HU-26 — para poder consultar qué se hizo y cuándo, sin necesidad de una garantía formal asociada.*

## 9.1 Servicio (detalle)

Representa **cada tarea individual** realizada dentro de una Orden de Servicio (alineación, balanceo, montaje, gomería, etc.). Solo contiene lo que puede variar entre tareas de una misma visita; todo lo demás vive en la Orden.

| Atributo | Descripción |
|---|---|
| id | Identificador único |
| orden_id | Orden de Servicio a la que pertenece |
| tipo_servicio | Nombre del tipo al momento de la orden (snapshot de texto, ver nota de catálogo más abajo) |
| tipo_servicio_id | Referencia al catálogo **Tipo de Servicio** (sección 9.2). Nulo en órdenes anteriores a la incorporación del catálogo, que conservan solo el texto de `tipo_servicio` |
| cantidad_ruedas | Cantidad de ruedas trabajadas, solo si el Tipo de Servicio elegido lo requiere (ver sección 9.2). Nulo en los demás casos |
| monto_base | Snapshot del precio de referencia del Tipo de Servicio al momento de esta orden (ya multiplicado por `cantidad_ruedas` si corresponde). Nulo si el tipo no tenía precio fijo cargado |
| monto | Costo realmente cobrado por esta tarea puntual (puede diferir de `monto_base` — ver regla de descuento en sección 9.2) |
| detalle | Texto libre opcional para precisar la parte/alcance afectado cuando aplica (ej. "4 ruedas" en alineación o balanceo). No todos los tipos de servicio lo usan — ver nota |

**Relaciones:**
- Un Servicio **pertenece** a una Orden de Servicio.
- Un Servicio **referencia** (opcionalmente, ver nota de catálogo) un Tipo de Servicio.

*Nota — campo `detalle` (agregado tras entrevista 10/09/2026): el dueño pidió poder ver, además del tipo y monto, "las partes afectadas" de un servicio — mencionó como ejemplo saber la cantidad de ruedas trabajadas en una alineación o balanceo. No se precisó en la entrevista si esto aplica a todos los tipos de servicio o solo a algunos (ej. no tendría sentido en un "cambio de aceite"), por lo que se modela como un campo de **texto libre opcional**, sin estructura fija ni validación por tipo de servicio. Esto es una interpretación provisional del equipo, no una confirmación cerrada del dueño — queda pendiente de validar en una próxima reunión, mostrándole concretamente cómo se vería este campo al cargar una alineación o un balanceo, y confirmar si conviene un campo estructurado (ej. cantidad numérica) en vez de texto libre. *(Nota al cierre del Sprint 2, 20/11/2026: para el caso concreto de "cantidad de ruedas" que motivó esta nota, el campo estructurado ya se implementó — ver `cantidad_ruedas` arriba y sección 9.2 — así que esta pregunta queda acotada a si hace falta estructura para otros tipos de servicio además de ruedas, no para este caso puntual.)*

*Nota — garantía (actualizada tras entrevista 10/09/2026): la garantía sobre servicios se retiró del modelo por completo (ver nota en sección 9), no solo de este detalle.*

*Nota: con este modelo, si en una visita se hacen 2 servicios (ej. alineación + balanceo), el vehículo, cliente, fecha y usuario se cargan **una sola vez** en la Orden, y solo se agregan 2 filas de Servicio con su tipo, monto y detalle — sin repetir el resto de los datos. Esto resuelve directamente la redundancia que se había detectado con el modelo anterior (un único registro de Servicio con todos los campos repetidos por cada tarea).*

## 9.2 Tipo de Servicio (catálogo)

*Entidad agregada a este documento el 20/11/2026, en una revisión de consistencia al cierre del Sprint 2: el equipo la implementó durante el sprint (resolver cada Servicio de una Orden contra un catálogo, en vez de contra texto libre) sin que quedara documentada como decisión de diseño en su momento — no corresponde a un pedido explícito del dueño en ninguna entrevista.*

Catálogo de los tipos de servicio que ofrece el taller (alineación, balanceo, montaje, gomería, mantenimiento, etc.), con un precio de referencia opcional. Resuelve dos necesidades que fueron apareciendo al construir Órdenes de Servicio: no tener que escribir a mano el monto de cada tarea habitual, y poder distinguir cuándo el monto cobrado es el de referencia o un descuento aplicado a criterio del Administrador (mismo problema que ya resolvía HU-18 para Ventas, pero sin una historia de usuario propia hasta ahora — ver HU-22.2 en `historias-usuario.md`).

| Atributo | Descripción |
|---|---|
| id | Identificador único |
| nombre | Nombre del tipo de servicio (único) |
| monto_base | Precio de referencia, opcional. Si `requiere_ruedas` es verdadero, es el precio **por rueda**; si no, es el precio del servicio completo. Nulo = sin precio fijo (se escribe a mano en cada orden) |
| requiere_ruedas | Si es verdadero, al cargar este tipo en un Servicio de una Orden es obligatorio indicar `cantidad_ruedas` (ej. alineación, balanceo). Si es falso, no se pide (ej. mantenimiento) |
| activo | Booleano, por defecto `true`. Igual que Categoría y Cliente, un Tipo de Servicio **nunca se borra** (para no romper las Órdenes que ya lo usaron): se deshabilita y deja de poder elegirse en órdenes nuevas |
| ~~intervaloKm~~ | **Eliminado del esquema en Sprint 4 (ver sección 10).** Se había agregado durante el Sprint 3 para calcular el próximo mantenimiento automáticamente; el dueño precisó que el intervalo varía por vehículo, no por tipo de servicio, y que él lo carga en cada orden. No queda columna ni referencia en el código actual. |

**Relaciones:**
- Un Tipo de Servicio **clasifica** muchos Servicios (detalle de Orden de Servicio, sección 9.1).

**Regla de negocio — descuento sobre el precio de referencia:** si un Tipo de Servicio tiene `monto_base` cargado y el monto que se quiere cobrar en un Servicio difiere de ese precio de referencia (multiplicado por `cantidad_ruedas` si corresponde), el sistema solo permite guardarlo si quien registra la Orden tiene rol Administrador — el mismo criterio que HU-18 aplica a Ventas, validado en el servicio (`services/ordenesServicio.ts`), no solo en la interfaz. Si el tipo no tiene `monto_base` cargado, el monto queda libre para cualquier rol, igual que un servicio sin precio fijo.

**Nota — permisos de lectura:** cualquier usuario (Administrador o Empleado) puede listar y elegir los tipos de servicio activos, para poder cargarlos en una Orden; ver (y gestionar) los tipos deshabilitados es solo del Administrador.

## 10. Puntos a resolver en el diseño (no cerrados por el análisis)

- **Garantía como entidad propia vs. campos embebidos:** por ahora se modeló la garantía como atributos dentro de Compra (garantía del proveedor) e Ítem de Venta (garantía ofrecida por producto). Si la lógica de cálculo de garantía se vuelve más compleja (ver pregunta abierta sobre el margen fijo), podría convenir una entidad "Garantía" separada con su propio estado (vigente/vencida) y reglas. *(Actualizado 10/09/2026: la garantía sobre servicios se retiró del modelo — ver nota en sección 9 — por lo que este punto queda acotado solo a garantía de productos.)*
- **Kilometraje de vehículo y próximo mantenimiento** *(agregado 20/11/2026, feedback de cierre del Sprint 2; modelo original descartado y redefinido 26/11/2026, feedback de cierre del Sprint 3; **implementado en Sprint 4** — ver HU-41/HU-42 en `historias-usuario.md` y `desiciones-alcance.md`, sección 10.2):*

  **Modelo descartado del Sprint 3 (ya no existe en el esquema):** intervalo fijo en `tiposServicio.intervaloKm` (ej. 5.000 en mantenimiento), con `proximoMantenimientoKm` calculado automáticamente en `services/ordenesServicio.ts` (kilometraje de la visita + el intervalo más corto entre los tipos de servicio de la orden que tengan uno cargado). Fue una decisión del equipo tomada sin confirmar con el dueño durante la implementación (ver la alerta del 25/11/2026 en `sprint-3-backlog.md`, punto 6) y no coincidía con la regla que el dueño precisó al cierre de ese sprint. `tiposServicio.intervaloKm` se eliminó del esquema en Sprint 4; no queda ninguna columna ni cálculo automático asociados a este modelo.

  **Modelo implementado en Sprint 4:**
  - `ordenesServicio.kilometraje` se mantuvo sin cambios: kilometraje de la visita, por Orden de Servicio.
  - Se agregó `ordenesServicio.proximoMantenimientoKm` (entero, opcional) — se asoció a la Orden de Servicio, no al Servicio de detalle, porque el próximo mantenimiento es un dato del vehículo en esa visita, no de una tarea puntual.
  - El campo solo aparece en `OrdenServicioScreen.tsx` cuando la Orden incluye un Servicio cuyo Tipo de Servicio tiene `esMantenimiento = true`, y solo es editable por el Administrador (`pideProximoKm = esAdmin && hayMantenimiento`).
  - **Precisión sobre "carga manual":** no es un campo de texto libre ni un valor copiado tal cual. El Administrador tipea el intervalo correspondiente a ese vehículo (`intervaloKm`, un número suelto por orden — el dueño mencionó 5.000, 8.000 y 10.000 km como referencias, no como catálogo cerrado, y no se modela como catálogo), y la pantalla suma ese intervalo al kilometraje de la visita (`proximoCalculado = kilometraje + intervaloKm`), mostrando la cuenta en pantalla ("km + intervalo = próximo") antes de guardar. Lo que se descarta del modelo del Sprint 3 es que el intervalo saliera de un valor fijo del catálogo de Tipo de Servicio o del taller; el intervalo sigue siendo una suma, pero a partir de un número que el Administrador decide en cada orden, no de un cálculo oculto sobre tipos de servicio.
  - El historial de servicios por vehículo (HU-42) se implementó como `GET /api/ordenes-servicio/historial` (`services/ordenesServicio.ts`, `routes/ordenesServicio.ts`), consumido por `HistorialServiciosScreen.tsx`: busca por `chapa` del vehículo o por nombre del Cliente asociado y lista las Órdenes de Servicio de ese vehículo con `fecha`, `kilometraje` y `proximoMantenimientoKm` de cada visita. No se agregó ninguna entidad nueva; es una consulta sobre el modelo ya existente (Vehículo → Órdenes de Servicio).
  - Migración de datos de prueba del modelo descartado: pendiente de decidir (no se corrió ninguna migración todavía) — ver `sprint-4-backlog.md`, punto 6.

## 11. Dilema abierto: nivel de detalle de los Servicios

Durante el análisis surgió una tensión que no está resuelta y que **afecta directamente el modelo de las entidades Orden de Servicio y Servicio (secciones 9 y 9.1)**, por eso se documenta aparte.

**El problema:** actualmente el dueño anota todo en el cuaderno bajo un único nombre genérico (ej. "alineación"), sin importar si en realidad fue solo eso, un servicio completo, o una combinación (alineación + balanceo, por ejemplo). En la entrevista se le consultó si preferiría registrar el detalle completo de lo realizado, y pidió explícitamente mantenerlo simple, por percibir que detallar cada servicio le agregaría complejidad al uso diario del sistema.

**La tensión:** un registro más granular (detallar cada servicio individual dentro de una visita) sería más útil para historial, garantías y, a futuro, estadísticas — pero el dueño priorizó la simplicidad de carga por sobre el detalle.

**Cómo se resolvió para este documento:** se respetó el pedido del dueño, y además se resolvió el problema de redundancia de datos separando **Orden de Servicio** (datos de la visita: cliente, vehículo, fecha, usuario, garantía del trabajo completo) de **Servicio** (detalle de cada tarea: tipo, monto). Así, cargar 2 servicios en una misma visita implica completar los datos generales una sola vez y solo agregar 2 líneas de detalle — no se le pide al dueño repetir información, y el sistema queda igual de granular para consultas de historial.

**Por qué se decidió así y no dejar todo en un solo campo de texto libre:** aunque el dueño no pidió el detalle, este modelo no le agrega carga de trabajo extra respecto de un campo único de texto — sigue anotando cada tarea con su monto por separado, como ya hace naturalmente al cobrar — pero sí deja la puerta abierta a extraer historial y reportes por tipo de servicio más adelante, sin haber ido en contra de lo que pidió.

**Qué queda pendiente:** esto era una interpretación de nuestro equipo para conciliar ambas necesidades, no una confirmación explícita del dueño. Se recomendó validarlo en la próxima entrevista, mostrándole concretamente cómo se vería la carga de una visita con varios servicios en pantalla, para confirmar que el flujo propuesto realmente no le resulta más complejo que anotar en el cuaderno.

**Actualización (entrevista 10/09/2026) — dilema parcialmente resuelto a favor del detalle:** el dueño confirmó, sin que se le preguntara puntualmente por este dilema, que *sí* le interesa el detalle: *"Al dueño le interesa poder ver el detalle de una orden de servicio. Saber los servicios realizados, los precios unitario de cada servicio, las partes afectadas."* Esto valida el enfoque elegido (Orden de Servicio + Servicio como detalle granular) y además confirma que detallar servicio por servicio, con su monto individual, **no le genera carga adicional** — es justamente lo que pidió. Lo que sigue sin confirmarse es el alcance exacto del campo `detalle`/"partes afectadas" (ver campo `detalle` agregado en sección 9.1): no quedó claro en qué servicios aplica y con qué estructura, más allá del ejemplo de cantidad de ruedas en alineación/balanceo.

## 12. Validación del modelo: caso de pagos mixtos y parciales — y su posterior reversión (22/11/2026)

Esta sección documenta un recorrido en dos pasos: primero se detectó una falla real (23/10/2026) y se resolvió moviendo el crédito a nivel de Ítem de Venta; después, al planificar el Sprint 3 contra el prototipo de pantalla de Ventas, el equipo decidió **revertir** ese cambio y volver el crédito a nivel de Venta completa (22/11/2026). Se mantiene el recorrido completo (en vez de borrar el paso intermedio) para que quede registro de por qué se tomó, y por qué se deshizo.

**Caso planteado (23/10/2026):** un cliente compra 3 productos distintos en una misma visita. Paga 1 al contado. Para los otros 2 llega a un acuerdo de crédito con el dueño, y los va pagando de a cuotas. Más adelante, junta dinero extra y termina de pagar por completo uno de los dos productos a crédito, mientras que el otro sigue con cuotas pendientes.

**Por qué el modelo original (anterior al 23/10/2026) fallaba:**
- `tipo_pago` estaba en **Venta**, no por producto → no se podía tener 1 producto contado y 2 a crédito dentro de la misma Venta.
- No existía ninguna entidad para registrar pagos parciales → no había forma de reflejar "abonó 30.000 Gs. de este producto" ni de saber cuánto queda pendiente.

**Cómo se resolvió entre el 23/10/2026 y el 22/11/2026 (modelo ya superado, se deja como referencia):** se movió `tipo_pago`, `saldo_pendiente` y `fecha_pago_prevista` de Venta a Ítem de Venta, permitiendo que cada producto de una misma venta tuviera su propia condición de pago (Ítem 1 contado, Ítems 2 y 3 a crédito, cada uno con su propio `saldo_pendiente` y sus propios Pagos vía `item_venta_id`).

**Por qué se revirtió (22/11/2026):** al planificar el Sprint 3, el equipo encaró el rediseño de la pantalla de Ventas (ver `sprint-3-backlog.md`, punto 1) junto con un prototipo construido por el equipo. Dos motivos llevaron a decidir volver el crédito a nivel de Venta completa, no por ítem:
- **Consistencia con Orden de Servicio:** Orden de Servicio nunca adoptó el crédito por detalle individual (ver sección 13) — el dueño nunca pidió fiar una tarea sí y otra no dentro de la misma visita. Mantener Venta con crédito por ítem, mientras Servicio lo tiene por visita completa, era una asimetría sin justificación de negocio clara, que además complicaba la pantalla (un combo de pago distinto por fila en vez de uno solo para toda la operación).
- **El caso real que motivó el cambio original no fue pedido por el dueño:** el escenario de "3 productos, 1 contado y 2 a crédito en la misma visita" fue una hipótesis de validación del equipo (sección de análisis), no un requerimiento que el dueño haya planteado en una entrevista. Al no haber evidencia de que el dueño necesite mezclar contado/crédito dentro de una misma venta, se priorizó la opción más simple y consistente con Servicio.

**Esta es una decisión del equipo, no confirmada todavía con el dueño** — implica que, a partir de ahora, una venta con productos a crédito y al contado mezclados **ya no es posible en una sola operación**: el cliente tendría que hacerse como dos ventas separadas si quisiera esa mezcla. Queda pendiente comunicárselo en la próxima reunión y confirmar que esto no choca con cómo trabaja en la práctica — ver `desiciones-alcance.md`, sección 9.

**Cómo queda resuelto con el modelo vigente (a partir del 22/11/2026):**

1. Se crea **una Venta** con sus **Ítems de Venta** (uno por producto), y un único `tipo_pago` para toda la Venta (Contado o Crédito).
2. Si `tipo_pago = Contado`: `saldo_pendiente = 0` desde el inicio (se genera un Pago automático por el monto total — ver sección 7.2).
3. Si `tipo_pago = Crédito`: `saldo_pendiente = monto_total` al momento de la venta, sin importar cuántos productos tenga.
4. Cada vez que el cliente abona una cuota, se crea un registro de **Pago** con `venta_id` apuntando a esa Venta y el `monto` abonado. El `saldo_pendiente` de la Venta se recalcula automáticamente restando ese pago.
5. Cuando la suma de Pagos iguala el `monto_total`, la Venta queda saldada (`saldo_pendiente = 0`), sin importar cuántos productos distintos incluía.
6. El **saldo total del Cliente** (HU-11) se calcula sumando el `saldo_pendiente` de todas sus Ventas y Órdenes de Servicio a crédito.
7. Para mostrar **a qué corresponde** ese saldo, se lista cada Venta/Orden de Servicio a crédito con saldo > 0, junto con sus productos/servicios, fecha y monto original — información que ya está disponible en el modelo sin necesidad de campos adicionales.

**Conclusión:** el modelo vigente soporta pagos parciales en el tiempo y saldar una venta sin afectar a las demás, al costo de ya no permitir mezclar contado y crédito dentro de la misma venta (trade-off aceptado por el equipo, pendiente de confirmar con el dueño). Esto impacta las historias de usuario **HU-10**, **HU-10.1**, **HU-10.2** y **HU-11**, ya actualizadas en `historias-usuario.md` para reflejar el crédito por venta completa.

## 12.1 Incorporación: fecha de pago prevista y aviso de mora (entrevista 10/09/2026)

La entrevista del 10/09/2026 agregó dos requisitos nuevos sobre el manejo del crédito, no contemplados hasta ahora:

- *"Se desea registrar la fecha en la que el cliente debería ir a pagar su cuota."*
- *"Si un cliente no viene en la fecha prevista se le debe notificar al dueño."*

También se confirmaron datos que antes eran una pregunta abierta: los créditos se pagan de forma mensual, no suelen superar los **2 meses**, y normalmente el monto se divide a la mitad para pagar en 2 cuotas. Un cliente con 2 cuotas puede cancelar todo en el primer pago si quiere.

**Decisión de diseño — campo simple en vez de una entidad "Cuota":** en lugar de modelar un cronograma completo de cuotas futuras (una entidad `Cuota` separada de `Pago`), se agrega un único campo `fecha_pago_prevista` directamente en **Venta** (sección 7) y en **Orden de Servicio** (sección 9), junto a `saldo_pendiente`. *(Nota 22/11/2026: originalmente este campo se agregó en Ítem de Venta, no en Venta — ver el recorrido completo en sección 12. Se mantiene aquí con la ubicación vigente.)* Representa la próxima fecha en la que se espera que el cliente venga a pagar (toda la deuda o la siguiente cuota). Se prefirió este enfoque más simple porque:

- El dueño no maneja cronogramas de cuotas fijas de antemano — el monto y la fecha de la próxima cuota se acuerdan "en el momento" con el cliente, igual que ya ocurre con la garantía (sin reglas fijas).
- En la práctica son como máximo 1-2 pagos por venta/orden, no un plan de cuotas largo, por lo que una entidad `Cuota` agregaría complejidad sin necesidad real.
- Es coherente con el pedido explícito del dueño de que el sistema sea simple.

**Flujo:** al registrar un ítem/orden a crédito, el Administrador puede indicar `fecha_pago_prevista` (con un valor sugerido por defecto — ver más abajo). Al registrar un Pago parcial, el sistema puede pedir (opcionalmente) una nueva `fecha_pago_prevista` para la cuota siguiente, si todavía queda saldo pendiente.

**Default sugerido, no bloqueo:** el tope de 2 meses mencionado por el dueño se implementa como un **valor sugerido** al calcular la fecha por defecto (por ejemplo, proponer "hoy + 1 mes" para la primera cuota), pero el Administrador puede modificarlo libremente a cualquier fecha. El sistema **no debe impedir** registrar una fecha más lejana ni rechazar la operación — así como no hay una regla fija para la garantía, tampoco la hay de forma estricta para el plazo de crédito; el dueño lo decide caso a caso.

**Notificación de mora:** se agrega al alcance del MVP (ver `desiciones-alcance.md`, sección 2.2) un indicador/listado de ítems y órdenes a crédito cuya `fecha_pago_prevista` ya pasó y que todavía tienen `saldo_pendiente > 0`. No requiere una entidad nueva: es una consulta/vista sobre los campos ya agregados (`fecha_pago_prevista` + `saldo_pendiente`), comparando contra la fecha actual. Queda para la etapa de diseño técnico definir si se muestra como una sección del dashboard/inicio, una lista aparte, o un aviso puntual por cliente.

**Pendiente de trasladar a `historias-usuario.md`:** agregar una historia para registrar/editar `fecha_pago_prevista` al crear o abonar un crédito, y otra para ver el listado de créditos vencidos (ver HU-10.2 y actualización de HU-27).

## 13. Validación del modelo: Orden de Servicio a crédito con pagos parciales

Se revisó si el mismo mecanismo de `Pago` soporta el caso equivalente para servicios (no solo para productos).

**Caso:** un cliente lleva su vehículo y pide 2 servicios (ej. alineación + balanceo) en una misma visita, y acuerda con el dueño pagar el total a crédito. Va abonando de a cuotas hasta saldar la Orden completa.

**Cómo lo resuelve el modelo:**

1. Se crea una **Orden de Servicio** con `tipo_pago = Crédito` y sus 2 **Servicios** de detalle (alineación, balanceo), cada uno con su `monto`. `monto_total` de la Orden es la suma de ambos.
2. `saldo_pendiente` de la Orden arranca en `monto_total` (nada pagado aún).
3. Cada cuota que el cliente abona genera un registro de **Pago** con `orden_servicio_id` apuntando a esa Orden. El `saldo_pendiente` se recalcula restando los Pagos acumulados.
4. Cuando la suma de Pagos iguala el `monto_total`, la Orden queda saldada (`saldo_pendiente = 0`) y deja de aparecer en el detalle de deuda del cliente (HU-11).
5. El **saldo total del Cliente** ya contempla esto, porque su fórmula (sección Cliente) suma tanto los saldos de Ventas a crédito como los de Órdenes de Servicio a crédito.

**Coherencia con el caso de Venta:** en la Orden de Servicio, el crédito es **sobre el total de la visita**, no servicio por servicio — no se puede, por ejemplo, pagar la alineación al contado y dejar el balanceo a crédito dentro de la misma Orden. Esto es intencional (ver nota en sección 9) porque en la entrevista no surgió esa necesidad. Desde el 22/11/2026, Venta adoptó exactamente este mismo criterio (crédito sobre toda la operación, no por producto individual) — ver el recorrido completo en sección 12.

**Conclusión:** el modelo soporta el caso de servicios a crédito con pagos parciales sin necesidad de cambios adicionales — reutiliza exactamente la misma entidad `Pago` ya creada para Venta, gracias a que se diseñó con las dos referencias (`venta_id` / `orden_servicio_id`) desde el principio.

## 14. Corrección: trazabilidad de la garantía del proveedor al momento de la venta

Se identificó una inconsistencia real en el modelo: la garantía ofrecida por el proveedor (`garantía_proveedor`) se registraba únicamente en Compra, mientras que la venta se vinculaba directamente con Producto, sin ninguna referencia a qué Compra específica correspondía la unidad vendida.

**El problema, en detalle:**

- El `stock` de un Producto es un valor agregado: puede provenir de varias Compras distintas (a uno o varios Proveedores), cada una con su propia `garantía_proveedor`.
- Ejemplo simple: el dueño compra baterías del mismo modelo a dos proveedores distintos, uno le da 18 meses de garantía y el otro 12. Ambas compras suman al mismo `stock` del Producto "Batería X".
- Ejemplo alternativo, sin necesidad de proveedores distintos: el stock de un producto baja del mínimo, se hace una nueva compra al mismo proveedor de siempre, pero esta vez con una garantía distinta a la de la compra anterior (por ejemplo, por una promoción puntual del proveedor).
- En ambos casos, con el modelo anterior, al vender una unidad de ese Producto **no había forma de saber de cuál de esas compras provenía**, y por lo tanto tampoco de saber qué garantía de proveedor le correspondía a esa unidad puntual.

**Corrección aplicada:**

Se incorporó el concepto de **lote de stock**, usando la propia entidad Compra como lote:

1. Compra ahora tiene `cantidad_disponible`, que representa cuánto queda sin vender de ese lote puntual (arranca igual a `cantidad` y se va descontando con cada venta que provenga de ese lote).
2. Ítem de Venta ahora tiene `compra_id`, que indica explícitamente de qué lote salió la unidad vendida.
3. El `stock` del Producto pasa a ser un valor agregado (suma de `cantidad_disponible` de todas sus Compras), en lugar de un contador aislado sin relación con los lotes de origen.
4. La `garantía_ofrecida` al cliente en el Ítem de Venta queda validada contra la `garantía_proveedor` del lote específico (`compra_id`), no contra un valor genérico del Producto — esto también ajusta el criterio de aceptación de HU-06.

**Resuelto por el equipo (23/10/2026) — selección manual de lote:** se decidió que el Administrador elige manualmente de qué Compra (lote) sale cada unidad vendida, en vez de que el sistema aplique PEPS/FIFO automático. Al registrar un Ítem de Venta, la interfaz muestra las Compras disponibles de ese Producto (con su `cantidad_disponible` y `garantía_proveedor`) para que el Administrador elija el `compra_id` correspondiente. Si la cantidad a vender de un Producto debe repartirse entre más de un lote, esto **no es automático**: el Administrador agrega manualmente un Ítem de Venta por cada lote del que efectivamente sale stock, cada uno con su propio `compra_id` y su porción de `cantidad` — ver tarea correspondiente en `sprint-2-backlog.md`, punto 1. Esto reemplaza la nota de "reparto automático entre lotes" que tenía antes la sección 7.1 (Ítem de Venta).

**Ajuste del equipo (24/11/2026) — sugerencia automática de lote por antigüedad, sin dejar de ser manual:** a raíz de la revisión del flujo de Ventas del Sprint 3 (ver `sprint-3-backlog.md`, punto 1, y la discusión sobre carga ágil vs. trazabilidad por lote que motivó esa revisión), se detectó que la selección manual estricta obligaba al Administrador a elegir lote incluso en el caso más común (vender sin que importe especialmente de cuál lote sale), interrumpiendo el flujo rápido que se buscaba imitar del sistema anterior. Se ajusta el criterio, **sin cambiar el modelo de datos ni volver a PEPS/FIFO automático y obligatorio**:

- Cuando un Producto tiene uno o más lotes disponibles, la interfaz preselecciona automáticamente el más antiguo por `fecha` de Compra (criterio FIFO) y el foco pasa directo a Cantidad, igual que cuando hay un único lote posible.
- Esa preselección es **una sugerencia, no una regla estricta**: el `<select>` de lote queda igual de habilitado y visible que antes, y el Administrador puede cambiarlo a cualquier otro lote disponible antes de confirmar el ítem, sin restricción.
- El reparto entre varios lotes para una misma cantidad sigue siendo manual (sin cambios): si la cantidad solicitada supera la `cantidad_disponible` del lote sugerido, el Administrador sigue teniendo que agregar un Ítem de Venta aparte por cada lote del que efectivamente sale stock, como ya se resolvía antes.
- El bloqueo por elegir lote explícitamente (antes obligatorio siempre que hubiera más de uno) pasa a ser un resguardo para el caso borde de que el campo quede vacío, no el camino esperado del flujo.

Implementado en `app/src/renderer/src/components/FormularioItemEdicion.tsx`.

**Resuelto por el dueño (26/11/2026) — reparto automático editable, reemplaza la selección manual:** al cierre del Sprint 3 se le presentaron al dueño tres alternativas (selección manual de arriba, sin lotes, y reparto automático editable — ver `prototipos/prototipo_venta_reparto_automatico_editable.html`), y eligió la tercera. Esto **revierte** la decisión del 23/10/2026 de este mismo punto: a partir de Sprint 4, al cargar un Ítem de Venta por una cantidad que supera lo disponible en un único lote, el sistema reparte automáticamente esa cantidad entre los lotes disponibles del Producto (más antiguos primero), generando internamente un Ítem de Venta por lote afectado — pero el Administrador puede editar ese reparto (cambiar de qué lote sale cada porción) antes de confirmar la venta, en vez de tener que armar cada Ítem de Venta manualmente desde cero. Ver `desiciones-alcance.md`, sección 7.9.

**Resuelto por el equipo (02/12/2026) — algoritmo de reparto y garantía mixta entre lotes:** ver diseño técnico completo en `plan-tecnico-reparto-lotes.md`. En resumen:

- El reparto deja de ser manual: dada una cantidad solicitada de un Producto, el sistema arma la lista de lotes de origen con un algoritmo FIFO (lotes ordenados por `fecha` de Compra, más antiguo primero), tomando de cada uno hasta cubrir la cantidad o agotar el stock (`plan-tecnico-reparto-lotes.md`, sección 5).
- Ese reparto admite una "semilla": si el Administrador ya reasignó a mano de qué lote sale alguna porción (cambiando el `<select>` de una fila), el algoritmo respeta esas filas tal cual y solo completa FIFO lo que falta — esto es lo que permite la edición manual del reparto sin perder lo ya elegido (`plan-tecnico-reparto-lotes.md`, sección 6).
- ~~Pregunta abierta (26/11/2026): con el reparto automático, un mismo Producto en una venta puede terminar repartido entre lotes con distinta `garantía_proveedor`. No está definido todavía qué garantía se le ofrece al cliente en ese caso.~~ **Resuelta:** se ofrece **una sola garantía por línea de producto** (no una por lote), y la validación ya existente en `services/ventas.ts` (que cada Ítem de Venta individual no supere la `garantía_proveedor` de su propio lote) ya impone en los hechos que esa garantía no pueda superar la del lote más débil entre los afectados por el reparto — no hizo falta agregar ningún cálculo nuevo. Ver `desiciones-alcance.md`, sección 7.6 (movida a resuelta) y `plan-tecnico-reparto-lotes.md`, sección 2.

**Ajuste adicional (03/12/2026) — descuento de disponibilidad entre líneas del mismo producto sin confirmar:** el reparto automático de arriba no puede usar directamente el `cantidad_disponible` que reporta el servidor para cada lote, porque ese valor solo se descuenta al registrar la Venta (`POST /api/ventas`) — mientras se arma el detalle con varias líneas sin confirmar (Franja C de HU-40), la disponibilidad real de un lote para la siguiente línea del mismo Producto es la del servidor **menos** lo que ya tomaron las otras líneas de ese Producto que están en el carrito pero todavía no se guardaron. Sin este descuento, dos líneas separadas del mismo Producto (por ejemplo, el mismo producto agregado dos veces con cantidades distintas) terminan proponiendo el mismo lote dos veces. Ver el detalle técnico completo, incluida la razón de por qué este cálculo vive en `VentaScreen.tsx` y no en el módulo puro del algoritmo, en `plan-tecnico-reparto-lotes.md`, sección 5.1.

**Nota de diseño — por qué `producto_id` se mantiene en Ítem de Venta a pesar de existir `compra_id`:** dado que toda Compra ya referencia un `producto_id`, `producto_id` en Ítem de Venta es técnicamente derivable a través de `compra_id → Compra.producto_id`, y podría eliminarse sin perder información. Se decide mantenerlo de todas formas como una **denormalización deliberada**: permite consultar y filtrar ventas por producto sin necesidad de un `JOIN` contra Compra en cada consulta (por ejemplo, para HU-07, historial de compra/venta de un producto). La capa de lógica de negocio debe garantizar, al registrar cada Ítem de Venta, que `producto_id` coincida siempre con el `producto_id` de la Compra referenciada en `compra_id`, para que ambos campos nunca queden desincronizados.

**Corrección importante respecto de una versión anterior de este documento:** se había planteado `compra_id` como campo opcional, asumiendo que solo hacía falta cuando interesaba trazabilidad de garantía. Sin embargo, dado que `Producto.stock` se define como la suma de `Compra.cantidad_disponible` (sección 5), **toda** unidad vendida necesariamente descuenta de algún lote — por lo tanto `compra_id` debe ser **obligatorio** en todos los casos, no solo cuando la garantía importa. Lo que sí varía según el producto es si esa información se usa para validar garantía (HU-06) o simplemente queda registrada sin uso adicional.

**Corrección (03/12/2026) — `garantía_proveedor` es una duración desde `fecha`, no un valor estático; fórmula de "garantía restante":** una lectura de este documento y del código hasta esta fecha asumía implícitamente que `Compra.garantía_proveedor` era un número fijo, directamente comparable contra la `garantía_ofrecida` al cliente (ver sección 429 arriba, "no hizo falta agregar ningún cálculo nuevo" — esa afirmación era incorrecta). En realidad `garantía_proveedor` **es una duración en meses contada desde `Compra.fecha`** (la fecha de esa compra puntual): un lote comprado hace 7 meses con 25 meses de garantía del proveedor no tiene 25 meses de garantía disponibles hoy, tiene 18. HU-06 (línea ~55 de `historias-usuario.md`) ya pedía explícitamente comparar contra la garantía **restante a la fecha de venta**, no contra el valor crudo — era un defecto de implementación pre-existente, no una ambigüedad del criterio.

Se agrega al modelo la noción derivada de **garantía restante de un lote**, calculada (no almacenada) a partir de `Compra.fecha`, `Compra.garantía_proveedor` y una fecha de referencia (la fecha de venta — en la práctica, "ahora"):

```
transcurrido = (añoRef - añoCompra) * 12 + (mesRef - mesCompra)
             - 1, si el día de la fecha de referencia aún no alcanzó al día de Compra.fecha dentro del mes en curso
restante = max(0, garantía_proveedor - transcurrido)
```

Si `garantía_proveedor` es `null`, no aplica tope (sin cambios respecto del comportamiento ya documentado para productos sin garantía aplicable). El restante nunca es negativo: un lote con la garantía ya vencida tiene restante 0, no un número negativo.

Implementada como función pura en `app/src/shared/garantia.ts` (`mesesRestantesGarantia` / `restanteParaLote`), en una carpeta nueva `src/shared/` compartida entre cliente y servidor — primer uso de ese patrón en el proyecto, para no duplicar la fórmula en ambos lados. La usan tanto la validación del servidor (`services/ventas.ts`) como el cálculo de tope del cliente (`FormularioItemEdicion.tsx`, `loteMasDebilAsignado`). La columna "Garantía proveedor" que se muestra en el historial de Compras y en la gestión de stock de lotes sigue mostrando el valor **crudo** (no el restante) a propósito: ahí interesa el valor pactado originalmente con el proveedor, no uno que cambia con el tiempo. Ver `desiciones-alcance.md` para el registro de este defecto como pre-existente. *(Nota 16/12/2026: este documento citaba acá un handoff, `context/04-planificacion/handoff-garantia-restante.md`, que ya no existe en el proyecto — se eliminó en algún momento posterior a su redacción. Se quita la referencia; el detalle de la corrección queda documentado en esta misma sección y en `desiciones-alcance.md`, sección 7.11.)*