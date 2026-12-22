# Diseño técnico — Reparto automático editable entre lotes (Sprint 4, punto 1)

*Redactado el 02/12/2026, a partir de `sprint-4-backlog.md` (punto 1), la decisión del dueño en `desiciones-alcance.md` sección 7.9, el prototipo aprobado
(`prototipos/prototipo_venta_reparto_automatico_editable.html`) y el modelo de datos vigente (`entidades-dominio.md`, sección 14). Mismo criterio que
`plan-tecnico-pantalla-ventas.md` (Sprint 3): este documento se revisa como equipo antes de tocar código, y se deja como referencia técnica una vez
implementado.*

## 1. Objetivo

Reemplazar la selección manual de lote (una Compra por Ítem de Venta, elegida a mano) por un reparto automático FIFO editable: el Administrador indica
la cantidad total a vender de un producto y el sistema propone de qué lote(s) sale, pudiendo reasignar cualquier porción antes de confirmar el ítem —
igual que el prototipo aprobado por el dueño el 26/11/2026.

## 2. Decisión previa resuelta: garantía mixta entre lotes (`desiciones-alcance.md`, sección 7.6)

**Confirmado con el equipo (02/12/2026):** se ofrece **una sola garantía al cliente por línea de producto** (no una por lote, como ya hace el
prototipo — un único campo "Garantía (meses)" por producto). Esa misma garantía se graba en cada Ítem de Venta generado por el reparto.

No hace falta ningún cálculo nuevo: `services/ventas.ts` (líneas 411-423) **ya valida, por cada Ítem de Venta individual, que `garantiaOfrecida` no
supere `compra.garantiaProveedor` del lote específico de ese ítem**. Como todos los ítems de una misma línea comparten el mismo valor de
`garantiaOfrecida`, esa validación existente ya impone en los hechos la regla "no puede superar la garantía del lote más débil entre los afectados" —
si el Administrador carga una garantía que no entra en el lote más débil tocado por el reparto, el servidor rechaza la venta completa con el mensaje
ya existente, señalando el ítem/lote problemático.

**Acción documental derivada (no es código, pero es parte de "cerrar" este punto según la Definición de Hecho del sprint):**
- `desiciones-alcance.md`, sección 7.6: mover esta pregunta a "resuelta", con esta explicación.
- `entidades-dominio.md`, sección 14: agregar un párrafo describiendo esto como parte del algoritmo de reparto (ver sección 8 de este documento).

## 3. Modelo de datos: sin cambios, sin migración

El modelo ya soporta esto desde la corrección del 23/10/2026 (sección 14 de `entidades-dominio.md`): `itemsVenta.compraId` es obligatorio y una Venta
ya admite varios Ítems de Venta del mismo producto, cada uno con su propio lote y porción de cantidad. El reparto automático solo cambia **cómo se
arma esa lista de ítems** (antes: a mano, uno por uno; ahora: calculada por un algoritmo y editable), no la forma en que se persiste.

No se toca `schema.ts`.

## 4. Contrato de la API: sin cambios

`POST /api/ventas` sigue recibiendo `items: ItemVentaInput[]` (ver `services/ventas.ts`), cada uno con `productoId`, `compraId`, `cantidad`,
`precioUnitario?`, `garantiaOfrecida?`. El reparto se resuelve **en el cliente** antes de armar el array: una línea de producto con reparto entre 2
lotes se traduce en 2 elementos de `items`, igual que si el Administrador los hubiera cargado a mano hoy (comportamiento actual, sin cambios).

`registrarVenta` tampoco cambia su lógica de validación de stock: al seguir validando "stock insuficiente" **por lote** (línea 401-408), y como el
cliente nunca debe dejar enviar un reparto con faltante (ver sección 6), la suma de validaciones por lote ya equivale a la validación agregada que
pide el punto 1 del backlog ("que el bloqueo por stock insuficiente aplique sobre la suma de `cantidad_disponible` de todos los lotes"). No hace
falta agregar una validación agregada nueva en el servidor — ya está cubierta por construcción, siempre que el cliente no permita confirmar con
faltante (control ya existente en el servidor como defensa en profundidad, por si el cliente llegara a fallar).

**Único cambio opcional de backend, de bajo riesgo:** mejorar el mensaje de error cuando `registrarVenta` detecta un faltante que el cliente no debería
haber dejado pasar (caso de dos pestañas del sistema abiertas al mismo tiempo, stock vendido por otra venta entre que se armó el reparto y se guardó),
agrupando el mensaje por producto en vez de listar lote por lote. No es obligatorio para cerrar el punto; se puede dejar para una iteración posterior
si no alcanza el tiempo.

