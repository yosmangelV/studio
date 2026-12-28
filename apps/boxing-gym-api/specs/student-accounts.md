# Spec: Cuentas de alumno (Student Accounts)

**Fase:** 3 — Alumnos en la app  
**Estado:** `draft`  
**Última actualización:** 2026-11-16  
**Decisión:** [ADR 0005](../../../docs/decisions/0005-boxing-gym-student-accounts.md) y [ADR 0006](../../../docs/decisions/0006-boxing-gym-student-accounts-student-only.md). Sustituye a [`user-management.md`](user-management.md).

---

## Historia

> Como administrador del gimnasio, quiero dar acceso a la app a un alumno registrando su email, para que reciba una invitación, elija su contraseña y pueda hacer pedidos y apuntarse a clases desde la web o el móvil.

> Como alumno, quiero poder recuperar mi contraseña si la olvido, sin depender del administrador.

---

## Contexto

- Las cuentas viven en Supabase Auth. `students.auth_user_id` enlaza al alumno con su usuario, y los permisos están en `app_metadata.permissions` (`student`, `instructor`, `admin`). Una cuenta de alumno lleva solo `student` ([ADR 0006](../../../docs/decisions/0006-boxing-gym-student-accounts-student-only.md)): las de staff se gestionan aparte.
- Hoy `POST /students` y `PATCH /students/{id}` con `system_access` crean el usuario con una contraseña aleatoria que nadie recibe y `email_confirm: true`. Esas cuentas no se pueden usar. Esta spec cambia **cómo** se crea la cuenta, no **quién** la crea: sigue siendo solo el admin.
- No hay registro abierto: ningún endpoint ni pantalla permite crearse una cuenta.

---

## Dar acceso: invitación

`POST /students` y `PATCH /students/{id}` mantienen el campo `system_access: { "permissions": [...] }`. Solo acepta `["student"]`: cualquier otra lista es **422**. Con el alumno inactivo, **409**, y también si la misma petición trae `is_active: false`: las dos cosas no se combinan, y la API responde antes de enviar ningún email o tocar datos. Cambia lo que hacen con él cuando el alumno **no** tiene cuenta:

1. Calcular el **email efectivo** de la petición: en `PATCH`, el nuevo si viene en el body y, si no, el guardado.
2. Buscar si ya hay un usuario de Supabase con ese email, con la función `find_auth_user_by_email(email)` (ver *Migración*).
   - Con permiso `instructor` o `admin`: **409** "Ese email es de una cuenta de staff", antes de enviar ningún email, y nada cambia.
   - Enlazado a **otro** alumno: **409** "Ese email ya tiene una cuenta" y nada cambia.
   - Sin enlazar, o enlazado a este alumno (un alta anterior que se cortó): se reutiliza. Si no tiene `email_confirmed_at`, se le reenvía la invitación; si lo tiene, se le envía el email de recuperación.
   - No existe: `supabase.auth.admin.invite_user_by_email(email, {"redirect_to": AUTH_REDIRECT_URL})`. Supabase crea el usuario sin contraseña y envía la invitación.
3. Enlazar con una escritura condicional, junto con el resto de cambios de la petición: `update students set auth_user_id = :uid, ... where id = :id and auth_user_id is null and is_active and email = :email_previo`, donde `:email_previo` es el email que la petición leyó al empezar. Si no actualiza ninguna fila, otra petición cambió, desactivó o borró el alumno a la vez: **409** y **no** se ponen permisos.
4. Poner `app_metadata.permissions` con `update_user_by_id`, solo si el paso 3 actualizó la fila. Los permisos nunca van en `user_metadata`, que el propio usuario puede modificar.
5. **Nunca se borra el usuario** para deshacer el alta: puede ser uno anterior. Si el paso 2 falla, no se crea ni se modifica el alumno. Un usuario sin alumno enlazado o sin permisos no tiene acceso a nada (`get_current_student` y los guards de staff lo rechazan), aunque haya recibido el email.

