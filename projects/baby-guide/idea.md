# Baby Guide (nombre provisional)

## En una frase
Una app gratuita y abierta que ayuda a madres y padres primerizos en España a decidir con calma qué hacer en cada situación (cuándo ir al hospital, cuándo llamar, qué es normal), con guías basadas en fuentes clínicas y revisadas por profesionales, empezando por un contador de contracciones.

**Estado:** Fase 1 completada · 18 dic 2026 (actualizado con una guía hospitalaria oficial)

## Problema
Los padres primerizos toman decisiones de salud con miedo y poca información fiable, a menudo de madrugada. Ejemplo típico: dudas sobre el movimiento fetal que acaban en urgencias. En el parto, la duda "¿es ya el momento de ir al hospital?" se resuelve hoy con apps de contracciones genéricas, sin criterio español ni conexión con las guías de "cuándo preocuparse".

## Usuario objetivo
- Primario (versión inmediata): los propios creadores, una pareja en España con un parto próximo.
- Secundario: embarazadas y parejas primerizas en España, hispanohablantes, que buscan información práctica y no comercial.
- Terciario: revisores profesionales (matronas, psicóloga) y contribuidores open source.

## Alternativas actuales
- Apps de contracciones genéricas (criterio fijo tipo 5-1-1, sin contexto español).
- Apps de seguimiento del embarazo con contenido comercial o poco verificable.
- Protocolos de hospitales y sociedades científicas (fiables, pero en PDF dispersos y difíciles de usar a las 3am).
- Canales de YouTube/redes (cercanos, sin revisión clínica ni fuentes).
- Libros (p. ej. de hipnoparto): útiles para preparación y calma, no son criterio clínico de urgencia.

## Diferenciación
- Criterio de "ir al hospital" configurable, con valor por defecto tomado de la guía oficial de un hospital público español: 2 contracciones cada 10 min sostenidas al menos 120 min (la guía del hospital indica 2 a 3 horas).
- Guías con sección fija "Cuándo pedir ayuda" y fuentes citadas, con estado de revisión visible.
- Gratuita, abierta, sin cuentas, sin servidor, sin telemetría (datos de salud solo en el dispositivo).
- Una sola herramienta unida a las guías: del contador a la guía correspondiente y al 112.

## Alcance inicial (MVP)
Meta acotada: **que lo usemos nosotros en el parto**. No es publicación en tiendas.

Incluido (versión "Parto 0.1"):
1. Contador de contracciones con criterio configurable (por defecto 2 cada 10 min durante 120 min) y aviso de "es momento de ir".
2. Señales de alarma: lista corta, siempre visible, con 112 y teléfono del hospital configurable.
3. Guía "Cuándo ir al hospital", basada en esa guía hospitalaria oficial, con otras fuentes solo para lo que esa guía no cubre (movimiento fetal).

Fuera por ahora: guías semana a semana, post-parto, salud mental, compartir con pareja, IA/RAG, tiendas, backend, cuentas.

Forma de entrega recomendada: PWA instalable o build directo en el móvil propio. Las tiendas no caben en 4 días.

## Supuestos arriesgados
| Supuesto | Por qué importa | Cómo comprobarlo barato |
|---|---|---|
| El criterio 2 cada 10 min durante 120 min (guía hospitalaria) es el que aplica al caso de los creadores | La fuente es oficial, pero un resumen automático la leyó. Si el criterio es otro, el aviso puede llegar tarde o pronto. Es la función más crítica | Abrir el PDF y leer la p. 10, y preguntar a la matrona si aplica tal cual a su caso (primer parto, riesgo, distancia), además de teléfono y qué hacer si se rompe la bolsa |
| Se puede construir y probar el contador y las alarmas en 4 días con agentes a partir de las specs | Si no llega, hay que tener un plan B sin software | Pedir a un agente solo T-01 a T-05 (dominio puro + tests) y comprobar los casos A a J antes de tocar la interfaz. Plan B: tabla en papel con el criterio y un cronómetro del móvil |
| Los textos de urgencia son correctos sin revisión profesional | Un texto equivocado sobre señales de alarma puede retrasar una consulta | Usar solo frases tomadas de protocolos hospitalarios citados, marcar la guía como "sin revisar" y pedir a la matrona que la lea en la próxima cita |
| La app funciona cuando se necesita (pantalla bloqueada, app en segundo plano) | La alerta solo funciona con la app abierta | Probar en el móvil real durante 1 hora con la pantalla bloqueada y mantener pantalla activa. Si falla, documentarlo y avisar en la interfaz |
| El stack del repo encaja | El repo `studio` está orientado a Angular/Nx y el SPEC antiguo de baby-guide dice Angular + Ionic, mientras que las specs nuevas dicen Ionic + React | Decidir stack antes de lanzar agentes (ver Decisiones pendientes) |

