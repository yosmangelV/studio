# PreCorte: Spec técnica "Silla 0.1"

**Fase 3** · 18 dic 2026 · Entrada: `one-pager.md` (aprobado), `idea.md` e `investigacion.md` (19 dic 2026). Piloto en Madrid.

Meta única: comprobar con el barbero piloto que probarse un corte sobre la propia selfie, sin tocar la cara, es creíble y le ahorra explicaciones. Dos etapas separadas por una puerta:

- **Etapa A, prueba técnica (nivel 0, prototipo):** solo en local, con fotos de prueba. Decide si se sigue.
- **Etapa B, piloto (nivel 2, beta):** web pública detrás del QR de una sola barbería, 4 a 8 semanas.

No se empieza la etapa B sin pasar la puerta de T-05.

## Decisiones cerradas

| Tema | Decisión |
|---|---|
| Plataforma | Web móvil abierta desde el QR. Sin instalar nada y sin cuenta |
| Frontend | Angular 21 standalone, signals, OnPush (reglas de `CLAUDE.md`). Atoms y molecules del design-system |
| Visión artificial | MediaPipe Tasks Vision en el navegador (WASM + WebGL): `FaceLandmarker` y `ImageSegmenter` con HairSegmenter (solo pelo, 0,78 MB). La piel de la cara sale del contorno del `FaceLandmarker`, no de un segmentador |
| Recursos de MediaPipe | WASM y modelos servidos desde nuestro propio dominio, no desde un CDN de terceros |
| Backend | Ninguno en esta versión. La configuración de la barbería es un JSON estático en el código |
| Compartir | El cliente enseña el resultado en su pantalla al barbero. Si quiere, lo guarda o lo comparte con la hoja de compartir del móvil (Web Share API), con quien elija. Sin Web Share con archivos, descarga de la imagen |
| Datos personales | La selfie vive solo en memoria. Nunca se sube, nunca se guarda (ni `localStorage` ni IndexedDB). La app no envía nada a la barbería: no tiene base legal para guardar fotos de clientes, así que la imagen solo la tiene el cliente |
| Tests | Vitest. Dominio y operaciones de imagen se prueban sin Angular, con `ImageData` sintéticos |
| Estilos | Tokens del design-system; `design.md` y `contrast.config.json` propios del producto. Dark mode obligatorio |

Tradeoffs asumidos:

- **Web en vez de app nativa:** un cliente que espera en la silla no va a instalar una app. A cambio, la segmentación depende del navegador y del móvil; en gamas bajas puede ir lenta (se mide en T-14).
- **Sin backend:** el RGPD se simplifica mucho (no tratamos imágenes en servidor) y no hay infraestructura que mantener. A cambio, no hay contador de usos automático; el piloto se mide con lo que anota el barbero (clientes que le enseñan un corte, explicaciones evitadas).
- **Una sola barbería en JSON:** escalar a varias pide panel de alta y backend. Se deja la interfaz `BarbershopSource` para cambiar el adaptador sin tocar la UI.

## Arquitectura

```
projects/barber-preview/src/app/
├── domain/        ← TypeScript puro, sin Angular: tipos, geometría, operaciones sobre ImageData, validación
├── vision/        ← adaptador de MediaPipe (carga diferida de modelos) detrás de la interfaz FaceAnalyzer
├── data/          ← BarbershopSource (interfaz + adaptador JSON estático), catálogo y fichas
├── features/
│   ├── catalog/   ← smart: catálogo de la barbería y ficha de cada corte
│   ├── try-on/    ← smart: selfie, prueba del corte, compartir (facade con signals)
│   └── not-found/ ← dumb: QR o enlace de barbería desconocida
└── shared/        ← dumb: marca de la barbería, aviso de privacidad
```

Flujo: `/:barbershop` carga la configuración y muestra el catálogo sin esperar a los modelos. En cuanto el catálogo está en pantalla, se precargan los modelos en segundo plano. Al hacer la selfie, la facade pide a `FaceAnalyzer` landmarks y máscara de pelo **una sola vez por selfie**; cambiar de corte solo repite la composición, que es barata.

## Modelo de dominio

