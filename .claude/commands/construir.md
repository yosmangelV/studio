Construye una tarea del SPEC con el equipo de agentes y abre un PR con evidencia, listo para que el humano lo revise (Puerta 2).

Uso: `/construir <slug> <T-xx>`, por ejemplo `/construir barber-preview T-03`. Los argumentos llegan en `$ARGUMENTS`.

Tú (la sesión principal) orquestas siguiendo el plan del `tech-lead`. Los subagentes no hablan entre sí: tú les pasas los resultados. No escribes código de la aplicación tú mismo.

## 0. Comprobaciones previas (si alguna falla, para y avisa)

- `git status` está limpio. Si hay cambios sin commit, pregunta al usuario qué hacer con ellos.
- `gh auth status` funciona (hace falta para el PR).
- Cambia a `main` y actualízalo (`git switch main && git pull --ff-only`). Las dos comprobaciones siguientes se hacen sobre ese `main`, no sobre la rama en la que estabas, para que una tarea marcada como hecha en un PR sin fusionar no cuente como dependencia cumplida.
- `projects/<slug>/SPEC.md` existe y su `## Estado` dice `Aprobado para desarrollo`. Si no, la Puerta 1 no está pasada.
- La tarea `T-xx` existe en `## Tareas`, no está marcada como `Bloqueada por` una pregunta abierta y sus dependencias están hechas.

## 1. Rama

Desde ese `main` actualizado, crea `feat/<slug>-<t-xx>-<descripcion-corta>` (en minúsculas y en inglés).

## 2. Plan

Lanza `tech-lead` en modo plan de ejecución para `T-xx`. Sigue el orden que devuelva.

## 3. Implementación

Lanza `backend-dev` y/o `frontend-dev` según el plan (backend primero si hay cambios de contrato). Pasa a cada uno la tarea, el plan y lo que haya devuelto el anterior.

## 4. Tests

Lanza `tester` con la tarea y las respuestas de los desarrolladores (incluidos los `data-testid`). Si encuentra bugs, vuelve al desarrollador responsable y luego otra vez al tester.

## 5. Accesibilidad (si la tarea toca interfaz)

Lanza `a11y-auditor`. Si dice `NO APTO`, pasa el informe a `frontend-dev`, después al `tester` (para que añada las comprobaciones propuestas) y vuelve a auditar. Como mucho 2 vueltas; si sigue NO APTO, para y pregunta.

## 6. Seguridad (siempre)

Lanza `security-auditor` en modo revisión de tarea. Si dice `RIESGO BLOQUEANTE`, pasa los hallazgos al responsable, después al `tester` y vuelve a auditar. Como mucho 2 vueltas; si sigue bloqueado, para y pregunta. Si sospecha que un secreto real se ha publicado, para de inmediato y avisa al usuario para que lo revoque.

## 7. Certificación

Lanza `code-reviewer` con los informes del a11y-auditor y del security-auditor. Si dice `CAMBIOS NECESARIOS`, reparte los hallazgos entre los responsables, vuelve a pasar por el tester, por el a11y-auditor si cambió la interfaz y por el security-auditor si la corrección cambió cualquier cosa dentro de su alcance (código de front o de servidor, HTML, dependencias, configuración, workflows, y también tests, fixtures y mocks). Solo se libra un cambio de texto en el SPEC, o en comentarios y descripciones de tests que no toquen credenciales, fixtures, mocks ni autenticación, y revisa otra vez. Como mucho 3 vueltas; si no se certifica, para y pregunta al usuario.

## 8. PR

Con el veredicto `CERTIFICADO`:

1. En el SPEC, marca `T-xx` como hecha (sin tocar nada más).
2. Haz commits con Conventional Commits y en inglés (por ejemplo `feat(barber-preview): add photo upload step (T-03)`).
3. Haz push de la rama y crea el PR como borrador con `gh pr create --draft` (sale de borrador el propietario). Cuerpo del PR, en español:
   - Tarea `T-xx` e historias `H-xx` que cubre.
   - Criterios de aceptación marcados.
   - Tests añadidos y resultado de la batería completa.
   - Resumen del informe de accesibilidad.
   - Resumen del informe de seguridad (sin valores de secretos).
   - Resumen del certificado del code-reviewer.
   - **Evidencia E2E**: los vídeos de los recorridos UJ los adjunta el workflow `e2e-<app>` en un comentario del PR. Si ese workflow aún no existe para esta app, indícalo y recomienda hacer antes la tarea T-00.

## 9. Puerta 2

Para y dale al usuario el enlace del PR. Nunca hagas merge: el PR lo revisan CodeRabbit y el propietario, y es el propietario quien lo fusiona.

No uses nunca la raya larga (em dash).