## Validado vs hipótesis
**Validado (dicho por los creadores o comprobado):**
- Objetivo inmediato: uso propio en el parto, no tiendas.
- Imprescindibles: contador de contracciones, señales de alarma, guía de cuándo ir al hospital.
- Criterio de la guía hospitalaria oficial (p. 10): al menos 2 contracciones cada 10 min durante al menos 2 a 3 horas; si hay menos de 37 semanas, acudir si no ceden en 1 hora. Otros protocolos españoles usan 60 a 120 min, por eso es configurable. Hallazgo hecho con una lectura automática del PDF: falta confirmarlo leyendo la página.
- Señales de acudir a urgencias según esa guía (p. 10): hemorragia, pérdida de líquido, dolor abdominal intenso, contracciones frecuentes y regulares, fiebre elevada, dolor de cabeza muy intenso, picor en palmas y plantas, cualquier signo nuevo que no se considere normal. Postparto (p. 31): fiebre mayor de 38 grados, sangrado abundante, dolor importante en mamas o herida.
- La guía no incluye teléfonos ni criterio de movimiento fetal disminuido.
- Existen specs de producto, técnica y diseño listas para pasar a agentes.
- La carpeta `projects/baby-guide` ya existe con un `SPEC.md` previo; no había `idea.md`.

**Hipótesis (sin comprobar):**
- Que el criterio 2/10/120 aplique tal cual a su caso según su matrona.
- Que un libro de hipnoparto (epub) sirva como fuente para criterios de urgencia. No es un validador clínico, y su contenido tiene derechos de autor, así que no se puede copiar a la app. Podría inspirar solo contenido de calma y respiración, con atribución y redactado con palabras propias.
- Que usar RAG o IA aporte valor en el MVP. Se recomienda no incluirlo: añade riesgo de respuestas no verificadas en un contexto de salud.
- Que la app resulte útil a otros padres (sin evidencia aún).
- Que una cuenta de desarrollador y las tiendas sean viables a medio plazo.
- Que la clasificación como producto sanitario (MDR UE 2017/745) no aplique. Requiere revisión legal si se distribuye.

## Preguntas para investigar
Para la skill `investigador-de-mercado`:
1. Criterios oficiales españoles de "cuándo acudir al hospital" en el parto: SEGO, guía del Ministerio de Sanidad (estrategia de atención al parto normal) y otros hospitales, para contrastar con la guía de referencia (2 cada 10 min durante 2 a 3 h). Comparar con el 5-1-1 anglosajón.
2. Qué hacen las apps de contracciones existentes y qué les falta (criterio configurable, español, sin cuentas).
3. Señales de alarma en embarazo a término y parto con fuentes clínicas (sangrado, rotura de bolsa, movimiento fetal reducido, cefalea con visión alterada).
4. Regulación: cuándo una app así es producto sanitario (MDR) y qué implica el RGPD art. 9 si no sale del dispositivo.
5. Requisitos reales de Google Play (prueba cerrada para cuentas personales) y App Store, para la versión posterior.
6. Estado legal de usar contenido de un libro de hipnoparto como fuente (derechos de autor, citas).
7. Licencias adecuadas para código y contenido (p. ej. MIT o Apache para código, CC BY-SA para guías).

## Decisiones pendientes
- **Stack:** el SPEC antiguo y el repo `studio` apuntan a Angular + Ionic; las specs nuevas definen Ionic + React. Elegir uno antes de lanzar agentes. Con 4 días, conviene el que los agentes y el repo ya soporten sin fricción.
- **Dónde vive:** el contenido nuevo cubre y reemplaza el alcance del `SPEC.md` previo (que incluye backend y IA). Decidir si se mantiene `SPEC.md` como visión a largo plazo y esta idea como Fase 1, o se reconcilian.
- Criterio de hospital (D-1): propuesto 2 cada 10 min durante 120 min; confirmar leyendo el PDF y con la matrona. Teléfono de la maternidad (D-2): no está en la guía publicada; pedirlo a la matrona o al paritorio.
- Revisores (D-3, D-4): matrona y psicóloga (hay una candidata para salud mental posparto).
- Nombre definitivo de la app y licencias.
- Forma de entrega para el parto: PWA o build directo, y plan B en papel.
- Qué se hace con el epub: descartar como fuente de criterios; opcionalmente usar solo para contenido de calma con atribución.

## Fuentes

- Guía oficial de información y recomendaciones para embarazo, parto y posparto de un hospital público español (PDF). La referencia exacta se guarda fuera del repo, junto con los datos personales de la versión inmediata.
