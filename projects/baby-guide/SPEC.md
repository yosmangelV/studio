# baby-guide: Spec técnica "Parto 0.1"

**Fase 3** · 18 dic 2026. Contador de contracciones con aviso según un criterio configurable, guía de cuándo acudir al hospital y botones de llamada. Nivel de despliegue 1 (demo): sin distribución ni tiendas. El contexto de producto y las preguntas `P-xx` están en el repo privado.

## Decisiones cerradas

| Tema | Decisión |
|---|---|
| Frontend | Angular 21 standalone, signals, OnPush (reglas de `CLAUDE.md`) |
| UI | Componentes del design-system (`projects/design-system`). Sin Ionic |
| Nativo | Ninguno por ahora (P-01: web primero). Vibración y pantalla activa con APIs web (Vibration API, Screen Wake Lock API) detrás de interfaces en `core/`, para poder cambiarlas por Capacitor después sin tocar features. Ver ADR [0007](../../docs/decisions/0007-baby-guide-pwa-first.md) |
| Storybook | Todo componente de interfaz tiene story con todas sus variantes, en claro y oscuro |
| Plataformas | PWA instalable (manifest y `@angular/service-worker`), abierta en el navegador del móvil o añadida a la pantalla de inicio. Sin builds nativos mientras P-01 sea web |
| Backend | Ninguno. Sin cuentas, sin red, sin telemetría |
| Persistencia | Solo en el dispositivo, detrás de una interfaz (`SessionStore`) |
| Contenido | Datos estáticos tipados en el código, con fuente y estado de revisión |
| Tests | Vitest. El dominio se prueba sin Angular |
| Estilos | Tokens del design-system + `tokens.baby-guide.scss` para la marca. Dark mode obligatorio (uso de madrugada) |

Por qué sin Ionic: si la interfaz sale del design-system, a Ionic solo le quedarían navegación y estilos, que chocan con los tokens y con `test:contrast`. Lo nativo que hace falta (instalar, vibrar, pantalla activa) lo dan la PWA y las APIs web, y más adelante Capacitor por sí solo si se pasa a nativo. Coste asumido: las tareas de interfaz llevan algo más de trabajo por las stories; a cambio, cada pantalla se revisa en Storybook antes de llegar al móvil y los componentes nuevos sirven a otras apps.

Dónde va cada componente:

- **Reutilizable** (sirve a otras apps): design-system, en `atoms`, `molecules` u `organisms`, exportado en `public-api.ts`.
- **Propio de baby-guide**: `projects/baby-guide/src/app/shared/`, con su story bajo el título `Baby Guide/...`. Storybook incluye `projects/baby-guide/**/*.stories.ts` (T-06).

## Arquitectura

```
projects/baby-guide/src/app/
├── core/                      ← SessionStore (interfaz + adaptador), Haptics y KeepAwake (interfaz + adaptador web), contenido estático
│   └── domain/                ← TypeScript puro, sin Angular. Tipos, reducer, estadísticas, criterio
├── layout/                    ← shell de la app
├── features/                  ← lazy, cada una con su `<feature>.routes.ts`
│   ├── counter/               ← pantalla del contador
│   │   ├── data-access/       ← facade con signals (usa core/domain y SessionStore)
│   │   └── ui/                ← dumb: display del contador, progreso del criterio
│   ├── guide/                 ← guía "Cuándo ir al hospital"
│   │   └── ui/
│   └── settings/              ← criterio, teléfono, semanas de gestación
│       ├── data-access/
│       └── ui/
└── shared/                    ← dumb, con story, usado por varias features: tarjeta "es momento de ir"
```

Flujo: la UI llama a la facade; la facade aplica el reducer del dominio, guarda en `SessionStore` y expone `computed()` con estadísticas y estado del criterio. Un tick cada 30 s recalcula el criterio aunque no haya contracciones nuevas.

## Modelo de dominio