```ts
type HaircutId = 'modern-mullet' | 'taper-fade' | 'mullet' | 'mohawk' | 'classic'
  | 'mid-fade' | 'high-fade' | 'low-fade' | 'french-crop' | 'buzz-cut';

interface Point { x: number; y: number } // normalizado 0..1 sobre la imagen

interface HaircutAnchors { leftTemple: Point; rightTemple: Point; hairlineTop: Point }

interface Haircut {
  id: HaircutId;
  name: string;
  overlaySrc: string;          // PNG frontal con transparencia
  anchors: HaircutAnchors;     // puntos de encaje en el PNG
  suits: string[];             // texto de la ficha "a quién le queda bien", dictado por el barbero
  avoid: string[];             // a quién no le favorece
  reviewedByBarber: boolean;   // false hasta que el barbero lo confirme
}

interface Barbershop {
  slug: string;                // ruta del QR: /:slug
  name: string;
  watermarkText: string;
  catalog: Haircut[];          // 10 cortes en el MVP
}

type SelfieCheck =
  | { kind: 'ok' }
  | { kind: 'no-face' } | { kind: 'many-faces' }
  | { kind: 'not-frontal' } | { kind: 'too-small' } | { kind: 'too-dark' };

interface FaceAnalysis { landmarks: Point[]; hairMask: Float32Array; width: number; height: number }
// faceSkinMask = contorno de la cara (FACE_OVAL) menos pelo: faceSkinFromLandmarks()
```

## Pipeline de prueba del corte (definición exacta)

1. **Entrada:** `<input type="file" accept="image/*" capture="user">`. Se corrige la orientación EXIF (`createImageBitmap` con `imageOrientation: 'from-image'`) y se reduce a 1024 px en el lado mayor. Esa copia reducida es la referencia del invariante de la cara: la comparación bit a bit es contra ella, no contra el archivo original.
2. **Control de calidad (`checkSelfie`):** exactamente una cara; giro e inclinación dentro de umbral; ancho de cara de al menos un porcentaje mínimo de la imagen; luminancia media de la cara por encima de un mínimo. Si falla, mensaje concreto y se pide otra foto. Umbrales iniciales en la prueba técnica (T-04), ajustables.
3. **Piel de la cara:** polígono del contorno de la cara del `FaceLandmarker` menos la máscara de pelo (`faceSkinFromLandmarks`). Incluye ojos y cejas, lo que solo amplía la zona protegida.
4. **Silueta de la cabeza:** elipse del cráneo estimada a partir de los landmarks (frente, sienes, mandíbula).
5. **"Rapar":** dentro de la elipse, los píxeles de pelo se rellenan con el tono de piel (mediana de una zona de la frente sin pelo) con sombreado suave hacia los bordes. Fuera de la elipse, los píxeles de pelo se rellenan con fondo extendido desde los vecinos. Bordes con difuminado.
6. **Encaje:** transformación de semejanza (escala, rotación, traslación) por mínimos cuadrados entre `anchors` del PNG y los landmarks equivalentes de la cara. Se compone el PNG encima.
7. **Salida:** marca de agua de la barbería y exportación PNG. Se descarta JPEG porque la compresión con pérdida cambia píxeles de la zona protegida y rompería el invariante en el archivo exportado.

**Invariante de la cara:** los píxeles de piel de la cara **de la línea de las cejas hacia abajo**, a más de `featherRadius` píxeles del pelo, quedan idénticos a la copia reducida del paso 1, bit a bit. La franja de `featherRadius` junto al pelo queda fuera de la garantía, como acuerda el one-pager. La zona protegida la calcula `protectedFaceMask` en `domain/try-on.ts`. Ningún paso del pipeline, tampoco el PNG del corte, puede escribirlos. Por encima de las cejas el corte sí puede tapar la frente (flequillos como el French crop). Es lo que diferencia el producto y se comprueba en tests.

Mientras el proyecto no esté en `angular.json` (T-06), los tests del dominio se ejecutan con `npx vitest run --root projects/barber-preview/src/app/domain`.

### Banco de pruebas (T-04)

Página de Vite desechable en `bench/`, no la app Angular: vive hasta la puerta T-05.

