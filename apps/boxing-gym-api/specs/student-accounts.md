# Spec: Cuentas de alumno (Student Accounts)

**Fase:** 3: Alumnos en la app  
**Estado:** `draft`  
**Última actualización:** 2026-11-16  
**Decisión:** [ADR 0005](../../../docs/decisions/0005-boxing-gym-student-accounts.md) y [ADR 0006](../../../docs/decisions/0006-boxing-gym-student-accounts-student-only.md). Sustituye a [`user-management.md`](user-management.md).

---

## Historia

> Como administrador del gimnasio, quiero dar acceso a la app a un alumno registrando su email, para que reciba una invitación, elija su contraseña y pueda hacer pedidos y apuntarse a clases desde la web o el móvil.

> Como alumno, quiero poder recuperar mi contraseña si la olvido, sin depender del administrador.

---

## Contexto

- Las cuentas viven en Supabase Auth. `students.auth_user_id` enlaza al alumno con su usuario, y los permisos de staff están en `app_metadata.permissions` (`instructor`, `admin`). **Ser alumno no es un permiso**: es tener una fila de `students` enlazada y activa, que `get_current_student` comprueba en cada petición ([ADR 0006](../../../docs/decisions/0006-boxing-gym-student-accounts-student-only.md)). La API nunca escribe permisos en una cuenta de alumno; las de staff se gestionan aparte.
- Hoy `POST /students` y `PATCH /students/{id}` con `system_access` crean el usuario con una contraseña aleatoria que nadie recibe y `email_confirm: true`. Esas cuentas no se pueden usar. Esta spec cambia **cómo** se crea la cuenta, no **quién** la crea: sigue siendo solo el admin.
- No hay registro abierto: ningún endpoint ni pantalla permite crearse una cuenta.

---

## Dar acceso: invitación

`POST /students` y `PATCH /students/{id}` mantienen el campo `system_access: { "permissions": ["student"] }`, que ahora solo significa "dar acceso": cualquier otra lista es **422**. Con el alumno inactivo, **409**, y también si la misma petición trae `is_active: false`: la API responde antes de enviar ningún email o tocar datos. Cuando el alumno **no** tiene cuenta:

0. Si el email efectivo (paso 1) es `null`, **422** antes de tocar Supabase Auth: un alumno menor puede no tener email propio, y la invitación nunca va al email del tutor (ver `specs/students.md`, *Alumnos menores con tutor*).
1. Calcular el **email efectivo** de la petición: en `PATCH`, el nuevo si viene en el body y, si no, el guardado.
2. Buscar si ya hay un usuario de Supabase con ese email, con la función `find_auth_user_by_email(email)` (ver *Migración*).
   - Con permiso `instructor` o `admin`: **409** "Ese email es de una cuenta de staff", antes de enviar ningún email, y nada cambia.
   - Enlazado a **otro** alumno: **409** "Ese email ya tiene una cuenta" y nada cambia.
   - Sin enlazar, o enlazado a este alumno (un alta anterior que se cortó): se reutiliza. Si no tiene `email_confirmed_at`, se le reenvía la invitación; si lo tiene, se le envía el email de recuperación.
   - No existe: `supabase.auth.admin.invite_user_by_email(email, {"redirect_to": AUTH_REDIRECT_URL})`. Supabase crea el usuario sin contraseña y envía la invitación.
3. Enlazar con una escritura condicional, junto con el resto de cambios de la petición: `update students set auth_user_id = :uid, ... where id = :id and auth_user_id is null and is_active and email = :email_previo`, donde `:email_previo` es el email que la petición leyó al empezar. Si no actualiza ninguna fila, otra petición cambió, desactivó o borró el alumno a la vez: **409**.

El alta termina aquí: **no hay paso de permisos**. Enlazar es la última escritura y es atómica, así que no queda ninguna escritura en Supabase que pueda llegar tarde y saltarse una baja o una reactivación. **Nunca se borra el usuario** para deshacer el alta: puede ser uno anterior. Si el paso 2 falla, no se crea ni se modifica el alumno. Si falla el 3, el usuario existe sin enlazar y no tiene acceso a nada (`get_current_student` y los guards de staff lo rechazan); repetir la petición lo reutiliza. Repetir un `POST /students` que ya creó la fila responde 409: el alta se completa con un `PATCH` con `system_access`.

Si el alumno **ya** tiene cuenta, `system_access` no hace nada (204 de la operación, sin cambios en Supabase).

**Cambiar el email.** Un `PATCH` que cambia el `email` guarda el cambio con `where id = :id and auth_user_id is null`: si el alumno ya tiene cuenta, o la acaba de enlazar otra petición, no actualiza ninguna fila y responde **409**. El 409 se decide al escribir, no al leer, así que la ficha y Supabase nunca quedan con emails distintos. Cambiar el email también en Supabase queda fuera de alcance.

### Desactivar y reactivar a un alumno con cuenta

`PATCH /students/{id}` con `is_active: false`. `get_current_student` ya rechaza al alumno inactivo en cada petición; además se bloquea la cuenta para que no renueve la sesión:

1. Bloquea el usuario (`update_user_by_id(uid, {"ban_duration": "876000h"})`). Supabase no renueva la sesión de un usuario bloqueado.
2. Guarda `is_active = false` con `where id = :id and auth_user_id is not distinct from :uid_leido`. Si no actualiza ninguna fila, un alta enlazó el alumno a la vez: **409** y el admin repite la desactivación.
3. Si el paso 1 falla, el alumno no se desactiva y se devuelve el error. Si falla el 2, el usuario queda bloqueado con el alumno aún activo: repetir la desactivación es seguro y la completa, y el panel lo muestra como activo hasta entonces.

Un alumno sin cuenta se desactiva igual, con la misma escritura condicional (`auth_user_id is null`), así que un alta y una desactivación simultáneas nunca terminan las dos.

Reactivar (`is_active: true`) quita el bloqueo (`ban_duration: "none"`) y devuelve el acceso: como ser alumno es tener la fila activa, no hay permisos que volver a dar. El token que el alumno tuviera antes de la baja sigue siendo válido hasta que caduca (la duración del JWT de Supabase, 1 hora por defecto), pero mientras la fila esté inactiva `get_current_student` lo rechaza.

### Borrar un alumno con cuenta

`DELETE /students/{id}` de un alumno con `auth_user_id` responde **409** "Desactívalo en vez de borrarlo": borrar la fila quitaría el enlace pero dejaría el usuario sin bloquear. Un alumno sin cuenta se borra como hoy, con `where auth_user_id is null`, para que no se cruce con un alta en curso.

Desaparece la generación de contraseñas y la escritura de permisos en `app/students/service.py`.

### `POST /students/{id}/invitation`
Reenvía el acceso ("Reenviar acceso" en el panel). Solo admin. Supabase no indica si el usuario ya eligió contraseña, porque abrir el enlace de invitación ya confirma el email. Por eso este endpoint no lo necesita saber:

- Usuario sin `email_confirmed_at`: reenvía la invitación (`invite_user_by_email`, como en el alta).
- Usuario con `email_confirmed_at`: envía el email de recuperación de contraseña, que lleva a la misma `/auth/set-password`.

Nunca escribe en la cuenta, solo envía emails. Con el alumno inactivo responde 409.

| Código | Motivo |
|---|---|
| 204 | Invitación o recuperación enviada |
| 404 | Alumno no encontrado |
| 409 | El alumno no tiene cuenta (darle acceso con `system_access`) |
| 409 | El alumno está inactivo |

### Campo nuevo en la respuesta de alumno

`access_status`: `none` (sin cuenta) | `invited` (sin `email_confirmed_at`: no ha abierto el enlace) | `active` (con `email_confirmed_at`: ha abierto el enlace, aunque puede que no haya elegido contraseña). Se calcula a partir del usuario de Supabase. El panel muestra "Reenviar acceso" en `invited` y `active`.

---

## Elegir y recuperar la contraseña (frontend)

- **`/auth/set-password`:** página pública a la que llevan los enlaces de invitación y de recuperación. Supabase abre la sesión con el token del enlace, y el alumno escribe la contraseña dos veces (`supabase.auth.updateUser({ password })`). Al terminar, entra en su área.
- **"¿Olvidaste tu contraseña?"** en `/login`: pide el email y llama a `supabase.auth.resetPasswordForEmail(email, { redirectTo })`. La respuesta es siempre la misma, exista o no el email, para no revelar quién tiene cuenta.
- **Cuentas creadas antes de esta spec** (con contraseña aleatoria) entran por "¿Olvidaste tu contraseña?". No hace falta migrarlas.
- **Enlace caducado:** la página lo explica y ofrece pedir otro: recuperación para cuentas activas, o pedir al gimnasio que reenvíe la invitación.

---

## Identidad del alumno en la API

Dependencia nueva `get_current_student` en `app/auth.py`, para todos los endpoints "míos" (pedidos, clases):

1. Exige un JWT válido. **No** mira el permiso `student`: ser alumno es tener la fila enlazada y activa.
2. Rechaza con **403** cualquier token que lleve `instructor` o `admin`, antes de buscar al alumno: una cuenta de staff nunca se resuelve a un alumno ([ADR 0006](../../../docs/decisions/0006-boxing-gym-student-accounts-student-only.md)). No reutiliza `require_student`, que también admite `admin`.
3. Busca el alumno por `auth_user_id = sub`.
4. Sin alumno enlazado → **403**. Alumno con `is_active = false` → **403** con `detail` "Cuenta inactiva", para que la app muestre un mensaje claro.
5. Devuelve el alumno. Los endpoints usan **su** `id`: nunca aceptan `student_id` en la URL, el body ni la query.

Un token de admin nunca se resuelve a un alumno, aunque su usuario esté enlazado a una fila de `students`: los endpoints de alumno y los de admin son distintos.

---

## Área del alumno (frontend)