```ts
type EpochMs = number;

interface Contraction { id: string; start: EpochMs; end: EpochMs | null } // end null = en curso

interface Criterion {
  minCount: number;    // contracciones por ventana. Defecto 2
  windowMin: number;   // tamaño de la ventana en minutos. Defecto 10
  sustainMin: number;  // tiempo sostenido en minutos. Defecto 120
}

interface Settings {
  criterion: Criterion;
  hospitalPhone: string | null; // sin valor por defecto: no está en la guía publicada
  gestationWeeks: number | null;
}

interface Session { id: string; contractions: Contraction[]; alertShownAt: EpochMs | null }

type CriterionStatus =
  | { kind: 'not-met'; blocksMet: number; blocksNeeded: number }
  | { kind: 'met'; since: EpochMs };
```

Presets: `DEFAULT` = 2/10/120. `PRETERM` = 2/10/60 (se propone con menos de 37 semanas). Los valores y su fuente se confirman en P-02. Validación: enteros, `minCount` 1 a 10, `windowMin` 1 a 60, `sustainMin` múltiplo de `windowMin` y 10 a 240.

### Regla del criterio (definición exacta)

Evaluado en el instante `now`:

1. Se divide el intervalo `[now - sustainMin, now)` en `sustainMin / windowMin` bloques consecutivos de `windowMin` minutos, alineados a `now`. Con el defecto: 12 bloques de 10 min.
2. Cada bloque es semiabierto `[inicio, fin)`. Una contracción cuenta en el bloque donde cae su `start`. Una contracción en curso (`end = null`) cuenta.
3. Dos condiciones, evaluadas en un instante `t`:
   - `bloquesCumplen(t)`: **todos** los bloques de `[t - sustainMin, t)` tienen al menos `minCount` contracciones.
   - `entrada(t)`: `bloquesCumplen(t)` **y** la serie dura ya el tiempo sostenido completo, `t - inicioSerie(t) >= sustainMin`. La serie es la racha de bloques consecutivos que cumplen, contando hacia atrás desde `t` con la misma rejilla de `windowMin` alineada a `t` y prolongada más allá de la ventana si hace falta; `inicioSerie(t)` es el `start` más antiguo del bloque más antiguo de esa racha. Así no cuentan contracciones aisladas anteriores a la serie (caso L), y una serie que empezó antes de `t - sustainMin` cumple (caso D). Sin esta condición, con contracciones en los minutos 0, 5, ..., 115, los bloques alineados a `t0 + 119 min` ya cumplirían (caso B).

   El criterio está `met` en `now` si existe un instante `t <= now` con `entrada(t)` y `bloquesCumplen` se mantiene en todo `[t, now]`; `since` es el primer `t` así de esa racha. Es decir, la duración de la serie solo se exige para entrar, y luego basta con que la ventana siga cumpliendo. Sin esto, al moverse la rejilla con `now` el inicio de una serie regular puede salir del bloque más antiguo y el estado alternaría (caso M). Se calcula sin estado: como `bloquesCumplen` solo cambia en los instantes de la regla 6, basta recorrer hacia atrás desde `now` esos instantes mientras `bloquesCumplen` siga siendo cierto, buscando alguno con `entrada`.
