## Plan — A.1: Gestión de usuarios del sistema

Decisiones ya cerradas con el dueño del código (ver hilo de diseño, sprint 6):

1. Siempre debe quedar al menos un Administrador activo en el sistema — se
   bloquea tanto el DELETE como la edición de rol que dejarían a 0.
2. Sin contraseña por defecto de ningún tipo (ni fija ni generada): al
   detectar que no hay usuarios, la app muestra una pantalla de **setup
   inicial** donde el dueño define su propio usuario y contraseña de
   Administrador. Reemplaza por completo al seed de usuarios y al diálogo
   de "mostrar contraseña generada" que se había planteado al principio.
3. El rol de un usuario ya creado se puede editar después (Empleado ↔
   Administrador), salvo que eso deje al sistema sin ningún Administrador
   (ver punto 1).

No hace falta tocar `schema.ts`: la tabla `usuarios` (`id`, `nombre`,
`usuarioLogin` único, `contrasena`, `rol`) ya alcanza para todo esto. Sin
cambios de esquema no hace falta correr `drizzle-kit push` para este punto.

---

### Paso 0 — Preparar rama

Crear rama desde `dev/sprint06`, ej. `feature/gestion-usuarios`: toca backend
y frontend a la vez, conviene aislarlo en su propio PR.

---

### Paso 1 — Backend: sacar el seed de usuarios, agregar detección de "sistema sin usuarios"

- `db/seed.ts`: eliminar `USUARIOS_INICIALES` y `seedUsuarios` entero (ya no
  se crea ningún usuario automáticamente). `seedTiposServicio` no se toca.
- `main/index.ts`: sacar el `import { seedUsuarios, ... }` y la llamada
  `await seedUsuarios(db)` (línea ~221).
- `services/auth.ts`: agregar `contarUsuarios(db)` y
  `contarAdministradores(db)` (ambas con `db.select({ total: count() })`,
  mismo patrón que ya usa `seed.ts`). Las va a necesitar tanto el endpoint
  de setup inicial como las validaciones del Paso 2.

---

### Paso 2 — Backend: funciones de dominio en `services/auth.ts`

Agregar, todas reusando `hashContrasena`/`verificarContrasena` ya
existentes:

- `crearUsuario(db, { nombre, usuarioLogin, contrasena, rol })` → inserta y
  devuelve el usuario creado (sin la contraseña).
- `cambiarContrasena(db, id, contrasenaNueva)`.
- `editarUsuario(db, id, { nombre?, usuarioLogin?, rol? })` — antes de
  aplicar un cambio de `rol` de `'Administrador'` a `'Empleado'`, verifica
  con `contarAdministradores` que no sea el último; si lo es, devuelve un
  error de dominio (ej. lanzar un error tipado o devolver
  `{ ok: false, motivo: 'ultimo-admin' }`, a definir con el mismo criterio
  que ya usan las rutas existentes para errores de negocio vs. errores de
  validación).
- `eliminarUsuario(db, id)` — misma verificación: si el usuario a borrar es
  Administrador y es el único, rechaza.

La validación de "no te podés borrar a vos mismo" queda en el router (Paso
3), no acá: es una regla de la petición (quién la hizo), no del dominio.

---

### Paso 3 — Backend: rutas

**`auth.ts` (rutas públicas, nuevas, sin `requireAuth`):**

- `GET /api/auth/estado` → `{ hayUsuarios: boolean }`, usando
  `contarUsuarios`. La consulta el renderer antes de decidir entre mostrar
  el login o el setup inicial.
- `POST /api/auth/setup-inicial` → recibe `{ nombre, usuarioLogin,
  contrasena }`. Antes de crear, vuelve a chequear `contarUsuarios() === 0`
  (no confiar solo en que el renderer haya mostrado la pantalla correcta —
  mismo criterio que ya aplica `requireRole` en el resto de la app: la
  validación de negocio vive en la API, no solo en la interfaz). Si ya hay
  usuarios, devuelve 409/400. Si no, crea con `crearUsuario(..., rol:
  'Administrador')` y devuelve `{ token, usuario }` (logueando directo,
  mismo shape que devuelve `login`, para no tener que loguear aparte justo
  después de crear la cuenta).

**Router nuevo `routes/usuarios.ts`** (mismo patrón que `categorias.ts`/
`marcas.ts`), montado en `server.ts` como `app.use('/api/usuarios',
usuariosRouter(db))`, **todas las rutas con `requireAuth` +
`requireRole('Administrador')`**:

- `GET /` → listar usuarios (`id`, `nombre`, `usuarioLogin`, `rol` — nunca
  la contraseña).