- `studentGuard`: sesión iniciada sin permisos de staff. La identidad real la decide la API: `GET /me`, con `get_current_student`, devuelve el nombre del alumno, y un 403 lleva a una pantalla que explica que la cuenta no tiene acceso (o "Cuenta inactiva"). Hoy `staffGuard` manda a los alumnos a la landing; pasa a mandarlos a su área.
- Tras el login, se redirige por rol: con `instructor` o `admin` al panel, y el resto al área del alumno.
- El área del alumno es la base de las pantallas de pedidos y clases. Esta spec solo crea el contenedor: la navegación, `GET /me` y un inicio con su nombre.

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

- Dar acceso invita al email efectivo (también cuando el mismo `PATCH` cambia el email) y enlaza `auth_user_id`. Nunca escribe `app_metadata`.
- Un usuario que ya existe sin enlazar, o enlazado a este alumno, se reutiliza: invitación si no ha confirmado el email, recuperación si lo ha confirmado. Nunca se crea un segundo usuario ni se borra ninguno.
- `system_access` con algo distinto de `["student"]`: 422. Con el alumno inactivo, o junto con `is_active: false` en la misma petición: 409, sin enviar emails ni cambiar nada.
- Un usuario con `instructor` o `admin`: 409 sin enviar ningún email. Un usuario enlazado a otro alumno: 409 y nada cambia.
- La escritura condicional del enlace: si otra petición cambió, desactivó o borró el alumno a la vez, 409.
- Cambiar el email de un alumno con cuenta: 409, también si la cuenta se enlazó entre la lectura y la escritura.
- Un alta y una desactivación simultáneas: solo una termina.
- Borrar un alumno con cuenta: 409. Sin cuenta: se borra.
- Desactivar bloquea el usuario; si Supabase falla, el alumno sigue activo; si falla el guardado, repetir la desactivación la completa. Reactivar quita el bloqueo y el alumno vuelve a entrar sin más pasos.
- Reenviar: invitación si el email no está confirmado, recuperación si lo está; 409 sin cuenta y 403 si no es admin.
- `get_current_student`: acepta un token sin permisos con alumno enlazado y activo; 403 con `instructor` o `admin` (aunque haya alumno enlazado), sin alumno enlazado o con el alumno inactivo. Un token emitido antes de una baja se rechaza mientras la fila siga inactiva.
- `GET /me` devuelve solo el alumno del token.
- `tests/test_router_guards.py` sigue pasando: el router nuevo declara su guard.

---

## Migración y comprobación previa

- **Migración** (siguiente número libre): función `find_auth_user_by_email(email text)`, `security definer`, que lee `auth.users` y devuelve `id` y `email_confirmed_at`, con `grant execute ... to service_role` y nada más. El cliente de Supabase no permite buscar usuarios por email.
- **Orden de despliegue:** primero la API con las reglas de esta spec; después, en otro paso, la recuperación en el frontend y la configuración de email de Supabase.
- **Sin vuelta atrás de la API:** una vez desplegada, la API no se revierte a una versión anterior a esta spec. La versión anterior deja dar `instructor` o `admin` desde la ficha de un alumno que ya tiene contraseña, y desactivar la recuperación no lo evita. Un fallo se corrige con un despliegue nuevo hacia delante. Si una reversión fuera inevitable, antes se bloquean (`ban_duration`) todas las cuentas enlazadas a alumnos.
- **Comprobación de solo lectura**, que se repite **justo antes de activar la recuperación**, no solo antes de desplegar la API, para cubrir las cuentas creadas entre medias: listar los alumnos enlazados cuyo `students.email` no coincide con el email de su usuario en `auth.users`. Antes se podía cambiar uno sin el otro, y la recuperación de contraseña iría al buzón antiguo. Esos casos se corrigen a mano antes de activar la recuperación.
- En la misma comprobación: listar los alumnos enlazados cuyo usuario tiene `instructor` o `admin` (cuentas mixtas de antes del [ADR 0006](../../../docs/decisions/0006-boxing-gym-student-accounts-student-only.md)). El propietario decide a mano, por cada una, si se queda como staff (se desenlaza del alumno) o como alumno (se le quitan los permisos de staff). Los permisos `student` que tengan las cuentas antiguas se pueden dejar: la API ya no los lee.
- Y listar **todas** las cuentas con `instructor` o `admin`, enlazadas o no: un alumno borrado antes de esta spec pudo dejar una cuenta de staff sin ficha, que la recuperación de contraseña haría utilizable. El propietario confirma que cada una es de alguien del staff y bloquea a mano las que no.

---

## Fuera de alcance

- Quitar el acceso borrando el usuario. Se hace con `is_active = false`, que bloquea el usuario.
- Login con Google o Apple, y enlaces mágicos sin contraseña.
- Que el alumno cambie su email.
- Instructores con área propia, y crear o gestionar cuentas de staff (instructor, admin): spec propia.
- Que un instructor use su cuenta de staff como alumno: necesita una segunda cuenta de alumno con otro email.
