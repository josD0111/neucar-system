## Plan — Responsividad de la interfaz a distintas resoluciones de pantalla

*Origen: no es un ítem del backlog de ningún sprint todavía. Surgió al
revisar capturas de la app en 1280x720, 1024x576 y 960x720 (ver
`sprint-6-backlog.md`) y notar que el sistema no se adapta: se ve
comprimido o se corta en resoluciones menores a la de desarrollo. Este
documento es el plan para llevar el tema a una reunión de equipo y después
implementarlo — no asume todavía en qué sprint entra.*

### Por qué esto importa

Hoy el sistema fue construido y probado en una sola resolución de
referencia (~1280x720). Nadie decidió una estrategia responsiva: cada
pantalla usa anchos fijos en píxeles donde a quien la escribió le pareció
razonable en ese momento. Esto funciona mientras el taller use la misma
PC con la misma pantalla, pero no están garantizados ninguno de esos dos
supuestos a futuro (cambio de equipo, pantalla más chica, otra
instalación). No es una corrección cosmética: es una propiedad básica que
le falta al sistema.

---

### Paso 0 — Preparar rama

Crear rama desde `dev/sprint06` (o la que esté activa cuando se tome este
ítem), por ejemplo `feature/responsividad`. Es un cambio transversal que
toca muchos archivos de forma chica cada uno — conviene un PR aislado,
revisable por partes (ver Paso 6, se puede dividir en commits por capa).

---

### Diagnóstico — 4 problemas independientes

Confirmado con `grep` sobre todo `app/src/renderer/src`: **cero
coincidencias de `@media` en todo el proyecto**, ni en `.css` ni en
`.tsx`. No hay ninguna regla que reaccione al tamaño de ventana. A partir
de ahí, cuatro causas concretas:

**1. La ventana no respeta su propio mínimo declarado**
`app/src/main/index.ts`: se crea con `minWidth: 1000, minHeight: 600`
(línea 122-123), pero al mostrarse se hace
`mainWindow.setBounds(screen.getPrimaryDisplay().workArea)` (línea 175)
sin comparar contra ese mínimo. Si la pantalla real es más chica que
1000x600 (como en las capturas de 960x720), la ventana queda por debajo
de lo que el propio código dice que necesita para verse bien.

**2. Factor de agrandado fijo (1.15x) que no conoce el tamaño de pantalla**
`App.tsx`, línea 115: `const ESCALA = 1.15`, aplicado siempre vía
`transform: scale()` (ver `EscalaApp`, líneas 127-142) sin importar el
espacio disponible. Fue la solución al pedido de "letra más grande"
(sprint 2), pero al ser una constante, en pantallas chicas pide un 15%
más de espacio justo cuando hay menos — empeora el problema en vez de
ser neutral.

**3. Sidebar de ancho fijo, sin mecanismo de colapso**
`tokens.css`, línea 48: `--sidebar-width: 220px`. Se usa tal cual en
`Sidebar.tsx` (línea 83) para un `<aside>` con `flexShrink: 0` — nunca se
angosta ni se oculta, sin importar el ancho de ventana.

**4. Anchos fijos en píxeles repartidos por pantallas y componentes**
22 casos con valores ≥160px en 13 archivos (ver tabla completa en el
Paso 5), más un patrón recurrente: las filas de filtros/formularios usan
`display: 'flex'` **sin** `flexWrap: 'wrap'` (confirmado en
`ProveedorScreen.tsx` y el mismo patrón se repite en los demás listados
abajo) — varios campos de ancho fijo puestos en fila, sin permiso para
bajar a la línea siguiente cuando no entran.

Nota aparte, no es un problema de responsividad pero sí de mantenimiento:
`estiloInput` (el objeto base de estilo de los `<input>`) está **duplicado
en cada archivo** (`CategoriaScreen.tsx`, `ClienteScreen.tsx`,
`HistorialComprasScreen.tsx`, etc.), no importado de un lugar común. Esto
no bloquea este plan, pero significa que cualquier ajuste al estilo base
de los inputs hay que repetirlo archivo por archivo — se podría
aprovechar este trabajo para extraerlo a un módulo compartido, a decidir
en el Paso 1 si entra en el alcance o se deja para después.

---

### Paso 1 — Decisiones de equipo (resuelto 21/12/2026)

1. **Resolución mínima a soportar: 800x600** (acordado con el equipo).
   Reemplaza el 1000x600 que estaba declarado pero no se cumplía.
2. **Comportamiento del sidebar: opción (a).** Se angosta
   proporcionalmente con `clamp()`, sin cambiar contenido ni agregar
   íconos. Las opciones (b)/(c) (colapso a íconos / menú hamburguesa)
   quedan descartadas por ahora — se reconsideran si en el futuro
   necesitan soportar pantallas bastante más chicas que 800px.
