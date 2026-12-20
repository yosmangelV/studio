# PreCorte · One-pager

**Estado:** Fase 2 · 18/12/2026, actualizado el 19/12/2026 con `investigacion.md` · Idea en estudio · Piloto en Madrid.

## 1. Nombre y tagline
- Opciones: **PreCorte**, **Pruébatelo**, **Antes de la Silla**.
- Elegido: **PreCorte**. Corto, en español, dice qué hace. Falta comprobar dominio y marca (hipótesis).
- Tagline: **Mira tu corte antes de sentarte en la silla.**

## 2. Problema
- El cliente no sabe explicar qué corte quiere. Trae fotos de Pinterest o Instagram que no muestran cómo le quedaría a él (validado).
- Explicar el corte y los cambios de idea a mitad son lo que más tiempo le quita al barbero (validado).
- Las fotos hechas con ChatGPT y otras IA cambian la cara del cliente; el barbero no se fía (validado).
- Hoy se resuelve hablando: el barbero explica en cada cita qué cortes no funcionan por tipo de pelo o forma de cabeza.

Fuente: un solo barbero, el piloto (notas de voz, 29/10/2026).

## 3. Usuario objetivo
- **Quien usa:** hombres que piden cortes de tendencia (degradados, mullet, mohicano) y llegan con fotos de referencia.
- **Quien paga:** la pequeña barbería que ya tiene app de reservas y capta clientes por reseñas de Google.
- **Primer usuario:** un barbero de confianza del autor, en Madrid. Después, otras barberías de Madrid (número sin cifrar).

## 4. Solución propuesta
La barbería pone un QR; el cliente lo escanea sin crear cuenta. Elige uno de los 10 cortes del barbero y se lo prueba sobre su selfie: la app detecta el pelo, lo "rapa" con el tono de piel y monta el corte encima, sin regenerar la cara. Cada corte trae una ficha de a quién le favorece. El cliente le enseña el resultado en su móvil al barbero; la imagen es solo suya y decide si la guarda o la comparte.

## 5. Funcionalidades clave (MVP)
| Funcionalidad | Prioridad | Criterio de aceptación |
| --- | --- | --- |
| Acceso por QR o enlace de la barbería, sin cuenta | Must | Escanear el QR abre el catálogo de esa barbería en menos de 5 s sin pedir registro. |
| Catálogo de 10 cortes con ficha "a quién le queda bien" | Must | Los 10 cortes confirmados aparecen con maqueta y ficha de forma de cara y tipo de pelo. |
| Prueba del corte sobre la selfie, sin alterar la cara | Must | Con una selfie frontal, el corte se superpone y la piel de la cara de las cejas hacia abajo queda idéntica al original, salvo una franja estrecha junto al pelo (patillas, barba) donde se difumina el borde. Detalle en el invariante de `SPEC.md`. |
| Pantalla "Enséñaselo a tu barbero" | Must | El corte elegido se ve a pantalla completa con su nombre, listo para enseñarlo en la silla. |
| La imagen solo la tiene el cliente | Must | Ni la selfie ni el resultado salen del móvil salvo que el cliente lo comparta él mismo. |
| Guardar o compartir la imagen con marca de agua de la barbería | Should | |
| Contador de usos para medir el piloto | Should | |
| Probar varios cortes y comparar dos lado a lado | Could | |
| Envío automático a la barbería, vídeo en tiempo real, vistas realistas con IA, reseñas automáticas, reservas, cobros, historial | Won't | Fuera del MVP. |

## 6. Diferenciación
- **Frente a ChatGPT y otras IA generativas:** no se regenera la imagen; la cara del cliente queda intacta, que es lo que pide el barbero (hipótesis técnica sin probar).
- **Frente a PenteIA (Brasil):** mismo flujo de QR y selfie, ya en producción, pero solo en Brasil, cobra por número de simulaciones y genera la imagen en servidor en 10 a 60 s (validado, `investigacion.md`). PreCorte procesa en el móvil y no limita usos. No sabemos si PenteIA altera la cara.
- **Frente a Perfect Corp (YouCam) y apps de consumo:** catálogos genéricos, vendidos por API a marcas o al usuario final; PreCorte muestra solo los cortes que hace esa barbería, con su ficha.
- **Frente a Booksy y Treatwell:** no ofrecen prueba de cortes en España (validado); PreCorte complementa su app de reservas.

## 7. Modelo de negocio
- Suscripción mensual fija para la barbería, sin comisiones por cliente: el barbero rechaza las comisiones tras su experiencia con Treatwell (validado).
- Rango de precio barajado: 10 a 20 € al mes (hipótesis). Queda por debajo de Booksy, que cuesta 34,99 € + IVA al mes, y de PenteIA, R$ 59,90 a 149,90 (validado, `investigacion.md`).
- Coste por uso casi nulo: todo corre en el móvil y los modelos pesan unos 4,6 MB (hipótesis hasta medir en móviles reales).
- Más adelante, ingresos por afiliados de moda en una fase de estilo (fuera de alcance).

## 8. Riesgos y preguntas abiertas
- **Técnico (el mayor):** que el corte sobre la cabeza "rapada" parezca una peluca, sobre todo en los 5 cortes muy cortos.
- **Precisión desigual:** el modelo de pelo acierta menos según región y tipo de pelo, y falla más con trenzas, crestas y gorras (validado en su ficha). Las pruebas deben incluir variedad de tonos de piel y tipos de pelo.
- **Mercado:** solo un barbero validó el dolor. BarberBlend AI, un SaaS parecido, no tiene suscripciones activas. ¿Pagan las barberías por una herramienta suelta?
- **Motivación:** ¿el cliente la usa mientras espera o le da pereza?
- **Legal (RGPD):** decisión tomada: la barbería no recibe fotos, porque no tiene base legal para guardarlas. El cliente se queda la imagen y decide si la comparte. Si nadie más que el cliente trata la imagen, tampoco haría falta consentimiento de menores (hipótesis, confirmar con revisión legal antes del piloto).
- **Contenido:** ¿quién diseña las 10 maquetas y cuánto cuesta? ¿Puede el barbero aportar fotos?
- **Pendiente con el barbero:** si su app es Booksy, si pagaría y cuánto, cuántos clientes atiende por semana.
- **Mercado en Madrid:** no hay cifra publicada de barberías; sacarla del censo de locales del Ayuntamiento.

## 9. Próximos pasos
1. **Esta semana:** prueba técnica (T-04) con 10 a 15 selfies reales de distinto largo de pelo, tono de piel y tipo de pelo, y 2 cortes (taper fade y buzz cut). Criterio: el barbero no lo ve como peluca.
2. Cerrar con el barbero las dudas abiertas (app de reservas, precio, clientes por semana, fotos de sus cortes).
3. Probar la demo de PenteIA para comparar calidad y si cambia la cara.
4. Revisión legal breve del flujo sin envío automático a la barbería, incluido el caso en que el cliente le comparte la imagen por su cuenta (y si la barbería puede conservarla), también con menores. Y número de barberías de Madrid en el censo de locales.
5. Si la prueba técnica pasa, montar el piloto de 4 a 8 semanas y, al cerrarlo, ofrecer precio de fundador a 3 a 5 barberías de Madrid.

**Nivel de despliegue recomendado para empezar: 0 (prototipo).** El supuesto que decide todo es técnico (que la superposición sea creíble) y se comprueba con un prototipo local antes de construir app, catálogo o backend.