4. `blocksMet` es el número de bloques consecutivos más recientes que cumplen (para mostrar progreso: "8 de 12 bloques").
5. `evaluateCriterion` es pura y no conoce la sesión. El registro del aviso lo hace `recordAlert(session, status)` del reducer de sesión (T-02): si `status` es `met` y `alertShownAt` es `null`, guarda `status.since`; en cualquier otro caso devuelve la sesión sin cambios. Si después deja de cumplirse, el estado vuelve a `not-met`, pero el aviso ya mostrado queda registrado. `recordAlert` significa "el aviso ya se mostró", así que la facade solo lo llama **después** de mostrar la tarjeta y vibrar, tanto en el tick como en las evaluaciones que provoca una acción del usuario (registrar, deshacer o borrar una contracción). Después persiste la sesión.
6. **Entre ticks:** `met` puede durar menos que el intervalo del tick (30 s), por ejemplo cuando se cumple justo en el límite de un bloque y el instante siguiente un bloque pierde una contracción. Los cambios solo pueden ocurrir alrededor de los límites `b = start + k * windowMin` de cada contracción (`k` entero, `k >= 0`; dentro de un intervalo de un tick hay como mucho uno por contracción). Como los bloques son semiabiertos, una contracción entra en un bloque o sale de él justo **después** de `b` (en `b + 1` ms, la precisión de `EpochMs`), mientras que la condición de duración de `entrada` se cumple ya **en** `b`. Por eso los instantes candidatos son `b` y `b + 1` para cada límite. `firstMetBetween(contractions, criterion, from, to)` evalúa la regla en `from + 1` ms, en cada candidato dentro de `(from, to]` y en `to`, y devuelve el primero que da `met`, o `null`. `from + 1` cubre el caso en que el criterio ya se cumple al empezar el intervalo y no hay ningún límite dentro. La búsqueda hacia atrás de la regla 3 usa los mismos candidatos, así que `since` es el primer milisegundo real de cumplimiento (caso N). En cada tick la facade lo llama con el intervalo desde el tick anterior y, si devuelve un instante y `alertShownAt` es `null`, muestra el aviso, evalúa el criterio en ese instante (`evaluateCriterion(contractions, criterion, instante)`, que da `met` con su `since`) y pasa ese estado a `recordAlert`, aunque en `now` ya no se cumpla. Así `recordAlert` siempre recibe un `CriterionStatus` y guarda `since`, como dice la regla 5. Si `alertShownAt` ya tiene valor, no vuelve a mostrar la tarjeta ni a vibrar.

Hipótesis (P-02): "sostenido" significa sin ningún bloque por debajo del mínimo (sin tolerancia). Si se confirma otra cosa, solo cambia `evaluateCriterion`.

## Tareas

Dominio primero, sin interfaz. T-01 a T-05 deben estar en verde antes de empezar T-06. Mientras el proyecto no esté en `angular.json` (T-06), los tests se ejecutan con `npx vitest run --root projects/baby-guide/src/app/core/domain` (T-01 a T-04) y `npx vitest run --root projects/baby-guide/src/app/core` (desde T-05, incluye el dominio); el workflow `ci-baby-guide.yml` (T-01) corre este último y el chequeo de tipos. T-06b va antes de las pantallas. Toda tarea de interfaz cumple además: OnPush, signals, tokens, AA y story con variantes en claro y oscuro.

