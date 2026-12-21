# Spec: Cuentas de alumno (Student Accounts)

**Fase:** 3 — Alumnos en la app  
**Estado:** `draft`  
**Última actualización:** 2026-11-16  
**Decisión:** [ADR 0005](../../../docs/decisions/0005-boxing-gym-student-accounts.md). Sustituye a [`user-management.md`](user-management.md).

---

## Historia

> Como administrador del gimnasio, quiero dar acceso a la app a un alumno registrando su email, para que reciba una invitación, elija su contraseña y pueda hacer pedidos y apuntarse a clases desde la web o el móvil.

> Como alumno, quiero poder recuperar mi contraseña si la olvido, sin depender del administrador.

---

## Contexto

- Las cuentas viven en Supabase Auth. `students.auth_user_id` enlaza al alumno con su usuario, y los permisos están en `app_metadata.permissions` (`student`, `instructor`, `admin`).
- Hoy `POST /students` y `PATCH /students/{id}` con `system_access` crean el usuario con una contraseña aleatoria que nadie recibe y `email_confirm: true`. Esas cuentas no se pueden usar. Esta spec cambia **cómo** se crea la cuenta, no **quién** la crea: sigue siendo solo el admin.
- No hay registro abierto: ningún endpoint ni pantalla permite crearse una cuenta.

---

## Dar acceso: invitación

`POST /students` y `PATCH /students/{id}` mantienen el campo `system_access: { "permissions": [...] }`. Cambia lo que hacen con él cuando el alumno **no** tiene cuenta:

1. Llamar a `supabase.auth.admin.invite_user_by_email(email, {"redirect_to": AUTH_REDIRECT_URL})` con el **email efectivo** de la petición: en `PATCH`, el nuevo si viene en el body y, si no, el guardado. Supabase crea el usuario sin contraseña y envía el email de invitación. Si ya existía un usuario sin confirmar con ese email, Supabase devuelve ese mismo usuario y reenvía la invitación; si existe y está confirmado, devuelve `email_exists` (422), que la API traduce a **409** "Ese email ya tiene una cuenta".
2. Si el usuario devuelto ya está enlazado a **otro** alumno, **409** sin tocar nada.
3. Guardar `auth_user_id` en el alumno, junto con el resto de cambios de la petición.
4. Poner `app_metadata.permissions` con `update_user_by_id`. Los permisos nunca van en `user_metadata`, que el propio usuario puede modificar.
5. **Nunca se borra el usuario** para deshacer el alta: el usuario devuelto puede ser uno anterior. Si el paso 1 falla, no se crea ni se modifica el alumno. Si falla el 3 o el 4, se devuelve el error y repetir la misma petición completa el alta: Supabase devuelve el mismo usuario y los pasos 3 y 4 se pueden repetir sin efecto adicional. Un usuario invitado sin alumno enlazado no tiene acceso a nada (`get_current_student` responde 403).

El enlace se guarda antes que los permisos para que un alta interrumpida deje siempre al alumno enlazado: así "Reenviar acceso" y un nuevo `system_access` la completan.

Si el alumno **ya** tiene cuenta, `system_access` solo actualiza los permisos, como hoy. Un `PATCH` que cambia el `email` de un alumno con cuenta responde **409**: cambiar el email también en Supabase queda fuera de alcance, y así ningún enlace sale a una dirección que ya no es la suya.

Desaparece la generación de contraseñas en `app/students/service.py`.

### `POST /students/{id}/invitation`
Reenvía el acceso ("Reenviar acceso" en el panel). Solo admin. Supabase no indica si el usuario ya eligió contraseña, porque abrir el enlace de invitación ya confirma el email. Por eso este endpoint no lo necesita saber:

- Usuario sin `email_confirmed_at`: reenvía la invitación (`invite_user_by_email`, como en el alta).
- Usuario con `email_confirmed_at`: envía el email de recuperación de contraseña, que lleva a la misma `/auth/set-password`.

| Código | Motivo |
|---|---|
| 204 | Invitación o recuperación enviada |
| 404 | Alumno no encontrado |
| 409 | El alumno no tiene cuenta (darle acceso con `system_access`) |

### Campo nuevo en la respuesta de alumno

`access_status`: `none` (sin cuenta) | `invited` (sin `email_confirmed_at`: no ha abierto el enlace) | `active` (con `email_confirmed_at`: ha abierto el enlace, aunque puede que no haya elegido contraseña). Se calcula a partir del usuario de Supabase, como ya se hace con `permissions`. El panel muestra "Reenviar acceso" en `invited` y `active`.