3. **Zoom configurable por usuario: Opción A — configuración local de la
   máquina** (no por cuenta de usuario). Se guarda en el propio equipo
   (no requiere tocar la tabla `usuarios` ni migración de base de datos);
   si en el futuro hace falta que sea por cuenta, se migra ese valor
   desde ahí. *(Implementación detallada en el Paso 3.1.)*
4. **Alcance temporal: Bloque C**, sumado al backlog de sprint 6 (ver
   `sprint-6-backlog.md`), independiente de los Bloques A y B.

---

### Paso 2 — Capa 1: corregir el límite de ventana (`main/index.ts`) ✅

**Hecho** en `feature/responsividad`. `minWidth`/`minHeight` pasaron de
1000x600 a **800x600** (decisión del Paso 1.1), y `ready-to-show` ahora
fuerza ese mínimo real con `Math.max()` contra el `workArea` del sistema,
en vez de confiar ciegamente en `setBounds(areaUtil)`.

---

### Paso 3 — Capa 2: zoom configurable por el usuario (`App.tsx`)

Según la decisión del Paso 1.3 (Opción A), **no** se trata de desactivar
el zoom automáticamente por tamaño de ventana, sino de dejar de usar una
constante fija y permitir que la persona lo ajuste, guardado en la
máquina. Boceto:

```ts
// Antes: const ESCALA = 1.15 (constante fija)
// Ahora: estado persistido localmente, con 1.15 como valor por defecto
// (igual que hoy) para no cambiar el comportamiento sin que nadie lo pida.
const ESCALA_POR_DEFECTO = 1.15
const CLAVE_STORAGE = 'neucar:escala-interfaz'

function leerEscalaGuardada(): number {
  const valor = localStorage.getItem(CLAVE_STORAGE)
  const numero = valor ? Number(valor) : ESCALA_POR_DEFECTO
  // Nunca confiar ciegamente en localStorage (puede estar corrupto o
  // editado a mano): validar rango antes de aplicar.
  return Number.isFinite(numero) && numero >= 0.9 && numero <= 1.3
    ? numero
    : ESCALA_POR_DEFECTO
}

function useEscalaInterfaz(): [number, (n: number) => void] {
  const [escala, setEscalaState] = useState(leerEscalaGuardada)
  const setEscala = (n: number): void => {
    localStorage.setItem(CLAVE_STORAGE, String(n))
    setEscalaState(n)
  }
  return [escala, setEscala]
}
```

`EscalaApp` deja de usar la constante `ESCALA` y recibe el valor de
`useEscalaInterfaz()` como prop, recalculando `ESCALA_INVERSA` a partir de
ese valor en cada render (no es una constante de módulo, pasa a ser
dependiente del estado).

**Dónde va el control en la UI:** un selector de 3 opciones (Pequeña /
Normal / Grande, mapeadas a valores fijos ej. 1 / 1.15 / 1.3 — nada de
slider continuo, para no tener que probar infinitos valores intermedios).
Falta decidir en qué pantalla vive este control — candidatos: un ícono en
el sidebar (abajo, cerca de "Cerrar sesión") o dentro de la pantalla
"Usuarios" aunque no sea por-usuario. *(Pendiente — a definir, no bloquea
el resto del plan.)*

Importante: esto **no** reemplaza ni modifica el mecanismo ya documentado
de por qué se usa `transform: scale()` y no el zoom nativo de Electron
(ver el comentario largo en `main/index.ts`) — sigue siendo el mismo
mecanismo, solo que el número deja de estar hardcodeado.

Igual que la Capa 1, esto es más que un cambio de una línea (la constante
pasa a ser estado reactivo leído de `localStorage`), y falta validar con
la nota de `App.tsx` sobre por qué se evitó el zoom nativo de Electron
(bug de recorte, ver comentario largo en `main/index.ts`) —
`transform: scale()` con un valor que cambia en caliente no debería
reintroducir ese bug porque sigue sin pasar por el pipeline de zoom de
Chromium, pero hay que probarlo explícitamente (Paso 6) antes de darlo
por cerrado.

---

### Paso 4 — Capa 3: sidebar responsivo (`tokens.css`) ✅

**Hecho** en `feature/responsividad`, según decisión del Paso 1.2
(opción a). Único cambio, en `tokens.css`:

```css
--sidebar-width: clamp(160px, 18vw, 220px);
```

No se tocó `Sidebar.tsx` — solo el token. Nota de verificación: el
`<aside>` del sidebar **no** usa `position: fixed` (se sacó en una
corrección anterior, ver comentario en `Sidebar.tsx`), así que `vw` acá
no reproduce el bug ya documentado de `vw`/`%` dentro de `<EscalaApp>`
(ese bug era específico de elementos `position: fixed`, ver el comentario
largo en `Modal.tsx`). Si en el futuro se decide pasar a colapsar a
íconos (opción b, descartada por ahora), eso sí es un cambio estructural
de `Sidebar.tsx` y conviene tratarlo como un ítem aparte.

---