1. `node projects/barber-preview/scripts/fetch-mediapipe.mjs` copia el WASM y descarga los modelos a `public/mediapipe/` (ignorado por git).
2. `npx vite --config projects/barber-preview/bench/vite.config.mts` y abrir `http://127.0.0.1:5199`.
3. Elegir las fotos de `test-photos/` (ignorada por git). Por foto muestra original, máscaras (pelo en rojo, piel en verde, elipse y landmarks), rapado, y los dos cortes con botones "creíble" / "peluca".
4. "Copiar resultados" da una tabla markdown sin nombres de archivo para pegar aquí.

Los dos cortes son maquetas dibujadas en código (`bench/overlays.ts`) para probar el encaje y el rapado, no el diseño final.

## Tareas

### Etapa A: prueba técnica (nivel 0)

T-01 a T-03 en verde antes de T-04.

| Id | Tarea | Criterio de aceptación |
|---|---|---|
| T-01 | Tipos y `validateBarbershop` (slug, 10 cortes, anclas dentro de 0..1, ids sin repetir) | Una configuración inválida devuelve errores tipados, nunca excepción |
| T-02 | Geometría: `fitSimilarity(from, to)`, `estimateHeadEllipse(landmarks)`, `checkSelfie` | Con puntos sintéticos rotados y escalados, recupera la transformación con error menor de 1 px |
| T-03 | Operaciones de imagen sobre `ImageData`: tono de piel, relleno, difuminado, composición | Pasa el invariante de la cara con imágenes sintéticas; ningún píxel fuera de la máscara cambia |
| T-04 | Banco de pruebas local: ruta de desarrollo que procesa una carpeta de fotos con 2 cortes (taper fade y buzz cut) y muestra una cuadrícula antes y después | Corre en local sin red; las fotos de prueba están en una carpeta ignorada por git |
| T-05 | **Puerta:** el barbero valora 10 a 15 fotos reales de distinto largo de pelo | Resultado anotado en este archivo. Umbral para seguir: por acordar con el barbero antes de enseñarle nada |

### Etapa B: piloto (nivel 2)

| Id | Tarea | Criterio de aceptación |
|---|---|---|
| T-06 | Scaffold: proyecto `barber-preview` en `angular.json`, `design.md`, `contrast.config.json`, WASM y modelos en `public/` | `ng build barber-preview` pasa; `npm run test:contrast` incluye el producto; ninguna petición sale a otro dominio |
| T-07 | Ruta `/:barbershop` con `BarbershopSource` estático | Slug conocido abre el catálogo en menos de 5 s por 4G; slug desconocido muestra la página de no encontrado |
| T-08 | Catálogo de 10 cortes y ficha "a quién le queda bien" | Los 10 cortes con imagen y ficha; los no revisados muestran "Pendiente de revisar por el barbero" |
| T-09 | Selfie y control de calidad | Cada fallo de `checkSelfie` muestra un mensaje distinto y accionable ("acércate", "mira de frente") |
| T-10 | Pantalla de prueba: corte aplicado, cambio de corte, comparar con el original | Cambiar de corte no vuelve a llamar a MediaPipe; menos de 500 ms en un móvil de gama media |
| T-11 | Pantalla "Enséñaselo a tu barbero" y guardar o compartir con marca de agua | El corte elegido se ve a pantalla completa con su nombre. Compartir abre la hoja del móvil sin destinatario prefijado; sin Web Share con archivos, se descarga la imagen |
| T-12 | Privacidad: aviso breve antes de la cámara; sin persistencia | Test que verifica que no se escribe en `localStorage`/IndexedDB ni hay peticiones con la imagen; al salir de la pantalla se liberan los bitmaps |
| T-13 | Script que genera el QR de la barbería (SVG y PNG para imprimir) | El QR abierto con la cámara del móvil lleva a `/:barbershop` |
| T-14 | Prueba en móviles reales: un Android de gama baja y un iPhone | Tiempos anotados aquí: carga de modelos, primera prueba, cambio de corte |

## Casos de prueba