## 5. Algoritmo de reparto FIFO

Entrada: `productoId`, `cantidadSolicitada`, lista de lotes disponibles del producto (`{ id, fecha, cantidadDisponible, garantiaProveedor }`), y
opcionalmente una "semilla" de asignaciones ya elegidas a mano por el Administrador (para el caso de edición manual del reparto, ver sección 6).

```
function calcularAsignacionFIFO(lotesDisponibles, cantidadSolicitada, semilla = []):
  lotes = lotesDisponibles ordenados por fecha ascendente (más antiguo primero)
  asignaciones = copia de `semilla` (en el orden en que las dejó el usuario)
  restante = cantidadSolicitada - suma(a.cantidad para a en asignaciones)

  idsYaUsados = { a.loteId para a en asignaciones }

  para cada lote en lotes (en orden FIFO), mientras restante > 0:
    si lote.id está en idsYaUsados: continuar  # ya tiene una fila en `semilla`, no se duplica
    disponibleLote = lote.cantidadDisponible
    si disponibleLote <= 0: continuar
    tomar = min(disponibleLote, restante)
    asignaciones.push({ loteId: lote.id, cantidad: tomar })
    restante -= tomar

  faltante = max(0, restante)
  return { asignaciones, faltante }
```

Reglas:
- **Sin semilla** (producto recién elegido, o cantidad recién tipeada desde cero): reparte 100% FIFO, lote por lote, hasta cubrir la cantidad o
  agotar el stock.
- **Con semilla** (el Administrador ya reasignó manualmente una o más filas, ver sección 6): se respetan esas filas tal cual están y el algoritmo
  solo completa lo que falta, igual criterio que ya usa el prototipo (`handleLotSelectChange`) para no "pisar" una elección manual al recalcular.
- `faltante > 0` bloquea la confirmación del ítem (no se puede agregar/actualizar la línea) — mismo criterio que hoy con `stockInsuficiente` en
  `FormularioItemEdicion.tsx`, solo que ahora es sobre la suma de todos los lotes en vez de uno solo.

Este algoritmo corre en el cliente (en `FormularioItemEdicion.tsx`), y conviene extraerlo a un módulo propio y testeable, por ejemplo
`src/renderer/src/lib/repartoLotes.ts`, con sus propios tests de Vitest dado que es la pieza con más riesgo de bugs sutiles del punto (ver
`stack-tecnologico.md`, sección 4, sobre Vitest para "la lógica de negocio más sensible").

### 5.1 Disponibilidad real de un lote: hay que descontar lo reservado por otras líneas de la misma venta (hallazgo del 03/12/2026)

**Gap encontrado al implementar, no contemplado por el pseudocódigo de la sección 5 tal como quedó redactado:** `lotesDisponibles` (la entrada del
algoritmo) **no puede ser simplemente el stock que devuelve el servidor** (`cantidadDisponible` de cada Compra, tal cual). El servidor recién
descuenta stock cuando la Venta se registra (`POST /api/ventas`) — mientras se arma el detalle (Franja C) con varias líneas sin confirmar, el stock
"real" de un lote para la *siguiente* línea que se agrega es el del servidor **menos** lo que ya tomaron las líneas de ese mismo producto que están
en `items` (Franja C) pero todavía no se guardaron.

Sin este descuento, dos líneas separadas del mismo producto (ver 7.3) terminan proponiendo el mismo lote dos veces: por ejemplo, con lote1 (disp. 4)
y cantidad 4 en la primera línea, FIFO toma el lote1 entero; al agregar una segunda línea del mismo producto con cantidad 1, el servidor todavía
reporta el lote1 con 4 disponibles (nada se descontó aún), así que FIFO vuelve a elegirlo — duplicando el lote entre dos líneas del mismo carrito sin
confirmar.

**Esto el prototipo aprobado ya lo resuelve** (`getLotesConDisponibilidad(prodCode, excludeItemId)`, líneas ~761-786 del HTML de referencia): calcula
`disponibleReal = cantidadDisponible - reservadoPorLote`, sumando `reservadoPorLote` a partir de `saleItems` — todos los ítems ya agregados a la venta
del mismo producto, **excluyendo** el ítem que se está editando (`excludeItemId`), para no restarse contra sí mismo al reabrir una línea ya cargada
para editarla. `calcularAsignacionFIFO` del prototipo recibe ese `excludeItemId` y arma sus lotes con `getLotesConDisponibilidad` en vez de leer
`cantidadDisponible` directo.

