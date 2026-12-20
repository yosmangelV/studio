Refina la definición de producto de un proyecto mediante el debate entre agentes y déjala lista para que el humano la apruebe (Puerta 1).

Uso: `/producto <slug>`, por ejemplo `/producto barber-preview`. El slug llega en `$ARGUMENTS`.

Tú (la sesión principal) eres quien orquesta: los subagentes no hablan entre sí, así que les pasas tú las respuestas de unos a otros. No escribes el SPEC tú mismo.

## Pasos

1. **Comprueba las entradas.** Las Fases 1 y 2 viven en el repo privado, en `../studio-ideas/$ARGUMENTS/`.
   - Si existe con al menos `idea.md` o `one-pager.md`, sigue normalmente.
   - Si no está disponible (por ejemplo, en GitHub Actions, o porque no se añadió el directorio) pero existe `projects/$ARGUMENTS/SPEC.md`, sigue solo con el SPEC y avisa al usuario de que el debate no tuvo el contexto de producto.
   - Si no existe ninguno de los dos, para y dile al usuario que haga antes la Fase 1 y la Fase 2 en `../studio-ideas/$ARGUMENTS/`.
   - Recuerda a todos los subagentes que studio es público: nada estratégico ni personal en el SPEC.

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
   - Preguntas de producto (`P-xx`) que tiene que responder, que están en `../studio-ideas/$ARGUMENTS/producto.md`.
   - La lista de tareas `T-xx` con su responsable y su tamaño.
   - Cómo aprobar: `/construir` exige un árbol limpio y comprueba la aprobación sobre `main`, así que el SPEC aprobado tiene que estar fusionado en `main` antes. Pasos: cambiar `## Estado` a `Aprobado para desarrollo` (o pedírtelo), hacer commit del SPEC en una rama `docs/$ARGUMENTS-spec`, abrir el PR como borrador, revisarlo y fusionarlo, y después usar `/construir $ARGUMENTS T-xx`. Los cambios de `../studio-ideas/$ARGUMENTS/producto.md` se suben aparte, con un commit en studio-ideas.

No escribas código ni crees ramas en este comando. No uses nunca la raya larga (em dash).