| Caso | Situación | Resultado esperado |
|---|---|---|
| A | Foto sin cara | `no-face` |
| B | Dos personas en la foto | `many-faces` |
| C | Cara de perfil o muy girada | `not-frontal` |
| D | Cara pequeña al fondo | `too-small` |
| E | Foto frontal válida, pelo corto | Corte aplicado; invariante de la cara cumplido |
| F | Pelo largo que cae por debajo de las orejas | Lo de fuera de la elipse se rellena con fondo, no con piel |
| G | Persona ya rapada (máscara de pelo casi vacía) | El corte se aplica sin paso de relleno |
| H | Foto con orientación EXIF girada 90 grados | Se procesa derecha |
| I | Cambiar 5 veces de corte con la misma selfie | Una sola llamada a `FaceAnalyzer` |
| J | Navegador sin Web Share con archivos | Descarga de la imagen; ningún envío automático |

## Contenido

- **Cortes:** los 10 confirmados por el barbero en `idea.md`.
- **Imágenes de los cortes:** PNG frontales con transparencia y anclas marcadas. Quién las diseña está sin decidir. Para la etapa A bastan 2.
- **Fichas:** texto dictado por el barbero, sin inventar criterios de forma de cara o tipo de pelo. Hasta entonces, `reviewedByBarber: false` y el aviso visible.

## Fuera de alcance

Vídeo en tiempo real, vistas realistas con IA generativa, detección automática de forma de cara, varias barberías, panel del barbero, reservas, cobros, historial, reseñas de Google, contador de usos con backend, fase de estilo y ropa.

## Riesgos técnicos

- **Credibilidad del relleno:** el mayor riesgo, sobre todo en degradados y buzz cut, donde el PNG apenas tapa. Lo decide T-05.
- **Pelo largo y fondo:** extender el fondo puede verse borroso en fondos con detalle. Mitigación: pedir fondo liso en la ayuda de la cámara.
- **Peso de los modelos:** 3,8 MB el de cara y 0,78 MB el de pelo, unos 4,6 MB (antes 20 MB con el multiclase). Se cachean con service worker.
- **Precisión desigual:** el HairSegmenter publica un mIoU de 81,5 %, de 75,2 % a 86,9 % según la región, y falla más con mechones finos, trenzas, crestas y gorras (ver `investigacion.md`). Las fotos de T-04 deben cubrir tonos de piel y tipos de pelo variados, incluido el mohicano del catálogo.
- **Rendimiento:** el tamaño de los modelos y la segmentación en gamas bajas pueden romper la experiencia. Se precargan tras mostrar el catálogo y se mide en T-14.
- **Fotos de prueba:** son datos personales de terceros. Consentimiento por escrito de cada persona, nunca en el repositorio, borrado al terminar la etapa A.
- **Ángulo:** el MVP solo cubre la vista frontal. Los cortes cuyo rasgo está en la nuca o los laterales (mullet, degradados) se ven parcialmente.

## Preguntas abiertas

- Umbral de la puerta T-05: ¿cuántas fotos de 15 tienen que parecerle creíbles al barbero para seguir?
- ¿Quién diseña los PNG de los 10 cortes y cuánto cuesta? ¿Puede el barbero aportar fotos de sus trabajos como base?
- Texto de las fichas: sesión con el barbero para dictarlo.
- Dominio y alojamiento estático del piloto.
- Revisión RGPD (hipótesis a confirmar): si ni PreCorte ni la barbería reciben la imagen, no hay tratamiento por nuestra parte que necesite consentimiento, tampoco de menores de 14 años. El cliente sí puede enviársela a la barbería por su cuenta desde la hoja de compartir: la revisión legal previa al piloto debe cubrir esa recepción voluntaria y si la barbería puede conservarla, también con menores.
- Métricas del piloto sin backend: ¿basta con una nota semanal del barbero (clientes que le enseñan un corte, cambios de idea a mitad) o se añade una analítica sin cookies?

## Estado

- [x] One-pager (Fase 2)
- [x] Spec técnica (Fase 3)
- [ ] T-01 a T-03: dominio y tests (63 tests con imágenes sintéticas, 18 dic 2026) hechos en la rama `feat/barber-preview-spike` (PR #75); se marcan cuando esté en `main`, y T-04 no empieza antes. Umbrales e índices de landmarks son valores de partida para ajustar en T-04
- [ ] T-04 y T-05: banco de pruebas y puerta con el barbero
- [ ] T-06 a T-13: piloto
- [ ] T-14: prueba en móviles reales