**Cómo se traslada a este código** (decisión de diseño del equipo, 03/12/2026): en vez de que `calcularAsignacionFIFO` (en `repartoLotes.ts`) reciba
`excludeItemId` y conozca `items`/`saleItems` directamente — lo que lo acoplaría a `VentaScreen.tsx` y rompería el criterio de "funciones puras,
testeables en aislamiento" ya declarado en el encabezado de `repartoLotes.ts` —, el descuento se calcula **en `VentaScreen.tsx`**, que es quien tiene
`items` (Franja C) de forma natural:

- `VentaScreen.tsx` calcula, para el producto de la línea en edición, cuánto de cada lote está reservado por las **otras** filas de `items` (mismo
  `producto.id`, `idLinea` distinto al de la línea en edición — equivalente al `excludeItemId` del prototipo).
- Ese resultado (`Map<compraId, cantidadReservada>` o similar) se pasa como prop nueva a `FormularioItemEdicion.tsx`.
- `FormularioItemEdicion.tsx` lo resta de `cantidadDisponible` al armar `lotesParaAlgoritmo` (sección 7.1 de este documento), antes de llamar a
  `calcularAsignacionFIFO` — que no cambia su firma ni gana ningún acoplamiento nuevo.

El algoritmo en sí (`calcularAsignacionFIFO`, sección 5) **no cambia**: sigue recibiendo `lotesDisponibles` como lista plana de `{ id, fecha,
cantidadDisponible, garantiaProveedor }` — solo que ahora ese `cantidadDisponible` que recibe ya viene neto de lo reservado por el resto del carrito,
en vez de ser el valor crudo del servidor. El ajuste de alcance es en `FormularioItemEdicion.tsx` y `VentaScreen.tsx` (sección 7), no en el módulo
puro.

## 6. Edición manual del reparto (requisito del dueño: "editable")

Al cambiar el `<select>` de lote de una fila ya asignada (fila `i`) a otro lote `L`:

1. Si `L` ya estaba asignado en otra fila `j`:
   - Si `j < i` (una fila anterior): se intercambian los lotes entre `i` y `j` (ambas filas conservan su cantidad, solo cambia de qué lote sale cada
     una).
   - Si `j > i` (una fila posterior): se quita la fila `j` (para no duplicar el lote) y la fila `i` pasa a usar `L`.
2. Se recalcula con `calcularAsignacionFIFO`, usando como semilla las filas desde la primera hasta la fila `i` inclusive (con sus cantidades
   actuales) — el resto se vuelve a completar en FIFO puro desde ahí.

Esto es exactamente el comportamiento ya prototipado (`handleLotSelectChange` en el HTML de referencia) — se traduce 1:1 a TypeScript, no hace falta
rediseñarlo.

**Qué puede editar el Administrador:** de qué lote sale cada porción (el `<select>` de cada fila). **Qué no es editable directamente:** la cantidad
de cada fila individual — se recalcula siempre a partir de la cantidad total de la línea y el orden de lotes elegido. Esto es intencional (mismo
criterio que el prototipo): evita que la suma de las filas quede desincronizada de la cantidad total tipeada arriba.

## 7. Cambios de frontend

### 7.1 Nuevo módulo: `src/renderer/src/lib/repartoLotes.ts`

Contiene `calcularAsignacionFIFO` (sección 5) y `handleCambioLoteEnFila` (sección 6), puros (sin estado de React), para poder testearlos aparte.

### 7.2 `FormularioItemEdicion.tsx` (Franja B) — rediseño

- Se elimina el `<select>` único de lote (líneas 337-368 actuales) y se reemplaza por:
  - Un campo de **cantidad total** (ya existe, `selProdQty`/`cantidad` — se mantiene).
  - Un bloque "Lotes seleccionados para cubrir el pedido" (oculto si `cantidad <= 0` o no hay producto elegido): una fila por asignación, cada una
    con su propio `<select>` de lote (listando todos los lotes con `cantidadDisponible > 0`, con texto `#id - (fecha) - proveedor · Disp: N · Gar.
    prov: M meses`, igual al prototipo), más columnas de solo lectura: garantía del proveedor de ese lote, disponible del lote, y cantidad que toma
    de ese lote.
  - Un resumen "`X` de `Y` un. asignadas" y, si `faltante > 0`, un aviso de stock insuficiente que bloquea el botón Agregar/Actualizar (mismo patrón
    que `stockInsuficiente` hoy, pero ahora sobre el total del reparto, no un solo lote).
  - El campo "Garantía (meses)" pasa a ser **uno solo para toda la línea** (ya lo es hoy — no cambia), pero ahora se valida en el servidor contra
    cada lote del reparto (sección 2 de este documento), no contra un único lote.