### Paso 5 — Capa 4: anchos fijos y filas sin wrap, pantalla por pantalla

Este es el paso de mayor volumen (no de mayor dificultad por caso). Lista
completa de los anchos fijos ≥160px encontrados, agrupados por tipo:

**Contenedores/tarjetas (mayor riesgo de desbordar en pantallas angostas —
revisar primero):**

| Archivo | Línea | Valor | Qué es |
|---|---|---|---|
| `LoginScreen.tsx` | 48 | 320 | Tarjeta de login |
| `SetupInicialScreen.tsx` | 73 | 360 | Tarjeta de setup inicial |
| `CompraScreen.tsx` | 202 | 400 | Buscador de producto |
| `CompraScreen.tsx` | 347 | 440 | Panel de ítem |
| `VentaScreen.tsx` | 631 | 440 | Panel de ítem |

Para estos, aplicar el mismo patrón que ya usa `VentaScreen.tsx:476`
(`width: 'min(560px, 90vw)'`) — reemplazar el número fijo por
`min(Npx, 90vw)` o similar, así nunca pide más ancho del que la ventana
tiene.

**Campos de formulario/filtro (riesgo real si la fila no hace `wrap`, no
tanto por el campo individual):**

| Archivo | Líneas | Valores |
|---|---|---|
| `CategoriaScreen.tsx` | 127 | 220 |
| `HistorialComprasScreen.tsx` | 202 | 220 |
| `ProveedorScreen.tsx` | 126, 137 | 220, 200 |
| `TiposServicioScreen.tsx` | 160, 330, 341 | 220, 300, 160 |
| `OrdenServicioScreen.tsx` | 723, 773, 806, 904 | 160, 210, 210, 160 |
| `MarcaScreen.tsx` | 30 | 220 |
| `FormularioEdicionProducto.tsx` | 116 | 200 |
| `FormularioEdicionProveedor.tsx` | 77, 85 | 220, 200 |
| `FormularioProductoNuevo.tsx` | 168 | 200 |

Para estos, el arreglo de mayor impacto por menor esfuerzo es agregar
`flexWrap: 'wrap'` al contenedor `display: 'flex'` que los agrupa (como
el de `ProveedorScreen.tsx` línea 117) — así, en vez de desbordar
horizontalmente, los campos bajan a una segunda fila cuando no entran.
Es un cambio de una palabra por archivo, repetido ~9 veces. El ancho fijo
de cada campo individual (200-220px) puede quedar como está: para un
campo de texto corto, un ancho fijo razonable no es en sí mismo un
problema de responsividad, mientras la fila pueda romper línea.

**Casos puntuales (menor prioridad, revisar si da tiempo):**

| Archivo | Línea | Valor | Nota |
|---|---|---|---|
| `StockScreen.tsx` | 444 | 180 | Ancho de columna dentro de una tabla ya `width: '100%'` — bajo riesgo |
| `SelectorBuscable.tsx` | 378 | 220 | Caja de un selector desplegable |

---

### Paso 6 — Verificación

1. **Resoluciones a probar** (cubren el rango de las capturas ya vistas
   más un margen): 1280x720, 1024x576, 960x720, y la mínima que se
   defina en el Paso 1.1. Para simular estas resoluciones sin depender
   de una pantalla física, redimensionar la ventana de Electron en modo
   `npm run dev` (temporalmente con un `minWidth`/`minHeight` más bajo
   en `main/index.ts` mientras se prueba, revertido después) o con las
   herramientas de desarrollo de Chromium (`Ctrl+Shift+I`, modo
   responsive).
2. **Qué mirar en cada resolución:** que ninguna pantalla obligue a
   scroll horizontal fuera de las tablas que ya lo tienen previsto
   (`main` en `App.tsx` ya tiene `overflowX: 'auto'` como red de
   seguridad, pero no debería activarse en el uso normal), que los
   formularios con filas de filtros no corten campos, y que el botón
   "Cerrar sesión" del sidebar siga visible/alcanzable con scroll (ya
   hubo un bug de esto, ver comentario en `Sidebar.tsx`).
3. **Hardware:** igual que en `plan-cambiar-paleta-azul.md` — con el
   Celeron N3060 y 4GB de RAM, evitar tener Electron + editor + Chromium
   DevTools + navegador aparte simultáneamente; probar con la app sola
   para que el HMR de Vite no se sienta lento y no confundir lentitud de
   la máquina con un problema real de la interfaz.

---

### Definición de hecho de este plan

- Paso 1 (decisiones) cerrado y volcado en `desiciones-alcance.md` o
  donde el equipo registre decisiones de producto.
- Capas 1 a 4 implementadas según lo decidido.
- Verificado manualmente en las resoluciones del Paso 6, sin scroll
  horizontal inesperado ni contenido cortado.
- `npm run lint` y `npm run typecheck` en 0 (misma vara que el resto del
  proyecto, ver `plan-gestion-proyecto.md`, sección 5).