---

## Elegir y recuperar la contraseña (frontend)

- **`/auth/set-password`:** página pública a la que llevan los enlaces de invitación y de recuperación. Supabase abre la sesión con el token del enlace, y el alumno escribe la contraseña dos veces (`supabase.auth.updateUser({ password })`). Al terminar, entra en su área.
- **"¿Olvidaste tu contraseña?"** en `/login`: pide el email y llama a `supabase.auth.resetPasswordForEmail(email, { redirectTo })`. La respuesta es siempre la misma, exista o no el email, para no revelar quién tiene cuenta.
- **Cuentas creadas antes de esta spec** (con contraseña aleatoria) entran por "¿Olvidaste tu contraseña?". No hace falta migrarlas.
- **Enlace caducado:** la página lo explica y ofrece pedir otro: recuperación para cuentas activas, o pedir al gimnasio que reenvíe la invitación.

---

## Identidad del alumno en la API

Dependencia nueva `get_current_student` en `app/auth.py`, para todos los endpoints "míos" (pedidos, clases):

1. Exige el permiso `student` en el JWT.
2. Rechaza con **403** cualquier token que lleve `admin`, antes de buscar al alumno. Hoy `system_access.permissions` acepta cualquier lista y `require_student` también admite `admin`, así que esta dependencia no reutiliza `require_student` tal cual ([ADR 0005](../../../docs/decisions/0005-boxing-gym-student-accounts.md), punto 3).
3. Busca el alumno por `auth_user_id = sub`.
4. Sin alumno enlazado → **403**. Alumno con `is_active = false` → **403** con `detail` "Cuenta inactiva", para que la app muestre un mensaje claro.
5. Devuelve el alumno. Los endpoints usan **su** `id`: nunca aceptan `student_id` en la URL, el body ni la query.

Un token de admin nunca se resuelve a un alumno, aunque su usuario esté enlazado a una fila de `students`: los endpoints de alumno y los de admin son distintos.

---

## Área del alumno (frontend)

- `studentGuard`: exige el permiso `student`. Hoy `staffGuard` manda a los alumnos a la landing; pasa a mandarlos a su área.
- Tras el login, se redirige por rol: staff al panel y alumnos a su área.
- El área del alumno es la base de las pantallas de pedidos y clases. Esta spec solo crea el contenedor: la navegación y un inicio con su nombre.

---

## Configuración (por escuela)

| Dónde | Qué |
|---|---|
| Supabase → Auth → SMTP | Proveedor de email propio. El servicio por defecto solo envía al equipo del proyecto |
| Supabase → Auth → URL configuration | `https://<dominio>/auth/set-password` como redirect permitido |
| Supabase → Auth → Email templates | Textos de invitación y recuperación en español, con el nombre de la escuela |
| API `.env` | `AUTH_REDIRECT_URL` |

En la app nativa, el mismo enlace `https://` abre la app gracias a los universal links (iOS) y app links (Android) del dominio de la escuela. Así una sola URL de redirect sirve para la web y para el móvil. Se configura con el setup de Capacitor ([ADR 0004](../../../docs/decisions/0004-boxing-gym-mobile-capacitor.md)).

---

## Pruebas

- Dar acceso invita al email efectivo (también cuando el mismo `PATCH` cambia el email), enlaza `auth_user_id` y pone los permisos en `app_metadata`.
- Un fallo al poner los permisos deja al alumno enlazado y no borra el usuario. Repetir la petición completa el alta.
- Un usuario devuelto que ya está enlazado a otro alumno: 409 y nada cambia. Cambiar el email de un alumno con cuenta: 409.
- Reenviar: invitación si el email no está confirmado, recuperación si lo está; 409 sin cuenta y 403 si no es admin.
- `get_current_student`: 403 sin permiso `student`, con permiso `admin` (aunque también tenga `student` y un alumno enlazado), sin alumno enlazado o con el alumno inactivo.
- `tests/test_router_guards.py` sigue pasando: el router nuevo declara su guard.

---

## Fuera de alcance

- Quitar el acceso borrando el usuario. Se hace con `is_active = false`.
- Login con Google o Apple, y enlaces mágicos sin contraseña.
- Que el alumno cambie su email.
- Instructores con área propia.