- `ItemEdicion` (tipo exportado) cambia de:
  ```ts
  interface ItemEdicion {
    idLinea: number | null
    producto: Producto
    compraId: number | ''
    cantidad: number
    precioUnitario: number | ''
    garantiaOfrecida: number | ''
  }
  ```
  a:
  ```ts
  interface AsignacionLote {
    compraId: number
    cantidad: number
    loteTexto: string // resuelto acá, igual criterio que loteTexto hoy — ver nota original del archivo
  }

  interface ItemEdicion {
    idLinea: number | null // sigue siendo el id de la LÍNEA de producto (no de cada lote)
    producto: Producto
    cantidad: number // cantidad TOTAL de la línea (antes era la cantidad de un único lote)
    lotes: AsignacionLote[] // reparto actual, 1 o más filas
    precioUnitario: number | ''
    garantiaOfrecida: number | ''
  }
  ```
  `onConfirmar` deja de recibir `loteTexto` aparte (ya va dentro de cada `AsignacionLote`).
- Para el rol Empleado (HU-17/HU-17.1): sin cambios de alcance — sigue sin ver lotes ni garantía, solo cantidad total a precio base. El bloque de
  reparto queda oculto igual que hoy el selector de lote.

### 7.3 `VentaScreen.tsx` / `TablaDetalleVenta.tsx` (Franja C)

**Decisión de diseño (resuelve la tarea del backlog "verificar que la Franja C siga siendo legible con el reparto automático"):** `LineaVenta` (el
tipo que ya usa `TablaDetalleVenta.tsx`) **no cambia de forma** — sigue siendo "una fila = un lote" exactamente como hoy. Lo que cambia es que varias
filas de `items: LineaVenta[]` pueden compartir el mismo `idLinea` (una por cada lote del reparto de esa línea de producto), en vez de que `idLinea`
sea siempre único por fila. Esto mantiene sin tocar casi todo `TablaDetalleVenta.tsx` (que ya muestra lote, garantía, cantidad, precio, subtotal por
fila — exactamente el requisito del backlog) y concentra el cambio real en `VentaScreen.tsx`:

- `handleSeleccionarProducto` / `handleConfirmarItem`: al confirmar una línea con N asignaciones de lote, se reemplazan **todas** las filas que
  compartían ese `idLinea` (0 si es nueva) por N filas nuevas, una por cada `AsignacionLote`, repitiendo `producto`, `precioUnitario` y
  `garantiaOfrecida` en cada una.
- `handleEditarItem`: al hacer clic en cualquier fila de Franja C, hay que juntar **todas** las filas que comparten su `idLinea` (no solo esa una) y
  reconstruir un `ItemEdicion` con `cantidad` = suma de esas filas y `lotes` = una `AsignacionLote` por fila — así Franja B vuelve a mostrar el
  reparto completo de esa línea, no solo el lote en el que se hizo clic.
- `handleEliminarItem`: debe eliminar **todas** las filas que comparten `idLinea` (hoy solo hay una por `idLinea`, así que el cambio es casi
  cosmético, pero conceptualmente ahora "eliminar" borra la línea completa del producto, no un lote suelto).
- El cálculo de `total` (línea 98-101) **no cambia**: sigue siendo `suma(cantidad × precioUnitario)` sobre `items`, que da el mismo resultado sumando
  por fila-de-lote o por línea-de-producto (es una suma distributiva).
- `ejecutarRegistroVenta` (armado de `VentaInput.items`) **no cambia**: ya manda un elemento por cada fila de `items`, que es exactamente lo que
  necesita el backend (un `ItemVentaInput` por lote).

Con este diseño, el período de implementación se concentra casi enteramente en `FormularioItemEdicion.tsx` + el nuevo módulo `repartoLotes.ts`, y en
los 4 puntos de `VentaScreen.tsx` de arriba — el resto de la pantalla (Franja A, D, modales, `TablaDetalleVenta.tsx`, `services/ventas.ts`) queda
igual.