| Id | Tarea | Criterio de aceptación |
|---|---|---|
| T-01 (hecha) | Tipos, presets y `validateCriterion` | Defectos 2/10/120; valores fuera de rango devuelven error tipado, nunca excepción |
| T-02 (hecha) | Reducer de sesión: `createSession`, `startContraction`, `endContraction`, `undoLast`, `removeContraction`, `recordAlert` | Funciones puras. No permite dos contracciones en curso ni `end < start`. `recordAlert` cumple la parte de `alertShownAt` del caso F |
| T-03 (hecha) | Estadísticas: último intervalo, intervalo medio y duración media en la última ventana | Con menos de 2 contracciones, el intervalo es `null`, no 0 |
| T-04 (hecha) | `evaluateCriterion(contractions, criterion, now)` y `firstMetBetween(contractions, criterion, from, to)` | Pasan los casos A a N (en F, solo el resultado `not-met`) |
| T-05 (hecha) | `SessionStore` con adaptador `localStorage` (esquema versionado) | Al reabrir la app se recupera la sesión; un JSON corrupto no rompe el arranque (sesión nueva y aviso) |
| T-06 | Scaffold: proyecto `baby-guide` en `angular.json` con target `test` (Vitest), PWA (`manifest.webmanifest`, iconos y `ngsw-config.json` con `@angular/service-worker`), `design.md`, `tokens.baby-guide.scss` y `contrast.config.json` del producto; ruta de stories de baby-guide en `.storybook/main.ts`; `InjectionToken` de `SessionStore`. Sin Capacitor (P-01) | `ng build baby-guide` pasa y genera `ngsw.json` y el manifest; `nx test baby-guide` corre los tests de `core/`; `npm run test:contrast` incluye el producto; Storybook muestra la sección "Baby Guide"; `ci-baby-guide.yml` pasa a `nx test baby-guide` |
| T-06b | Design-system: Button tamaño `xl`, molécula `Notice` (info y aviso), organismo `EmergencyBar` (botones de llamada) | Cada uno con story de todas sus variantes en claro y oscuro, exportado en `public-api.ts`, `test:contrast` en verde |
| T-07 | Pantalla contador con Button `xl`, StripedList, `CounterDisplay` y `CriterionProgress` | Stories de `CounterDisplay` y `CriterionProgress` (vacío, en curso, cumplido); botón de 88 px mínimo; tras 2 contracciones muestra intervalo y duración media; `Notice` visible junto al progreso: criterio pendiente de confirmar con la matrona (P-02) |
| T-08 | `EmergencyBar` fija con 112, teléfono del hospital (`tel:`) y botón "Señales de alarma" | Visible en todas las pantallas; un toque abre la llamada, y el botón de señales abre la lista de T-09 sin salir de la pantalla actual. Sin teléfono configurado, el botón lleva a Ajustes (variante en la story). **Mientras T-09 y T-10 no existan:** el botón "Señales de alarma" no se muestra, y sin teléfono configurado el botón del hospital tampoco (no se enlaza a una pantalla que no existe); la barra queda solo con 112. Opción conservadora propuesta por el tech-lead, pendiente de confirmar por producto; no bloquea T-08 |
| T-09 | Guía "Cuándo ir al hospital" y lista de señales de alarma, con Card, Typography y `Notice`. Bloqueada por: P-05 | Cada frase con fuente y página; `Notice` "Sin revisar por profesional" visible; story de la guía |
| T-10 | Ajustes con FormField e Input: criterio (con presets), teléfono, semanas | Si semanas menor de 37, se propone el preset PRETERM; los cambios se guardan al momento; errores de validación visibles en la story |
| T-11 | `TimeToGoCard` a pantalla completa + vibración + pantalla activa, detrás de las interfaces `Haptics` y `KeepAwake` de `core/` con adaptadores web (Vibration API y Screen Wake Lock API, que se vuelve a pedir en `visibilitychange`), sustituibles por Capacitor sin tocar features | Story de la tarjeta; sin soporte de vibración (iOS Safari) o de wake lock, nada falla y la tarjeta a pantalla completa es la señal principal; el aviso salta en el tick siguiente al cumplirse el criterio, aunque el cumplimiento haya durado menos que el tick (caso K); `Notice` de que la app debe quedarse abierta |
| T-12 | Prueba en el móvil real | 1 h con pantalla bloqueada y en segundo plano; resultado anotado en este archivo |

## Casos de prueba del criterio (T-04)

Criterio por defecto 2/10/120 salvo que se diga otro. `t0` es el inicio de la primera contracción de la serie; el caso L añade una contracción aislada antes de `t0`.

| Caso | Situación | Resultado esperado |
|---|---|---|
| A | Sin contracciones | `not-met`, `blocksMet` 0 |
| B | 2 contracciones cada 10 min durante 119 min, `now = t0 + 119 min` | `not-met` |
| C | 2 cada 10 min, `now = t0 + 120 min` | `met` |
| D | 3 cada 10 min durante 130 min | `met` |
| E | Como C, pero un bloque intermedio tiene solo 1 | `not-met`, `blocksMet` igual a los bloques posteriores al hueco |
| F | Se cumple en C y luego pasan 25 min sin contracciones | `not-met` (T-04); tras `recordAlert`, `alertShownAt` conserva el instante de C (T-02) |
| G | Criterio 2/10/60, 2 cada 10 min, `now = t0 + 60 min` | `met` |
| H | La segunda contracción del último bloque sigue en curso (`end = null`) | Cuenta: `met` si el resto cumple |
| I | Una contracción empieza exactamente en el límite entre dos bloques | Cuenta en el bloque posterior (semiabierto) |
| J | Sesión que cruza la medianoche (22:30 a 00:30) | Mismo resultado que C: todo en epoch ms, sin horas locales |
| K | Inicios en 0:00 y 4:00, y para cada `k` de 1 a 11 en `10k:01` y `10k+4:01`; ticks en 120:10 y 120:40 | `evaluateCriterion` da `not-met` en los dos ticks, pero `firstMetBetween(t0 + 119:40, t0 + 120:10)` devuelve `t0 + 120:00` y el aviso salta en el tick de 120:10 |
| L | Una contracción aislada en `t0 - 30 min` y luego como B (2 cada 10 min desde `t0`), `now = t0 + 119 min` | `not-met`: la contracción aislada no forma parte de la serie |
| M | Inicios cada 5 min en los minutos 0, 5, ..., 120; `now = t0 + 120:01` | `met` con `since = t0 + 120 min`, aunque en `now` el inicio 0 ya no esté en el bloque más antiguo |
| N | Criterio 2/10/10, inicios en `t0 + 0, 5, 10, 15 y 21 min`; intervalo de `t0 + 20:45` a `t0 + 21:15` | `not-met` en `t0 + 21:00` (la contracción de ese instante aún no cuenta); `firstMetBetween` devuelve `t0 + 21:00.001`, no `t0 + 21:15` |

