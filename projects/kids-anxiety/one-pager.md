# Lumi · One-pager

**Estado:** Fase 2 · actualizado 2026-12-19 con investigacion.md y decisiones del fundador

## 1. Nombre y tagline
Opciones: **Lumi**, Brújula, Alarma Amiga.
Elegido: **Lumi**. Corto, sirve como personaje y ya es la base del primer juego ("La alarma de Lumi").
Tagline: **Entiende tu alarma interior, jugando.**

## 2. Problema
Niños de 8 a 12 años sienten ansiedad, vergüenza, miedo a exponerse o frustración que no saben nombrar ni manejar. Sus padres no siempre saben qué pasa ni cuándo buscar ayuda profesional. Hoy se recurre a terapia (50 a 65 € por sesión online), libros de emociones, apps generalistas de mindfulness o Mightier, que es estadounidense, necesita sensor y cuesta 28 a 40 USD al mes. No se encontró ninguna app en español para ansiedad de 8 a 12 años con base clínica (validado como ausencia de hallazgo, no como prueba).

## 3. Usuario objetivo
- **Usa:** niño o niña de 8 a 12 años con ansiedad, preocupaciones, miedo escénico, vergüenza o dificultad con la frustración. Sin diagnóstico previo.
- **Paga, consiente y supervisa:** padres o cuidadores. Por debajo de 14 años su consentimiento es obligatorio (validado, art. 7 LOPDGDD).
- **Colaboradora clínica:** una psicóloga colaboradora, define la lógica de cada juego y los límites de seguridad.

## 4. Solución propuesta
Mini-juegos narrados en audio que enseñan a reconocer y nombrar emociones y a elegir qué hacer. El primero, "La alarma de Lumi", explica qué es la ansiedad con la metáfora de una alarma (validado por la psicóloga). Se refuerza practicar, nunca acertar. Los padres ven un resumen de lo practicado y reciben un aviso si el niño marca algo preocupante. Claim decidido: **aprendizaje emocional** ("aprende a entender tus emociones jugando"), sin hablar de tratar ni reducir la ansiedad. El claim decide si la app es producto sanitario; queda pendiente de confirmar con un experto.

## 5. Funcionalidades clave (MVP)
| Funcionalidad | Prioridad | Criterio de aceptación |
|---|---|---|
| Mini-juego "La alarma de Lumi": mapa corporal, nombrar emoción, qué activó la alarma, para qué sirve, qué puede hacer Lumi, check-in final | Must | Un niño de 8 años completa el flujo solo, con narración en audio, en 3 a 5 minutos |
| Selector de 6 emociones (alegría, tristeza, miedo, rabia, frustración, "no sé") con rueda simplificada | Must | Al elegir "no sé" se ofrece la rueda, y siempre se puede seguir sin elegir |
| Sin fallos: refuerzo por practicar | Must | Ninguna pantalla muestra error, puntuación negativa ni pérdida de progreso |
| Cuenta de adulto con consentimiento verificable y vista resumida (emociones practicadas y frecuencia, no cada respuesta) | Must | El adulto da el consentimiento antes de la primera sesión, ve solo el resumen, y el niño ve en pantalla qué se comparte |
| Alerta al adulto, solo con entradas por selección | Must | Elegir una respuesta de la lista de la psicóloga avisa al adulto con recursos (024, 112), y el niño sabe que se avisa |
| Medición propia de la prueba (sesiones repetidas, uso de "no sé"), sin analítica de terceros | Should | Exportable por niño sin datos identificativos y sin SDK de terceros |
| Emoción "vergüenza" o "nervios" | Could | Pendiente de decisión con la psicóloga |
| Texto libre o voz, módulo de habla, banco de técnicas, rachas, IA, pagos | Won't (v1) | Fuera del MVP |

## 6. Diferenciación
- **Frente a Mightier:** sin hardware, en español, centrada en psicoeducación y no solo en regulación fisiológica, y pensada para un precio menor (hipótesis de precio).
- **Frente a Headspace y apps de mindfulness:** específica de ansiedad y de 8 a 12 años, con una psicóloga que fija qué evitar en cada técnica.
- **Frente a terapia:** complemento entre sesiones o antes de pedir ayuda; no la sustituye.
- Encaja con lo que mejor resultado da en la evidencia: enfoque cognitivo-conductual, mejor con apoyo humano (validado, con evidencia débil).

## 7. Modelo de negocio
Freemium pagado por los padres (hipótesis). No hay datos publicados de disposición de pago; la referencia directa es Mightier (28 a 40 USD al mes, con sensor). El MVP no cobra nada.

## 8. Riesgos y preguntas abiertas
- **Eficacia:** los juegos para ansiedad infantil muestran un efecto pequeño e incierto, con problemas de adherencia, y no hay datos de transferencia a la vida real (validado). Es el riesgo principal.
- **Producto sanitario:** depende del claim y quizá de la alerta de riesgo. Pendiente de experto en MDR.
- **Protección de datos:** la EIPD es casi segura (cumple 3 criterios de la AEPD). Pendiente de decidir quién la hace y quién actúa como delegado de protección de datos.
- **Seguridad:** qué cuenta como "preocupante", el protocolo de riesgo y el caso en que el problema está en la propia familia. Preguntas a la psicóloga sin respuesta escrita.
- **Confianza:** en apps de monitorización, 1 de cada 10 niños dice que se rompió la confianza con sus padres y un 7 % la esquiva. No hay datos sobre si cambia su sinceridad.
- **Tiendas:** la categoría Kids de Apple prohíbe la analítica de terceros, y las apps médicas reciben "greater scrutiny".
- **Técnico:** plataforma decidida: app móvil con Angular + Capacitor sobre el design system del monorepo (componentes en Storybook). Falta decidir cómo se vincula la cuenta del adulto con la del niño.
- **Experto legal:** no hay contacto todavía; hay que buscar un consultor de salud digital y protección de datos.

## 9. Próximos pasos
1. **Esta semana:** enviar a la psicóloga por escrito las preguntas pendientes (respuestas preocupantes, protocolo de riesgo, caso familiar, validar la vista resumida de padres, mapa corporal).
2. Preparar las preguntas para un consultor de salud digital y protección de datos (claim, alertas, EIPD) y buscar uno antes de cualquier prueba fuera de la familia.
3. Escribir el guion y grabar la narración de "La alarma de Lumi".
4. Definir el plan de prueba con 5 a 8 niños: medir si repiten sesión, uso de "no sé" y, una semana después, si usaron lo aprendido (indicador con la psicóloga).
5. Actualizar la página de Notion al nuevo alcance.

**Nivel de despliegue recomendado para empezar: 0 (prototipo).** Hay datos de salud de menores, una EIPD casi segura y la clasificación como producto sanitario sin resolver. Un prototipo Angular + Capacitor instalado en dispositivos de prueba (sin tiendas ni datos reales), probado en persona con la psicóloga presente, valida el juego sin esos riesgos. Se pasa a 1 cuando estén resueltos el claim, la EIPD y el protocolo de alertas.
