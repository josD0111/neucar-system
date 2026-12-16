El plan de acción general para el Sprint 06 es:

   Punto 1 — Cerrar sprint 05 (COMPLETO):
   actualizar backlogs con confirmaciones de la reunión, mover el ítem de
   precio a crédito a resuelto, documentar el pedido de seguimiento de
   producto, revisar el resto de
   context/ por si hay algo más que actualizar antes de dar el sprint 05
   por cerrado del todo (no llegamos a hacer una pasada final completa).

   Punto 2 — Auditoría de deuda técnica (Completo, revisar resultado-punto2-plan-preparcion-sprint06.md):
   - Releer middlewares de auth (requireAuth/requireRole) pantalla por
     pantalla / endpoint por endpoint, incluyendo las pantallas agregadas
     después de sprint04 (tipos de servicio, órdenes de servicio,
     historial, etc.), para actualizar el ítem de deuda técnica
     "emparejar el esquema de autenticación" (originado en
     sprint-2-backlog.md punto 5, parcheado parcialmente en sprint-4
     punto 9 para compras/productos/clientes-pagos/categorías-proveedores).
   - Correr `npm run lint` y type-check en app/ para tener el número
     actualizado de errores (la última referencia documentada son 52
     errores de sprint05, pueden haber cambiado).

   Punto 3 — Relevar flujo de usuarios actual:
   - Revisar app/scripts/crear-admin.mjs para ver qué tan cerca está de
     lo que se planea: usuario Administrador por defecto autogenerado
     al primer arranque + diálogo con la contraseña para copiarla +
     pantalla de gestión de usuarios (alta, cambio de contraseña) solo
     para admin.

   Punto 4 — Redactar context/03-gestion-proyecto/sprint-6-backlog.md:
   un ítem por punto de docs/02-planificacion/planificacion-sprint06.md
   (ya incluye el dashboard de ventas por período, agregado manualmente
   por mí), más el detalle del admin por defecto (ver
   desiciones-alcance.md sección 11.3), verificando cada ítem contra el
   código real antes de redactarlo (mismo criterio que usamos en
   sprint-5.2-backlog.md). Separar los ítems de mayor riesgo (seguimiento
   de producto, gestión de usuarios, auth) de los acotados.

   Punto 5 — Repartir el backlog entre los dos integrantes y arrancar
   daily scrum.