**Completar un alta interrumpida.** Si falla el paso 4, el alumno queda enlazado sin permisos y la API devuelve el error. Se completa con un `PATCH /students/{id}` con `system_access`, que con el alumno ya enlazado solo pone los permisos. Repetir un `POST /students` no sirve: el alumno ya existe y responde 409. "Reenviar acceso" solo envía emails y nunca escribe permisos.

Si el alumno **ya** tiene cuenta, `system_access` solo actualiza los permisos, como hoy. Un `PATCH` que cambia el `email` de un alumno con cuenta responde **409**: cambiar el email también en Supabase queda fuera de alcance, y así ningún enlace sale a una dirección que ya no es la suya.

### Desactivar a un alumno con cuenta

`PATCH /students/{id}` con `is_active: false`. `get_current_student` ya rechaza al alumno inactivo; además se cierra la cuenta para que no renueve la sesión:

1. Vacía `app_metadata.permissions` y bloquea el usuario (`update_user_by_id(uid, {"app_metadata": {"permissions": []}, "ban_duration": "876000h"})`). Supabase no renueva la sesión de un usuario bloqueado.
2. Guarda `is_active = false` con `where id = :id and auth_user_id is not distinct from :uid_leido`. Si no actualiza ninguna fila, un alta enlazó el alumno a la vez: **409** y el admin repite la desactivación.
3. Si el paso 1 falla, el alumno no se desactiva y se devuelve el error. Si falla el 2, el usuario queda bloqueado con el alumno aún activo: repetir la desactivación es seguro y la completa, y el panel lo muestra como activo hasta entonces.

Un alumno sin cuenta se desactiva igual, con la misma escritura condicional (`auth_user_id is null`), así que un alta y una desactivación simultáneas nunca terminan las dos.

El token que ya tenga emitido sigue siendo válido hasta que caduca (la duración del JWT de Supabase, 1 hora por defecto). Reactivar (`is_active: true`) quita el bloqueo y **vuelve a vaciar** los permisos en la misma llamada (`update_user_by_id(uid, {"app_metadata": {"permissions": []}, "ban_duration": "none"})`), así que un permiso que un alta o un `system_access` escribiera tarde, después de la baja, no sobrevive. Los permisos se vuelven a dar con `system_access`. Si se reactiva antes de que caduque un token emitido antes de la baja, ese token vuelve a servir para el área del alumno hasta que caduca (como mucho, la duración del JWT). Es un riesgo aceptado: lo provoca el propio admin al reactivar, y solo da acceso de alumno a sus propios datos.

### Borrar un alumno con cuenta

`DELETE /students/{id}` de un alumno con `auth_user_id` responde **409** "Desactívalo en vez de borrarlo": borrar la fila quitaría el enlace pero no el acceso. Un alumno sin cuenta se borra como hoy, con `where auth_user_id is null`, para que no se cruce con un alta en curso.

Desaparece la generación de contraseñas en `app/students/service.py`.

### `POST /students/{id}/invitation`
Reenvía el acceso ("Reenviar acceso" en el panel). Solo admin. Supabase no indica si el usuario ya eligió contraseña, porque abrir el enlace de invitación ya confirma el email. Por eso este endpoint no lo necesita saber:

- Usuario sin `email_confirmed_at`: reenvía la invitación (`invite_user_by_email`, como en el alta).
- Usuario con `email_confirmed_at`: envía el email de recuperación de contraseña, que lleva a la misma `/auth/set-password`.

No toca los permisos: si faltan, se ponen con `system_access`. Con el alumno inactivo responde 409.