- `POST /` → crear usuario (`nombre`, `usuarioLogin`, `contrasena`, `rol`).
  Capturar violación de unicidad de `usuarioLogin` (constraint `.unique()`
  en el schema → código Postgres `23505`), mismo criterio que ya usa
  `esViolacionFk` en `categorias.ts` para el `23503`, para devolver un
  mensaje claro ("Ya existe un usuario con ese nombre de usuario") en vez
  de un 500.
- `PUT /:id` → editar `nombre`/`usuarioLogin`/`rol`. Si el cambio de rol
  deja sin Administradores, responder 400 con mensaje explícito.
- `PUT /:id/contrasena` → cambiar solo la contraseña (ruta separada para no
  mezclar la validación de "contraseña nueva" con la de los otros campos).
- `DELETE /:id` → antes de llamar a `eliminarUsuario`, comparar `id` contra
  `req.usuario.id` y rechazar con 400 si es el propio usuario logueado
  ("No podés eliminar tu propio usuario"). Después, mismo chequeo del
  último Administrador que en `PUT /:id`.

Validación de largo/formato de `contrasena` en las tres rutas que la
reciben (crear, setup inicial, cambiar contraseña): mínimo razonable (ej. 6
caracteres) ya que hoy no hay ninguna regla de complejidad en el sistema —
a definir el número exacto, no es una decisión técnica.

---

### Paso 4 — Frontend: pantalla de setup inicial

- `screens/SetupInicialScreen.tsx` (nueva): formulario con nombre, usuario
  y contraseña (+ confirmación de contraseña, validada en el cliente antes
  de enviar). Al enviar, `POST /api/auth/setup-inicial` y, si sale bien,
  guarda el token igual que hace `AuthContext` en un login exitoso (ver
  `iniciarSesion` en `AuthContext.tsx`) para entrar directo al sistema sin
  pedir login de nuevo.
- `AuthContext.tsx`: agregar estado `hayUsuarios: boolean | null` (`null`
  mientras se consulta). En el mismo `useEffect` donde hoy se restaura la
  sesión guardada (líneas ~61-75), si no hay token guardado, consultar
  `GET /api/auth/estado` antes de terminar `cargando`.
- `App.tsx`, en `Contenido()` (línea ~92): si `!usuario` y `hayUsuarios ===
  false`, mostrar `<SetupInicialScreen />` en vez de `<LoginScreen />`.

---

### Paso 5 — Frontend: pantalla de gestión de usuarios

- `components/Sidebar.tsx`: nuevo ítem `{ id: 'usuarios', label:
  'Usuarios', soloAdmin: true }` (mismo patrón que los demás `soloAdmin`,
  línea ~32 en adelante).
- `screens/UsuariosScreen.tsx` (nueva): tabla de usuarios (`GET
  /api/usuarios`) con nombre, usuario, rol y acciones por fila (editar
  rol/nombre/usuario, cambiar contraseña, eliminar). Formulario de alta
  (nombre, usuario, contraseña, rol) arriba o en un modal con el componente
  compartido `Modal.tsx` (igual que se migró en B.3.2, no repetir el
  overlay a mano).
  - Fila del propio usuario logueado (`usuario?.id` de `useAuth()`): sin
    botón de eliminar (ya lo bloquea el backend, pero no tiene sentido
    ofrecer la acción en la UI para después mostrar el error).
  - Si falla una edición/eliminación por la regla del último Administrador,
    mostrar el mensaje que devuelve el backend tal cual (ya pensado para
    leerse directo).
- `App.tsx`: agregar `{pantalla === 'usuarios' && <UsuariosScreen />}` junto
  a las demás pantallas (línea ~85 en adelante).

---

### Paso 6 — Revisión manual

1. Base de datos vacía (borrar `.data/pglite-dev` en desarrollo) → arrancar
   la app → debe aparecer el setup inicial, no el login.
2. Crear el primer Administrador → debe entrar directo al sistema logueado.
3. Desde Usuarios: crear un Empleado, cambiarle la contraseña, cambiarlo a
   Administrador y de vuelta a Empleado.
4. Intentar eliminar al único Administrador restante (dejando solo
   Empleados) → debe rechazarlo. Igual probar degradarlo a Empleado por
   edición de rol.
5. Intentar eliminar el propio usuario logueado → debe rechazarlo.
6. Crear un usuario con un `usuarioLogin` ya existente → mensaje claro, no
   un error genérico de servidor.
7. Cerrar sesión y volver a loguearse con un usuario editado (nombre de
   usuario y/o contraseña cambiados) para confirmar que el cambio quedó
   persistido.
