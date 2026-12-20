# Investigación: PreCorte
**Fecha:** 19/12/2026 · **Modo:** Mercado y Regulación

## Respuesta corta
- Ni Booksy ni Treatwell ofrecen prueba de cortes en sus páginas de precios de España. El hueco que dejan sigue abierto.
- El competidor más parecido, PenteIA, está en producción solo en Brasil. Cobra por simulación y usa IA en servidor (30 a 60 s por imagen).
- El cambio técnico más útil: MediaPipe tiene un modelo solo de pelo de 0,78 MB, con mejor precisión publicada que el multiclase de 16,4 MB que usa la especificación. Para la piel de la cara bastan los puntos del FaceLandmarker.
- RGPD: una foto no es por sí sola un dato biométrico de categoría especial. Lo es cuando se trata para identificar a la persona, y PreCorte no identifica a nadie. Aun así conviene revisión legal del envío por WhatsApp y de los menores de 14 años.
- El precio de referencia del barbero se confirma: Booksy cuesta 34,99 € + IVA al mes. Una herramienta suelta de 10 a 20 € quedaría por debajo de su app de reservas.

## Competidores y alternativas
| Nombre | Qué hace | Precio | Punto fuerte | Hueco que deja | Fuente |
|---|---|---|---|---|---|
| PenteIA (Brasil) | QR por barbería; el cliente elige corte, sube selfie y la IA genera la simulación; se comparte por WhatsApp | R$ 59,90/mes (20 simulaciones, 6 cortes) y R$ 149,90/mes (60, 10 cortes) | Mismo flujo que PreCorte, ya en producción | Solo Brasil y portugués; cobra por simulación; tarda 10 a 60 s según su propia web | [penteia.com.br](https://penteia.com.br/), [TabNews](https://www.tabnews.com.br/razeradev/lancei-um-saas-de-simulacao-de-corte-de-cabelo-com-ia-para-barbearias-aprendizados-e-desafios) |
| Perfect Corp (YouCam) | Prueba virtual de peinados para salones, por API, widget web o SDK | No publicado; precio bajo contacto (plan Enterprise) | Catálogo amplio, tecnología madura | Pensado para marcas y webs, no para la barbería pequeña; catálogo genérico | [Perfect Corp](https://www.perfectcorp.com/es/business/showcase/virtual-hairstyles), [planes](https://perfectcorp.com/business/plan) |
| Booksy | Reservas, pagos, marketing y fidelización | 34,99 € + IVA/mes; 8 € + IVA por empleado extra; Boost 30 % de la primera visita (tope 50 €) | Lo usa probablemente el piloto | No ofrece prueba de cortes ni IA en su lista de funciones | [Booksy precios ES](https://biz.booksy.com/es-es/precios) |
| Treatwell | Marketplace y agenda para salones | Cuota mensual no publicada; 25 % por cliente nuevo del marketplace; permanencia de 12 meses | Captación de clientes nuevos | No ofrece prueba de cortes; comisión que el barbero rechaza | [Treatwell precios ES](https://www.treatwell.es/partners/precios/) |
| Apps de consumo (YouCam, Barber AI y otras) | Probarse cortes con una foto | Gratis o suscripción del usuario | Ya las usa el cliente | Sin relación con la barbería ni sus cortes | [YouCam](https://yce.perfectcorp.com/es/features/male-haircut-simulator) |
| BarberBlend AI | SaaS parecido, sin suscripciones activas según `idea.md` | Sin verificar | | | No verificado en esta investigación |

## Hallazgos por pregunta

### 1. RGPD: selfies procesadas en el móvil y enviadas por WhatsApp
- **Foto no es igual a dato biométrico.** El RGPD define los datos biométricos como datos "obtenidos a partir de un tratamiento técnico específico", y la AEPD recuerda que son categoría especial cuando se usan para identificar ([AEPD, nota de prensa 2020](https://www.aepd.es/es/prensa-y-comunicacion/notas-de-prensa/AEPD-publica-listado-equivocos-biometrica)). Un informe de la AEPD dice que solo son categoría especial cuando el tratamiento técnico va dirigido a la identificación biométrica ([AEPD, informe 2021-0047](https://www.aepd.es//documento/2021-0047.pdf), visto en resultados de búsqueda, no abierto).
- **PreCorte no identifica.** Extrae puntos de la cara para colocar el corte, no para saber quién es (inferencia). La ficha del modelo multiclase de MediaPipe declara fuera de alcance el reconocimiento de identidad ([ficha del modelo](https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass)).
- **Procesar solo en el móvil** reduce mucho el riesgo, porque PreCorte no recibe ni guarda la imagen (inferencia). No encontré un pronunciamiento de la AEPD sobre el procesamiento exclusivo en el dispositivo.
- **El envío por WhatsApp** lo hace el cliente. La barbería pasa a recibir y conservar una foto del cliente, y eso es tratamiento suyo (inferencia, pendiente de revisión legal).
- **Menores.** En España solo los mayores de 14 años pueden consentir por sí mismos; por debajo, hace falta el consentimiento de quien tenga la patria potestad o tutela ([AEPD, FAQ 1001](https://www.aepd.es/preguntas-frecuentes/10-menores-y-educacion/FAQ-1001-cual-es-la-edad-para-que-los-menores-puedan-prestar-consentimiento-para-tratar-sus-datos-personales)). Si la base fuera el consentimiento, haría falta un control de edad o un aviso para padres (inferencia).
- **No verificado:** el texto del considerando 51 del RGPD sobre fotografías. EUR-Lex no cargó; hay que leerlo en la fuente oficial.

### 2. Segmentación de pelo con MediaPipe en el navegador móvil
Datos de la [guía oficial del Image Segmenter](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter) y de las fichas de cada modelo:

| Modelo | Entrada | Clases | Latencia Pixel 6 (CPU / GPU) | Tamaño | Precisión publicada |
|---|---|---|---|---|---|
| HairSegmenter | 512 × 512 | fondo, pelo | 57,9 / 52,1 ms | 0,78 MB | mIoU 81,5 % en 1.445 selfies de 17 regiones; de 75,2 % (África occidental) a 86,9 % (Asia meridional) ([ficha](https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Hair)) |
| SelfieMulticlass (el de la especificación) | 256 × 256 | fondo, pelo, piel del cuerpo, piel de la cara, ropa, otros | 217,8 / 71,2 ms | 16,4 MB | mIoU 77,2 % global (todas las clases); de 68,3 % (tonos de piel Monk 9 y 10) a 79,2 % (tono 6) ([ficha](https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass)) |

- El HairSegmenter tiene más resolución, es 20 veces más ligero y más rápido en CPU.
- Sus limitaciones declaradas encajan con el riesgo de PreCorte: puede fallar con mechones finos, trenzas largas, crestas tipo mohicano y pelo tapado por gorras ([ficha](https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Hair)).
- Hay diferencias de precisión por región y por tono de piel. Las fotos de T-04 deben incluir variedad de tonos de piel y tipos de pelo.
- La máscara de piel de la cara se puede construir con el contorno del FaceLandmarker en lugar del modelo multiclase (inferencia, comprobar en T-04).

### 3. Competidores en España; Booksy y Treatwell
- No encontré ninguna herramienta para barberías en España con el flujo QR más prueba de cortes.
- Las páginas de precios de Booksy y Treatwell para España no mencionan prueba de cortes ni IA ([Booksy](https://biz.booksy.com/es-es/precios), [Treatwell](https://www.treatwell.es/partners/precios/)).
- PenteIA confirma que el flujo tiene sentido y existe un producto en producción. Su autor dice que sigue ajustando la calidad de las simulaciones y el alta de barberías ([TabNews](https://www.tabnews.com.br/razeradev/lancei-um-saas-de-simulacao-de-corte-de-cabelo-com-ia-para-barbearias-aprendizados-e-desafios)). No hay datos públicos de adopción.

### 4. Precios de herramientas para barberías en España
- Booksy: 34,99 € + IVA al mes, más 8 € por empleado; Boost cobra un 30 % de la primera visita, con tope de 50 € + IVA ([Booksy](https://biz.booksy.com/es-es/precios)).
- Treatwell: no publica la cuota; 25 % por cliente nuevo del marketplace, 0 % en reservas repetidas, permanencia de 12 meses ([Treatwell](https://www.treatwell.es/partners/precios/)). Capterra indica un precio inicial de 29 € en España, sin detallar plan ([Capterra](https://www.capterra.es/software/181827/treatwell-connect), visto en resultados de búsqueda).
- PenteIA en Brasil: R$ 59,90 y R$ 149,90 al mes, con límite de simulaciones ([penteia.com.br](https://penteia.com.br/)).
- El barbero dijo que las apps completas cuestan 40 a 50 € al mes; con dos o tres empleados, Booksy está en ese rango (cálculo propio con los precios de Booksy).

### 5. Número de barberías en España
- No hay una cifra oficial que separe barberías de peluquerías: el CNAE 2025 las agrupa en el código 96.21 "Peluquerías y barberías" ([conversor CNAE](https://www.conversoriaecnae.es/cnae-2009/9602/actualizacion/actualizacion-peluqueria-y-otros-tratamientos-de-belleza)).
- eInforma cuenta 33.882 empresas en el 96.21, con balances de 2024 ([eInforma](https://www.einforma.com/informes-sectoriales/cnae-9621-empresas-peluquerias-y-barberias)). Probablemente se queda corto, porque muchos autónomos no depositan balances (inferencia).
- El INE contaba 237.413 empresas activas en "Otros servicios" a 1 de enero de 2025, un grupo mucho más amplio ([INE, DIRCE 2025](https://ine.es/dyngs/Prensa/DIRCE2025.htm)). El desglose por CNAE está en su anexo Excel, no consultado.
- **Madrid (ciudad del piloto):** no encontré una cifra publicada. El Ayuntamiento mantiene un censo de locales de actividad económica; filtrarlo por la actividad de peluquería es la vía para obtenerla. Su evaluación de la campaña de inspección de peluquerías de 2025 existe, pero el PDF devolvió error 403 y no pude leerlo ([madrid.es](https://www.madrid.es/UnidadesDescentralizadas/Consumo/EspecialInformativo/EspacioEmpresarios/02Inspecci%C3%B3n/Evaluaci%C3%B3nCampa%C3%B1asDeInspecci%C3%B3n_2026/Ev_Peluquer%C3%ADas2025.pdf)).

### 6. Afiliados de moda (fase futura)
- Lefties (Inditex) está en Awin España: 4 % de comisión (6 % para creadores de contenido) y cookie de 2 días ([Awin, Lefties ES](https://ui.awin.com/merchant-profile/25103)).
- Zara gestiona su programa "Zara Ambassadors" con Captiv8, disponible en Estados Unidos; en Europa no está claro ([Creator Hero](https://www.creator-hero.com/es/blog/zara-affiliate-program-in-depth-review-pros-and-cons), blog de terceros).
- Shein tiene programa en Awin España, pero las comisiones que dan los blogs se contradicen (de 3 % a 20 %); no pude abrir su ficha.

## Qué cambia en la idea
**Se confirman**
- El hueco: ni Booksy ni Treatwell ofrecen prueba de cortes.
- El flujo QR, sin cuenta y con envío por WhatsApp: PenteIA lo usa en producción.
- El rango de precio: 10 a 20 € al mes queda por debajo de Booksy (34,99 €) y de PenteIA al cambio (inferencia).
- Procesar en el móvil y no identificar a nadie es la opción con menos riesgo legal.

**Se debilitan o cambian**
- El modelo de la especificación: el HairSegmenter (0,78 MB) más el contorno del FaceLandmarker sustituye al multiclase (16,4 MB). Baja la descarga de unos 20 MB a unos 4,6 MB.
- "La IA cambia la cara" como diferencia: PenteIA y Perfect Corp no publican si su IA altera la cara. La ventaja es plausible, pero no está demostrada frente a ellos.
- El mercado en cifras: no hay un recuento fiable de barberías; la cifra útil será la de la ciudad del piloto.

**Nuevas preguntas**
- ¿Cuántas barberías hay en Madrid? (censo de locales del Ayuntamiento)
- Decidido el 19/12/2026: la barbería no recibe fotos porque no tiene base legal para guardarlas; el cliente se queda la imagen y decide si la comparte. Falta confirmar con revisión legal que así no hace falta consentimiento, tampoco de menores de 14 años. La revisión debe cubrir también el caso en que el cliente le envía la imagen a la barbería por su cuenta y si esta puede conservarla.
- ¿Probar PenteIA con su demo para comparar la calidad y si cambia la cara?

## Fuentes
- [AEPD, nota sobre equívocos en biometría (2020)](https://www.aepd.es/es/prensa-y-comunicacion/notas-de-prensa/AEPD-publica-listado-equivocos-biometrica)
- [AEPD, FAQ 1001: edad de consentimiento de menores](https://www.aepd.es/preguntas-frecuentes/10-menores-y-educacion/FAQ-1001-cual-es-la-edad-para-que-los-menores-puedan-prestar-consentimiento-para-tratar-sus-datos-personales)
- [AEPD, informe 2021-0047](https://www.aepd.es//documento/2021-0047.pdf) (solo resultados de búsqueda)
- [Google, guía del Image Segmenter de MediaPipe](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter)
- [Ficha del modelo HairSegmenter](https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Hair)
- [Ficha del modelo SelfieMulticlass](https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass)
- [Booksy, precios España](https://biz.booksy.com/es-es/precios)
- [Treatwell, precios España](https://www.treatwell.es/partners/precios/)
- [Capterra, Treatwell Connect](https://www.capterra.es/software/181827/treatwell-connect) (solo resultados de búsqueda)
- [PenteIA](https://penteia.com.br/)
- [TabNews, lanzamiento de PenteIA](https://www.tabnews.com.br/razeradev/lancei-um-saas-de-simulacao-de-corte-de-cabelo-com-ia-para-barbearias-aprendizados-e-desafios)
- [Perfect Corp, peinados virtuales](https://www.perfectcorp.com/es/business/showcase/virtual-hairstyles) y [planes](https://perfectcorp.com/business/plan)
- [YouCam, simulador de cortes para hombre](https://yce.perfectcorp.com/es/features/male-haircut-simulator)
- [eInforma, CNAE 9621](https://www.einforma.com/informes-sectoriales/cnae-9621-empresas-peluquerias-y-barberias)
- [Conversor CNAE 2009 a 2025](https://www.conversoriaecnae.es/cnae-2009/9602/actualizacion/actualizacion-peluqueria-y-otros-tratamientos-de-belleza)
- [INE, DIRCE 2025](https://ine.es/dyngs/Prensa/DIRCE2025.htm)
- [Ayuntamiento de Madrid, evaluación de la campaña de peluquerías 2025](https://www.madrid.es/UnidadesDescentralizadas/Consumo/EspecialInformativo/EspacioEmpresarios/02Inspecci%C3%B3n/Evaluaci%C3%B3nCampa%C3%B1asDeInspecci%C3%B3n_2026/Ev_Peluquer%C3%ADas2025.pdf) (no se pudo abrir, error 403)
- [Awin, Lefties ES](https://ui.awin.com/merchant-profile/25103)
- [Creator Hero, programa de afiliados de Zara](https://www.creator-hero.com/es/blog/zara-affiliate-program-in-depth-review-pros-and-cons)