| Código | Motivo |
|---|---|
| 204 | Invitación o recuperación enviada |
| 404 | Alumno no encontrado |
| 409 | El alumno no tiene cuenta (darle acceso con `system_access`) |
| 409 | El alumno está inactivo |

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
2. Rechaza con **403** cualquier token que lleve `admin`, antes de buscar al alumno. Las cuentas de alumno ya no pueden llevar `admin` ([ADR 0006](../../../docs/decisions/0006-boxing-gym-student-accounts-student-only.md)), pero las creadas antes sí, y `require_student` también admite `admin`. Por eso esta dependencia lo comprueba igual y no reutiliza `require_student` tal cual.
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
- Un usuario que ya existe sin enlazar, o enlazado a este alumno, se reutiliza: invitación si no ha confirmado el email, recuperación si lo ha confirmado. Nunca se crea un segundo usuario ni se borra ninguno.
- `system_access` con algo distinto de `["student"]`: 422. Con el alumno inactivo, o junto con `is_active: false` en la misma petición: 409, sin enviar emails ni cambiar nada.
- Un usuario con `instructor` o `admin`: 409 sin enviar ningún email. Un usuario enlazado a otro alumno: 409 y nada cambia. Cambiar el email de un alumno con cuenta: 409.
- La escritura condicional del enlace: si otra petición cambió, desactivó o borró el alumno a la vez, 409 y no se ponen permisos.
- Un alta y una desactivación simultáneas: solo una termina.
- Borrar un alumno con cuenta: 409. Sin cuenta: se borra.
- Un fallo al poner los permisos deja al alumno enlazado y no borra el usuario; un `PATCH` con `system_access` lo completa.
- Desactivar a un alumno con cuenta vacía sus permisos y bloquea el usuario; si Supabase falla, el alumno sigue activo; si falla el guardado, repetir la desactivación la completa. Reactivarlo quita el bloqueo y vacía los permisos, también si un alta tardía los escribió después de la baja.
- Reenviar: invitación si el email no está confirmado, recuperación si lo está; 409 sin cuenta y 403 si no es admin.
- `get_current_student`: 403 sin permiso `student`, con permiso `admin` (aunque también tenga `student` y un alumno enlazado), sin alumno enlazado o con el alumno inactivo.
- `tests/test_router_guards.py` sigue pasando: el router nuevo declara su guard.

---

## Migración y comprobación previa

- **Migración** (siguiente número libre): función `find_auth_user_by_email(email text)`, `security definer`, que lee `auth.users` y devuelve `id` y `email_confirmed_at`, con `grant execute ... to service_role` y nada más. El cliente de Supabase no permite buscar usuarios por email.
- **Orden de despliegue:** primero la API con las reglas de esta spec (`system_access` solo `["student"]`); después, en otro paso, la recuperación en el frontend y la configuración de email de Supabase. Mientras la recuperación esté activa, la API no puede volver a una versión anterior a esta spec: si hay que revertir, se desactiva antes la recuperación (plantillas y redirect de Supabase).
- **Comprobación de solo lectura**, que se repite **justo antes de activar la recuperación**, no solo antes de desplegar la API, para cubrir las cuentas creadas entre medias: listar los alumnos enlazados cuyo `students.email` no coincide con el email de su usuario en `auth.users`. Antes se podía cambiar uno sin el otro, y la recuperación de contraseña iría al buzón antiguo. Esos casos se corrigen a mano antes de activar la recuperación.
- En la misma comprobación: listar los alumnos enlazados cuyo usuario tiene `instructor` o `admin` (cuentas mixtas de antes del [ADR 0006](../../../docs/decisions/0006-boxing-gym-student-accounts-student-only.md)). El propietario decide a mano, por cada una, si se queda como staff (se desenlaza del alumno) o como alumno (se le quitan los permisos de staff).
- Y listar **todas** las cuentas con `instructor` o `admin`, enlazadas o no: un alumno borrado antes de esta spec pudo dejar una cuenta de staff sin ficha, que la recuperación de contraseña haría utilizable. El propietario confirma que cada una es de alguien del staff y bloquea a mano las que no.

---

## Fuera de alcance

- Quitar el acceso borrando el usuario. Se hace con `is_active = false`, que bloquea el usuario.
- Invalidar al momento un token ya emitido: dura hasta que caduca.
- Login con Google o Apple, y enlaces mágicos sin contraseña.
- Que el alumno cambie su email.
- Instructores con área propia, y crear o gestionar cuentas de staff (instructor, admin): spec propia.
- Que un instructor use su cuenta de staff como alumno: necesita una segunda cuenta de alumno con otro email.
