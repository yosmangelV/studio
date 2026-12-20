# PreCorte (nombre provisional)

**En una frase:** Una app que ayuda a barberías y a sus clientes a elegir el corte antes de sentarse en la silla, mediante un catálogo de cortes que el cliente se prueba sobre su propia foto sin que la IA le cambie la cara.
**Estado:** Fase 1 completada · 18/12/2026

## Problema
- El cliente no sabe explicar qué corte quiere. Llega con fotos de Pinterest o de modelos de Instagram que no muestran cómo le quedaría a él.
- Lo que más tiempo le quita al barbero es explicar el corte al inicio y los clientes que cambian de idea a mitad, lo que obliga a rehacerlo.
- Cada vez más clientes se generan fotos con ChatGPT u otras IA, pero esas imágenes les cambian la cara y el barbero no se fía de ellas.
- Hoy el barbero evita clientes descontentos explicando qué cortes no funcionan por tipo de pelo o forma de cabeza. Funciona, pero cuesta tiempo en cada cita.

Fuente: respuestas en notas de voz del barbero de confianza (29/10/2026).

## Usuario objetivo
- **Quien paga:** el barbero o la barbería. Pequeñas barberías que ya usan una app de reservas (el piloto probablemente usa Booksy) y captan clientes nuevos sobre todo por las reseñas de Google.
- **Quien la usa:** el cliente, hombres que piden cortes de tendencia (degradados, mullet, mohicano) y llegan con fotos de referencia.
- **Primer usuario:** un barbero de confianza del autor, como piloto.
- **Mercado tras el piloto:** barberías de la misma ciudad.

## Alternativas actuales
| Alternativa | Qué hace | Por qué no basta |
| --- | --- | --- |
| Fotos de Pinterest e Instagram | Referencia visual | No muestran el corte en la cara del cliente |
| ChatGPT y otras IA generativas | Generan una foto con el corte | Cambian la cara; el barbero no se fía |
| Apps de peinados (HairDo, Hair AI, YouCam) | Prueba de estilos para el público | Genéricas, sin relación con la barbería ni sus cortes |
| PenteIA (Brasil) | QR de barbería + simulación con IA | Todo con IA generativa; no opera en España |
| Booksy, Treatwell | Reservas, cobros, promociones, historial | No ayudan a elegir ni a explicar el corte |

## Diferenciación
- **La cara real del cliente, sin tocar:** el corte se superpone sobre su foto en lugar de regenerar la imagen con IA.
- **El catálogo del propio barbero**, con una ficha por corte que explica a quién le favorece (forma de cara, tipo de pelo). Ahorra la explicación inicial.
- **Complementa la app de reservas**, no la sustituye.
- **Coste casi nulo por uso:** la detección de cara y pelo funciona en el móvil (MediaPipe, OpenCV). La IA de pago se reserva para 1 o 2 vistas realistas por cliente.

## Alcance inicial (MVP)
Lo mínimo que demuestra que la idea funciona:
- QR o enlace de la barbería, sin que el cliente cree cuenta.
- Catálogo de 10 cortes en maqueta, confirmados por el barbero: modern mullet, taper fade, mullet, mohicano, corte clásico (tijera o máquina), mid fade, high fade, low fade, French crop, buzz cut.
- Prueba sobre selfie: detectar el pelo, "raparlo" rellenando con el tono de piel y montar el corte encima.
- Ficha "a quién le queda bien" por corte.
- Guardar o compartir la imagen con marca de agua de la barbería.
- Enviar el corte elegido al barbero.

Fuera del MVP: vídeo en tiempo real, vistas realistas con IA, reseñas de Google automáticas, reservas, cobros e historial (ya los cubre su app actual).

Versión completa (más adelante): varias barberías, catálogo personalizado, plan de pago, y la fase de estilo y ropa con recomendaciones y afiliados de tiendas (Zara, Shein y otras).

## Supuestos arriesgados
| Supuesto | Por qué importa | Cómo comprobarlo barato |
| --- | --- | --- |
| Superponer el corte sobre la cabeza "rapada" queda creíble, sobre todo en degradados y buzz cut | 5 de los 10 cortes son muy cortos; si parece una peluca, nadie la usa | Prueba técnica con 10 a 15 fotos reales de distinto largo de pelo, antes de construir la app |
| Los clientes la usan en la barbería y les ayuda a decidir | Si no la usan, el barbero no gana tiempo | Piloto de 4 a 8 semanas: contar usos y preguntar al barbero si bajan las explicaciones y los cambios de idea |
| Las barberías pagarían por una herramienta suelta, sin reservas ni cobros | BarberBlend AI, un SaaS parecido, no tiene suscripciones activas | Al cerrar el piloto, ofrecer un precio de fundador al barbero y presentarla a 3 a 5 barberías de la ciudad |

## Validado vs hipótesis
- **Validado (por el barbero de confianza):**
    - Los clientes no saben explicar lo que quieren y usan Pinterest e Instagram.
    - Explicar el corte y los cambios de idea a mitad son su mayor dolor de cabeza.
    - Los clientes ya usan IA para probarse cortes y le cambia la cara.
    - Dice que usaría una herramienta así.
    - Los clientes nuevos le llegan por las reseñas de Google.
    - Las apps completas de gestión cuestan entre 40 y 50 € al mes.
    - Rechaza las comisiones por cliente: con Treatwell pagó un 25 a 30 % por clientes "nuevos" que no lo eran.
    - La lista de los 10 cortes más pedidos.
- **Hipótesis:**
    - Que la superposición sobre la cabeza "rapada" sea creíble.
    - Que los clientes la usen mientras esperan.
    - Que pague por ella, y que el precio razonable sea de 10 a 20 € al mes.
    - Que otras barberías de la ciudad tengan el mismo dolor.
    - Que su app de reservas sea Booksy.

## Preguntas para investigar
Para la skill investigador-de-mercado:
- Competidores en España de prueba de cortes para barberías, y si Booksy o Treatwell ofrecen algo parecido.
- Precios de herramientas para barberías en España (SaaS de prueba de peinados, add-ons de Booksy).
- Número de barberías en la ciudad del piloto y en España.
- Calidad real de MediaPipe para segmentar el pelo y de las técnicas de relleno (inpainting) en el móvil.
- RGPD para selfies de clientes: si se procesan solo en el móvil, qué hace falta.
- Programas de afiliados de Zara, Shein y otras tiendas en España, para la fase de estilo.

## Decisiones pendientes
- Nombre definitivo (PreCorte es provisional).
- App nativa o web abierta desde el QR (afecta a la detección de pelo en el móvil).
- Quién diseña las maquetas de los 10 cortes y cuánto cuesta.
- Duración exacta del piloto y qué métricas se miden.
- Precio de fundador y momento de empezar a cobrar.
- Dudas aún abiertas con el barbero: qué dijo al final del último audio sobre el modelo de pago, si su app es Booksy, si pagaría y cuánto, si puede pasar fotos de sus cortes, qué explica sobre forma de cara y tipo de pelo, cuántos clientes atiende por semana.
