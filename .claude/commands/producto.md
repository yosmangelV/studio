Refina la definición de producto de un proyecto mediante el debate entre agentes y déjala lista para que el humano la apruebe (Puerta 1).

Uso: `/producto <slug>`, por ejemplo `/producto barber-preview`. El slug llega en `$ARGUMENTS`.

Tú (la sesión principal) eres quien orquesta: los subagentes no hablan entre sí, así que les pasas tú las respuestas de unos a otros. No escribes el SPEC tú mismo.

## Pasos

1. **Comprueba las entradas.** Debe existir `projects/$ARGUMENTS/` con al menos `idea.md` o `one-pager.md`. Si no existe, para y dile al usuario que haga antes la Fase 1 y la Fase 2.

2. **Debate de producto (máximo 3 rondas).**
   - Ronda 1: lanza `product-manager` para escribir o actualizar la parte de producto de `projects/$ARGUMENTS/SPEC.md`.
   - Lanza `product-critic` (una invocación nueva en cada ronda, para que tenga contexto limpio) para revisarla.
   - Si el veredicto es `NECESITA OTRA RONDA`, pásale las objeciones completas al `product-manager` y repite.
   - Para cuando el crítico diga `LISTO` o después de la ronda 3. Si quedan objeciones bloqueantes sin resolver, el `product-manager` las mueve a `## Preguntas abiertas`.

3. **Viabilidad técnica (máximo 2 rondas).**
   - Lanza `tech-lead` en modo viabilidad.
   - Si tiene objeciones, pásaselas al `product-manager` para que las responda y actualice el SPEC. Si quedan desacuerdos tras 2 rondas, se apuntan como preguntas abiertas para el humano.

4. **Plan técnico.** Lanza `tech-lead` en modo plan para que escriba Arquitectura, Modelo de dominio, Tareas y Riesgos técnicos. Si quedaron desacuerdos o preguntas abiertas, pídele un plan condicionado: las tareas que dependen de una pregunta quedan marcadas como bloqueadas por ella y el resto se planifica normalmente. En la Puerta 1 el humano decide esas preguntas.

5. **Puerta 1.** En `## Estado` del SPEC escribe: `Pendiente de aprobación (Puerta 1)` y la fecha. Después para y presenta al usuario:
   - Rondas que hubo y cómo terminó cada debate.
   - Decisiones de producto y técnicas tomadas.
   - Preguntas abiertas que tiene que responder.
   - La lista de tareas `T-xx` con su responsable y su tamaño.
   - Cómo aprobar: `/construir` exige un árbol limpio y comprueba la aprobación sobre `main`, así que el SPEC aprobado tiene que estar fusionado en `main` antes. Pasos: cambiar `## Estado` a `Aprobado para desarrollo` (o pedírtelo), hacer commit del SPEC en una rama `docs/$ARGUMENTS-spec`, abrir el PR como borrador, revisarlo y fusionarlo, y después usar `/construir $ARGUMENTS T-xx`.

No escribas código ni crees ramas en este comando. No uses nunca la raya larga (em dash).
