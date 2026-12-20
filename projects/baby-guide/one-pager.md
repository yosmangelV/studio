# One-pager: Brújula Bebé (baby-guide)

**Fase 2** · 18 dic 2026 · Entrada: `idea.md` (no hay `investigacion.md` todavía)

## 1. Nombre y tagline

| Opción | Por qué |
|---|---|
| Cuándo Ir | Directo, pero se queda corto cuando la app crezca más allá del parto |
| Calma Parto | Transmite el tono, pero ata la marca solo al parto |
| **Brújula Bebé** (elegido) | Sirve para "qué hago ahora" en parto y después; tono calmado |

Tagline: **"Qué hacer ahora, con calma y con fuentes."**

Disponibilidad del nombre (tiendas, dominio, marca): sin comprobar (hipótesis).

## 2. Problema

Los padres primerizos deciden sobre salud con miedo y poca información fiable, a menudo de madrugada (validado por la experiencia de los creadores). En el parto, la duda "¿ya toca ir al hospital?" se resuelve hoy con apps genéricas de contracciones (criterio 5-1-1 anglosajón, fijo) o con PDFs de hospital difíciles de usar a las 3am.

## 3. Usuario objetivo

- **Principal ahora:** los propios creadores, una pareja en España con un parto próximo (validado).
- **Secundario después:** embarazadas y parejas primerizas hispanohablantes en España (hipótesis: no hay evidencia de demanda).
- **Quién paga:** nadie. Gratuita y abierta.

## 4. Solución propuesta

Una PWA instalable, sin cuentas ni servidor, que cronometra contracciones y avisa cuando se cumple el criterio del hospital (por defecto 2 cada 10 min sostenidas 120 min, configurable). Muestra siempre las señales de alarma con acceso a un toque al 112 y al teléfono del hospital. Enlaza del contador a una guía "Cuándo ir al hospital" con fuentes citadas y estado de revisión visible. Los datos nunca salen del dispositivo.

## 5. Funcionalidades clave (MVP "Parto 0.1")

| Funcionalidad | Prioridad | Criterio de aceptación (solo Must) |
|---|---|---|
| Contador de contracciones (inicio/fin con un toque) | Must | Tras registrar 2 contracciones, muestra intervalo y duración media de la ventana actual |
| Aviso "es momento de ir" con criterio configurable | Must | Con 2/10/120, el aviso salta solo al cumplirse 120 min sostenidos; los casos A a J pasan en tests |
| Señales de alarma siempre visibles + 112 + teléfono hospital | Must | Desde cualquier pantalla, la barra fija muestra las señales de alarma a un toque, y otro toque abre la llamada al 112 o al teléfono configurado |
| Guía "Cuándo ir al hospital" con fuentes | Must | Cada afirmación cita fuente y página, y la guía muestra "sin revisar" hasta que la lea la matrona |
| Funciona sin conexión, datos solo en el dispositivo | Must | En modo avión se registra una sesión completa y sigue ahí al reabrir la app |
| Pantalla siempre activa durante la sesión (Wake Lock) | Should | |
| Regla pretérmino (menos de 37 semanas: acudir si no ceden en 1 h) | Should | |
| Aviso en interfaz de que la alerta solo funciona con la app abierta | Should | |
| Contenido de respiración y calma redactado con palabras propias | Could | |
| Historial y exportación de sesiones | Could | |
| Guías semana a semana, posparto, salud mental, compartir con pareja | Won't (ahora) | |
| IA/RAG, backend, cuentas, publicación en tiendas | Won't (ahora) | |

## 6. Diferenciación

- **Apps genéricas de contracciones:** criterio fijo 5-1-1, en inglés o traducido. Aquí el criterio viene del hospital real y es configurable (hipótesis: no se ha revisado el mercado a fondo).
- **Apps comerciales de embarazo:** contenido patrocinado y poco verificable, piden cuenta. Aquí: sin cuenta, sin telemetría, fuentes citadas.
- **PDF de la guía hospitalaria:** fiable pero inmanejable en el momento. Aquí se convierte en una herramienta que actúa (contador, aviso, llamada).

## 7. Modelo de negocio

No aplica en el MVP. Gratuita, código abierto, coste casi cero (hosting estático, sin servidor). Si crece, se sostendría con contribuciones open source y revisión profesional voluntaria (hipótesis). Licencias por decidir (propuesta: MIT o Apache para código, CC BY-SA para guías).

## 8. Riesgos y preguntas abiertas

- **Clínico (crítico):** el criterio 2/10/120 viene de una lectura automática del PDF (p. 10). Sin confirmar leyendo la página ni con la matrona para este caso concreto.
- **Contenido:** textos de alarma sin revisión profesional. Mitigación: solo frases de protocolos citados, marca "sin revisar".
- **Técnico:** en PWA la alerta no funciona con la app cerrada ni siempre con pantalla bloqueada. Hay que probarlo en el móvil real.
- **Plazo:** 4 días hasta la fecha prevista. Plan B obligatorio: hoja impresa con la tabla del criterio, las señales de alarma, el 112 y el teléfono del hospital, más el cronómetro del móvil.
- **Stack (decidido en Fase 3):** Angular + design-system con Storybook + Capacitor, sin Ionic. Detalle en `SPEC.md`.
- **Legal:** si se distribuye, revisar si es producto sanitario (MDR UE 2017/745). RGPD art. 9: riesgo bajo mientras los datos no salgan del dispositivo. El epub de hipnoparto no se puede copiar (derechos de autor).
- **Motivación:** tras el parto el uso propio desaparece. ¿Hay ganas reales de seguir con la versión pública?
- **Abiertas:** teléfono de la maternidad (no está en la guía); criterio de movimiento fetal disminuido (la guía no lo cubre); relación entre este alcance y la visión larga de `SPEC.md`.

## 9. Próximos pasos

1. **Hoy:** decidir stack y leer la p. 10 del PDF de la guía hospitalaria para confirmar el criterio. Imprimir el plan B en papel (criterio, señales de alarma y teléfonos).
2. **Mañana:** lanzar un agente solo con el dominio (T-01 a T-05) y los tests de los casos A a J, sin interfaz.
3. **19-20 dic:** interfaz mínima (contador, aviso, alarmas, guía) e instalar la PWA en los dos móviles.
4. **20 dic:** prueba de 1 hora en el móvil real con pantalla bloqueada; documentar lo que falle en la interfaz.
5. **Antes de usarla:** confirmar con la matrona o el hospital que el criterio se aplica a este caso, y comprobar el teléfono de la maternidad. Si no se puede confirmar a tiempo, la app no se usa para decidir: se sigue el plan B en papel con lo que indique el hospital y, ante cualquier duda, se llama.
6. **Después del parto:** pedir a la matrona que revise la guía completa y pasar `investigador-de-mercado` antes de ampliar alcance.

---

**Nivel de despliegue recomendado: 1 (demo).** Uso real pero solo por los creadores, como PWA en sus propios móviles, sin distribución ni tiendas. Así se evitan las obligaciones legales y de soporte de una beta, y el plan B en papel cubre cualquier fallo.