## Contenido (T-09)

Datos estáticos tipados. Cada entrada lleva `{ text, source, page, reviewed: false }`: frases tomadas de la fuente, sin parafrasear criterios clínicos, y `Notice` "Sin revisar por profesional" mientras `reviewed` sea `false`. El texto y su fuente están en el repo privado; cómo entran en la app sin publicarse lo decide P-05.

## Fuera de alcance

Guías semana a semana, posparto, salud mental, compartir con pareja, IA/RAG, backend, cuentas, tiendas, notificaciones en segundo plano.

## Riesgos técnicos

- **Segundo plano en web:** el navegador congela o ralentiza los timers de una pestaña oculta o con la pantalla bloqueada, y no hay ejecución en segundo plano. El criterio solo se evalúa con la app visible; al volver (`visibilitychange`) la facade llama a `firstMetBetween` desde el último tick, así que el aviso salta al volver aunque se perdieran ticks (regla 6), pero no mientras la app está oculta. Se comprueba en T-12.
- **Wake lock:** el sistema lo suelta al ocultar la pestaña, cambiar de app o con batería baja; el adaptador lo vuelve a pedir en `visibilitychange` cuando la página vuelve a estar visible. Solo se puede pedir con la página visible y necesita HTTPS (o `localhost`). En iOS depende de la versión de Safari y del modo (pestaña o app añadida a inicio): se comprueba en T-12.
- **Vibración:** iOS Safari no implementa la Vibration API. La señal principal es la tarjeta a pantalla completa; la vibración es un extra en Android.
- **Datos en el navegador:** `localStorage` es por origen y el navegador puede borrarlo (borrado de datos, modo privado, o Safari tras días sin abrir la web si no está añadida a inicio). Se indica en la `Notice` de T-11 que la app debe quedarse abierta y, si es posible, añadida a inicio.
- **iOS (firma):** no aplica mientras P-01 sea web.
- **Condiciones de uso:** la app no se usa para decidir hasta que T-01 a T-08, T-10 (ajustes: criterio y teléfono), T-11 (aviso) y T-12 (prueba en el móvil real) estén completas y en verde **y** P-02 esté resuelta (valores del criterio y su fuente confirmados). Los tests solo comprueban los valores propuestos.

## Preguntas abiertas

Las preguntas están en el repo privado; aquí solo lo que bloquean.

- P-01: resuelta, web (PWA) primero. Sin builds nativos ni Capacitor por ahora.
- P-02: se desarrolla con los presets `DEFAULT` y `PRETERM` y la hipótesis de "sostenido" sin tolerancia; siguen pendientes de confirmar con la matrona, la interfaz lo muestra (T-07) y bloquea el uso real (condiciones de uso).
- P-03: fuera de esta entrega. Sin teléfono por defecto; se escribe en Ajustes cuando llegue T-10.
- P-04: fuera de esta entrega (T-09 fuera).
- P-05: bloquea T-09, que queda fuera de esta entrega.

## Estado

Aprobado para desarrollo (T-01 a T-08, T-11)

- [x] One-pager (Fase 2)
- [x] Spec técnica (Fase 3)
- [ ] T-01 a T-05: dominio y tests
- [ ] T-06 y T-06b: scaffold y componentes del design-system
- [ ] T-07 a T-11: pantallas
- [ ] T-12: prueba en el móvil real
