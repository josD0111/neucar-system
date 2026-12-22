No hay cambios de auth documentados en sprint-5.2. Ahora reviso el código real: todas las rutas y middlewares.

## Punto 2 — Auditoría de deuda técnica

### 1. Middlewares de auth, pantalla por pantalla

Repasé `requireAuth`/`requireRole` en los 12 routers de `src/main/api/routes/`, incluyendo las pantallas posteriores a Sprint 4 (Tipos de servicio, Órdenes de servicio, Vehículos, Historial de servicios).

**Lo que ya estaba documentado en sprint-4-backlog.md punto 9 sigue así, sin regresiones:** productos (GET `/:id` y PATCH protegidos, resto del router sin `requireAuth`), compras, categorías, proveedores, clientes, pagos — todo coincide con el código.

**El parche de Sprint 4 nunca llegó a Órdenes de Servicio.** Dos cosas sin resolver, que no están en ningún backlog:

- **`POST /api/ordenes-servicio` no exige rol.** El propio comentario del archivo dice "Administrador y Empleado pueden registrar" citando HU-22 — correcto para el registro en general. Pero HU-27 (crédito) arranca "Como **Administrador**, quiero registrar una visita/orden de servicio 'a crédito'". El servicio (`crearOrden`) valida rol para el próximo mantenimiento y el precio de referencia, pero **no** para `tipoPago: 'Crédito'`: cualquier Empleado puede cargar una orden a crédito. Confirmado también en el frontend: `OrdenServicioScreen.tsx` no tiene ningún `esAdmin` alrededor del selector de tipo de pago. Es el mismo patrón de hueco que ya encontraron en Sprint 4 para Ventas/Compras/Clientes/Categorías — simplemente no se auditó acá.

- **`GET /api/ordenes-servicio` y `/historial` no tienen restricción de rol**, y en el Sidebar "Historial de servicios" no tiene `soloAdmin: true` (a diferencia de "Historial de ventas" e "Historial de compras", que sí lo tienen desde Sprint 4). Acá la situación es distinta a la anterior: HU-36 dice explícitamente "ni el historial/listado de ventas" y "compras" — **nunca menciona servicios**. No es un bug respecto a una HU incumplida, es un vacío: nadie decidió todavía si el historial de servicios debe tener la misma restricción que ventas/compras (saldo pendiente y montos de clientes, info similar). Conviene llevarlo al dueño, no asumir.

Nada de esto estaba en sprint-2 punto 5 ni en sprint-4 punto 9 — son hallazgos nuevos de esta pasada.

### 2. `npm run lint` y type-check

| | Sprint 5 (doc) | Ahora |
|---|---|---|
| **lint — errores** | 52 | **51** |
| `explicit-function-return-type` | 33 | 32 |
| `react-refresh/only-export-components` | incluido en "19 adicionales" | 8 |
| `no-unused-vars` | incluido en "19 adicionales" | 3 |
| `react-hooks/set-state-in-effect` | "una advertencia", sin contar como error | 6 (ahora error) |
| `react-hooks/refs` | incluido en "19 adicionales" | 2 |
| **typecheck** | no documentado | **0 errores** |

Es la misma deuda de siempre (anotaciones de tipo de retorno, variables sin usar, exports de componentes), nada roto funcionalmente. El típecheck sale limpio. Mayor concentración de errores: `AppDataContext.tsx` (10), `StockScreen.tsx` (7), scripts de seed (8+4).

### Resumen para el ítem de deuda técnica

"Emparejar el esquema de autenticación" sigue **parcialmente resuelto**: falta extender a Órdenes de Servicio (rol en crédito) y decidir el caso de Historial de Servicios — ninguno de los dos estaba contemplado en sprint-2 punto 5 ni sprint-4 punto 9.