**Aclaración (03/12/2026): elegir el mismo producto más de una vez NO fusiona las líneas.** Surgió la duda de si, al volver a elegir en Franja A1 un
producto que ya tiene una línea en Franja C, correspondía sumar la cantidad a esa línea existente en vez de crear una línea nueva — por ejemplo, para
cubrir el caso de vender 4 unidades con descuento y 1 unidad más al precio normal, en la misma Venta. Esto **ya está resuelto por el prototipo
aprobado, sin necesidad de volver a confirmarlo con el dueño**: el handler de "Agregar" del HTML de referencia nunca busca una línea existente del
mismo producto para sumarle cantidad — siempre hace `saleItems.push(itemObj)` con un `id` nuevo cuando no se está editando una línea ya existente
(`editingItemId === null`). Cada clic en "Agregar" sobre un producto nuevo crea una línea (`idLinea`) separada, con su propio `precioUnitario` y
`garantiaOfrecida`, aunque el producto sea el mismo que el de otra línea ya cargada. Esto es justamente lo que permite el caso de "4 con descuento + 1
a precio normal": quedan como dos líneas independientes, cada una editable y eliminable por separado desde Franja C.

Esta regla es la razón por la que hace falta el descuento de disponibilidad entre líneas de la sección 5.1: si dos líneas del mismo producto pueden
coexistir sin fusionarse, el reparto de la segunda línea tiene que saber cuánto de cada lote ya tomó la primera.

## 8. Actualización de documentación (parte de la Definición de Hecho de este punto)

**Hecho (02/12/2026).** Antes de dar por cerrado este punto del sprint:
- `entidades-dominio.md`, sección 14: agregar un párrafo fechado con el algoritmo real (FIFO con semilla editable, sección 5 y 6 de este documento) y
  la resolución de la garantía mixta (sección 2).
- `desiciones-alcance.md`: mover la pregunta de garantía mixta (sección 7.6) a una nueva entrada de "resueltas", con fecha y la explicación de la
  sección 2 de este documento.
- `historias-usuario.md`, HU-40: reemplazar el criterio de aceptación de lote (hoy describe sugerencia FIFO + selección manual del Sprint 3) por el
  criterio de reparto automático editable, citando este documento.
- (Agregado 03/12/2026) `entidades-dominio.md`, sección 14: sumar al párrafo de arriba que la disponibilidad de un lote usada por el reparto
  descuenta lo ya reservado por otras líneas de `items` del mismo producto en la misma Venta sin confirmar (sección 5.1 de este documento), y que
  elegir el mismo producto más de una vez crea una línea nueva en vez de fusionarla con una existente (sección 7.3).

## 9. Plan de implementación sugerido (orden)

1. `lib/repartoLotes.ts` + tests de Vitest (algoritmo puro, sin UI — se puede validar solo, rápido de iterar).
2. Rediseño de `FormularioItemEdicion.tsx` (consume el módulo de (1)) — incluye recibir y aplicar el descuento de disponibilidad por línea de la
   sección 5.1.
3. Los 4 ajustes de `VentaScreen.tsx` (sección 7.3), más el cálculo de reservado-por-lote de la sección 5.1 — en este punto `TablaDetalleVenta.tsx`
   no debería necesitar tocarse; si al probar aparece algo poco legible (ej. conviene un separador visual entre líneas de producto distintas), se
   ajusta ahí, acotado.
4. Prueba manual end-to-end contra el prototipo aprobado (mismos casos: producto con 1 lote, con 2+ lotes, reparto editado a mano, stock
   insuficiente, garantía que excede el lote más débil, **y el mismo producto agregado en dos líneas separadas de la misma venta sin confirmar**).
5. Actualizar la documentación de la sección 8. **Hecho (02/12/2026)** — `entidades-dominio.md` sección 14, `desiciones-alcance.md` secciones 7.6/7.10
   y `historias-usuario.md` HU-40 actualizados.

## 10. Fuera de alcance de este punto

- No se toca el bloqueo por stock insuficiente a nivel de servidor (ya correcto, sección 4).
- No se agrega ningún campo nuevo a `itemsVenta` ni a `compras`.
- No se decide acá si el reparto debería persistir algún "grupo" explícito en la base (hoy se infiere solo por `productoId` + que llegaron en la
  misma Venta) — no hace falta para ningún caso de uso actual (HU-07, comprobante HU-21 ya listan por ítem individual), así que no se agrega esa
  complejidad sin necesidad concreta.
