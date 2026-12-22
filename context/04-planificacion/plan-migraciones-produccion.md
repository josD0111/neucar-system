## Plan — Migraciones de base de datos en producción

### Contexto y problema

Hoy no existe ningún manejo de migraciones de schema en el ejecutable
empaquetado:

- `drizzle.config.ts` apunta `out` a `./src/main/db/migrations`, pero esa
  carpeta nunca se generó — no hay un solo archivo de migración en el
  repo.
- El flujo actual, documentado en el propio comentario de
  `drizzle.config.ts`, es `npx drizzle-kit push`: una herramienta de
  **desarrollo**, interactiva, que compara `schema.ts` contra la base y
  aplica los cambios directo. No es algo que corra dentro de la app
  empaquetada ni que el dueño del taller pueda ejecutar.
- `src/main/index.ts`, al arrancar en producción, solo llama a `initDb()`
  y `seedTiposServicio(db)` (siembra de datos, no de schema). No hay
  ningún `migrate()` ni lectura de `./migrations` en runtime.

Consecuencia concreta: `src/main/db/client.ts` ya documenta que la base de
producción vive en `app.getPath('userData')/neucar-db`, fuera de la
carpeta de instalación, precisamente para persistir entre actualizaciones.
Pero si un cambio de código modifica `schema.ts` (columna nueva, tabla
nueva, etc.) y se reinstala el ejecutable sobre esa misma base, el schema
que Drizzle espera no coincide con el que existe en disco: la primera
consulta que toque lo nuevo va a fallar con un error de SQL (columna o
tabla inexistente), no a migrarse sola.

Mientras el cambio de código no toque `schema.ts`, reinstalar funciona
sin problema — el riesgo es específico a cambios de schema. Pero el
proyecto ya tuvo uno reciente (A.1, sprint 6, usuarios del sistema) y va
a seguir teniendo otros, así que conviene resolverlo ahora, **antes** de
que la notebook del taller tenga datos reales — es el momento más barato
para hacerlo, porque el "baseline" (ver Paso 2) se resuelve sin conflicto
contra una base vacía.

### Opción elegida

Migraciones versionadas de Drizzle (`drizzle-kit generate`) + `migrate()`
corrida automáticamente al arrancar la app empaquetada. Se descartaron:

- **Backup manual + reset en cada actualización:** depende de que alguien
  se acuerde de hacerlo bien, sin supervisión, en la notebook del taller.
  Un olvido es pérdida total de datos. Es el tipo de proceso manual que el
  proyecto busca reemplazar (ver `README.md`: "reemplaza el cuaderno de
  papel").
- **Reconstrucción automática (dump+recreate+restore) al detectar schema
  distinto:** más robusto en teoría, pero bastante más ingeniería para un
  equipo de 2 personas en medio del MVP — no se justifica todavía frente a
  la opción estándar de Drizzle.

---

### Paso 0 — Preparar rama

Crear rama desde `dev/sprint06`, por ejemplo `feature/migraciones-db`, ya
que toca el arranque de la app (`main/index.ts`) y el empaquetado
(`electron-builder.yml`) — conviene revisarlo aislado antes de mergear,
igual que se hizo con la paleta azul.

---

### Paso 1 — Cambiar el flujo de desarrollo: de `push` a `generate`

A partir de este cambio, **ya no se usa más `drizzle-kit push`** para
tocar el schema de desarrollo (ni local ni, por supuesto, en producción).
El flujo pasa a ser:

1. Modificar `src/main/db/schema.ts`.
2. Correr `npx drizzle-kit generate` (con la config ya apuntando a
   `.data/pglite-dev`, no hace falta tocar `drizzle.config.ts` para
   esto). Esto compara el schema contra el historial de migraciones ya
   generadas y crea un archivo SQL nuevo en `src/main/db/migrations/`
   (más un snapshot interno en `migrations/meta/`).
3. Aplicar esa migración contra la base de desarrollo local (ver Paso 3 —
   la misma función `migrate()` que usa la app sirve para esto en un
   script o al levantar `npm run dev`).
4. Comitear el SQL generado junto con el cambio de schema. **A partir de
   ahora, un PR que modifique `schema.ts` sin su migración correspondiente
   debe rechazarse en la revisión** — es la garantía de que lo que corre
   en la notebook del taller coincide con lo que el código espera.

Esto es el cambio de proceso más importante para el equipo: cada
modificación de schema deja de ser "edito el `.ts` y pruebo", pasa a ser
"edito el `.ts`, genero la migración, la aplico en mi entorno, la
comiteo".

---

### Paso 2 — Baseline: resolver el desfasaje de la base ya creada con `push`

Como la base de desarrollo (y la de cualquiera que ya haya corrido la app)
fue creada con `push`, sin historial de migraciones, la primera
migración que genere `drizzle-kit generate` va a intentar crear tablas
que ya existen — fallaría si se corriera tal cual.

Antes de que exista una base real del taller (estamos a tiempo: todavía
no se compró la notebook, según `stack-tecnologico.md`), se hace una
única vez:

1. Borrar `.data/pglite-dev` en los entornos de desarrollo de ambos
   integrantes (son datos de prueba, no hay nada que conservar ahí).
2. Correr `npx drizzle-kit generate` contra el `schema.ts` actual
   (completo, tal como está hoy) para producir la migración inicial
   (`0000_...sql`) desde cero.
3. Validar que, al aplicarla con `migrate()` (Paso 3) sobre una base
   vacía, se recrean exactamente las mismas tablas que hoy genera
   `push` — comparar contra `diagrama-entidad-relacion.md` como
   referencia.

De esta forma la migración `0000` se convierte en el "estado cero" tanto
para desarrollo como para cualquier instalación futura (incluida la
notebook del taller, que arrancará siempre desde una base vacía y correrá
todas las migraciones en orden, empezando por esta).

---

### Paso 3 — Correr `migrate()` al arrancar la app

En `src/main/db/client.ts`, agregar una función que aplique las
migraciones pendientes contra `dbInstance`, usando el migrator que
Drizzle expone para el driver de PGlite (`drizzle-orm/pglite/migrator`).
Se llama una sola vez, dentro de `initDb()`, inmediatamente después de
crear el cliente y antes de devolverlo — así ningún otro código (rutas,
seeds) puede llegar a tocar la base con un schema desactualizado.

Puntos a resolver en la implementación:

- **Ruta de la carpeta de migraciones:** igual que `resolveDbPath()` ya
  distingue desarrollo/producción, hace falta una ruta análoga para
  encontrar `migrations/` en ambos casos. En desarrollo es simplemente la
  ruta del proyecto; en producción depende de cómo quede empaquetada (ver
  Paso 4) — probablemente relativa a `app.getAppPath()` o
  `process.resourcesPath`, a confirmar una vez empaquetado un build de
  prueba.
- **Idempotencia:** el migrator de Drizzle ya controla por su cuenta qué
  migraciones aplicó (tabla interna `drizzle.__drizzle_migrations` o
  similar, según el dialecto) — no hay que construir ese control a mano,
  pero sí verificar que el usuario de la base tenga permiso para crear esa
  tabla de control la primera vez (no debería ser un problema con PGlite,
  al no haber gestión de roles como en un Postgres servidor).
- **Manejo de errores:** si `migrate()` falla (por ejemplo, SQL inválido
  en una migración mal generada), la app no debe arrancar silenciosamente
  con un schema a medio aplicar. Debe cortar el arranque y mostrar un
  mensaje de error claro — a definir en una pantalla o diálogo simple de
  Electron (`dialog.showErrorBox`), ya que el dueño del taller no va a
  estar mirando la consola.
- **Log:** dejar constancia en consola (como ya hace `resolveDbPath` con
  la ruta de la base) de qué migraciones se aplicaron en ese arranque, útil
  para diagnosticar a distancia si algo falla en la notebook del taller.

---

### Paso 4 — Empaquetado: que las migraciones viajen con el ejecutable

`electron-builder.yml` excluye explícitamente `src/*` del paquete
(`'!src/*'`), y las migraciones SQL se generan dentro de
`src/main/db/migrations/`. Hace falta decidir una de estas dos:

- **(a)** Mover el destino de `drizzle-kit generate` fuera de `src/`
  (cambiar `out` en `drizzle.config.ts` a algo como
  `./resources/migrations`), aprovechando que `resources/` ya está en
  `asarUnpack` — mismo patrón que usan otros archivos que necesitan
  quedar legibles como archivos sueltos en el ejecutable final, no
  empaquetados dentro del `.asar`.
- **(b)** Dejarlas donde están y agregar una excepción puntual en `files`
  de `electron-builder.yml` (algo como
  `'src/main/db/migrations/**'`) más su propia entrada en
  `asarUnpack`.

Se prefiere la opción (a): mantiene la exclusión general de `src/*` sin
excepciones, y dentro del propio concepto de `resources/` como "archivos
que la app necesita leer como archivos en producción, no solo código
empaquetado" — que es exactamente lo que son las migraciones. Requiere
actualizar la referencia de ruta de desarrollo en el propio
`drizzle.config.ts` y en el Paso 3 si se elige este camino.

Validar con un build real (`npm run build:linux`) que los `.sql` quedan
presentes y legibles en la carpeta de instalación/AppImage resultante
antes de dar el paso por cerrado.

---

### Paso 5 — Probar el ciclo completo antes de dar por resuelto el plan

1. Instalar un build con el baseline (Paso 2) aplicado, sin datos.
2. Cargar datos de prueba (clientes, ventas, etc.).
3. Modificar `schema.ts` agregando una columna simple (sin impacto
   funcional, solo para la prueba) y generar su migración (Paso 1).
4. Generar un nuevo build e instalarlo **sobre el mismo perfil de
   usuario**, sin borrar `neucar-db`.
5. Confirmar al abrir la app: los datos cargados en el paso 2 siguen
   presentes, y la columna nueva existe en la base sin error.
6. Revertir el cambio de prueba del paso 3 (o dejarlo si se aprovecha
   para algo real) y documentar el resultado en este mismo archivo o en
   un acta de reunión, según corresponda.

---

### Pendiente de decisión entre el equipo

- Confirmar si se adopta la opción (a) o (b) del Paso 4 antes de
  implementar, ya que cambia dónde vive físicamente la carpeta de
  migraciones.
- Definir quién se encarga del Paso 2 (baseline), ya que requiere borrar
  `.data/pglite-dev` de ambos entornos de desarrollo — avisar antes de
  hacerlo para no perder datos de prueba que alguno de los dos quiera
  conservar.
