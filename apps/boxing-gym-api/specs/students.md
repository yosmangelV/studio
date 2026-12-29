# Spec: Módulo de Alumnos (Students)

**Fase:** 1 (MVP)  
**Estado:** `in-progress`  
**Última actualización:** 2026-12-28

---

## Historia

> Como administrador del gimnasio, quiero poder registrar, consultar, editar y desactivar alumnos, para llevar un control de quiénes están activos y cuál es su nivel actual.

> Como administrador, quiero registrar a un alumno menor de edad con los datos de contacto de su tutor legal, aunque el menor no tenga email propio, para poder avisar y cobrar al tutor.

> Como administrador, quiero cargar de una vez los alumnos que ya tengo, sin teclearlos uno a uno en el panel.

---

## Modelo de datos

La fuente de verdad de lo desplegado es `schema/public.sql`. Esta tabla describe el estado tras la migración `005_student_guardians.sql`.

| Campo             | Tipo        | Requerido | Notas |
|-------------------|-------------|-----------|-------|
| `id`              | uuid        | auto      | `gen_random_uuid()` |
| `full_name`       | text        | sí        | 2 a 100 caracteres, tras recortar espacios |
| `email`           | text        | no        | Email propio del alumno. Normalizado (ver *Normalización*). Único cuando existe, sin distinguir mayúsculas. Máx. 254 |
| `phone`           | text        | no        | Teléfono del alumno. Máx. 20 |
| `birth_date`      | date        | sí        | Fecha de nacimiento. Decide si se exigen los datos del tutor |
| `enrollment_date` | date        | sí        | Fecha de ingreso al gimnasio (dato de negocio, editable) |
| `level`           | text        | sí        | `beginner` \| `intermediate` \| `advanced` |
| `is_active`       | boolean     | sí        | Default `true`. Un alumno que se va se desactiva |
| `weight`          | numeric(5,2)| no        | Peso en kg, mayor que 0 |
| `guardian_name`   | text        | no*       | Nombre del tutor legal. 2 a 100 caracteres |
| `guardian_phone`  | text        | no*       | Teléfono del tutor. Máx. 20 |
| `guardian_email`  | text        | no*       | Email del tutor. Normalizado, máx. 254. **No es único**: dos hermanos comparten tutor |
| `auth_user_id`    | uuid        | no        | FK a `auth.users(id)`. Null si el alumno no tiene acceso. Ver `specs/student-accounts.md` |
| `created_at`      | timestamptz | auto      | Momento en que se registra la ficha |
| `updated_at`      | timestamptz | auto      | Trigger `students_updated_at` |

\* Los tres campos del tutor son obligatorios **a la vez** mientras el alumno sea menor de 18 años (ver *Alumnos menores*).

Minimización: del tutor solo se guarda lo necesario para contactar y cobrar (nombre, teléfono, email). Nada de DNI, dirección, parentesco ni un segundo tutor.

---

## Alumnos menores con tutor

### Regla

Un alumno es **menor** en una fecha `d` si `birth_date + 18 años > d`. Cuando el 18 cumpleaños cae en un 29 de febrero inexistente, cuenta el 28 de febrero: es lo que hace PostgreSQL con `date + interval '18 years'`, y la API y el panel deben calcular exactamente igual (hay que cubrirlo con un test).

La fecha `d` es **la de la escritura**, en hora de Madrid (`Europe/Madrid`):

- **En el alta** (`POST`, o una fila importada por CSV), `d` es el día en que se registra la ficha, es decir, la fecha local de `created_at`. Si el alumno es menor ese día, los tres campos del tutor son obligatorios. Esto es la "fecha de alta" que decidió el propietario.
- **En cada edición** (`PATCH`), `d` es el día de la edición: mientras el alumno siga siendo menor, los tres campos siguen siendo obligatorios y no se pueden vaciar.
- **Al cumplir 18**, los campos dejan de ser obligatorios. El admin pone el email propio del alumno y **puede** borrar los datos del tutor. No se borran solos.

### Por qué esta fecha y no otra

| Opción | Problema |
|---|---|
| `enrollment_date` | Al importar alumnos antiguos, un adulto que entró de niño exigiría tutor. Además es editable y es un dato de negocio, no la fecha de registro |
| `created_at` fijo (exigir tutor para siempre si era menor al registrarse) | El admin no podría borrar los datos del tutor de un adulto: guardaría datos personales de un tercero sin necesidad (minimización, RGPD art. 5.1.c) |
| **Fecha de la escritura (elegida)** | En el alta coincide con `created_at`, así que cumple la regla del propietario; después solo relaja la exigencia al cumplir 18 |

Consecuencia al importar: `created_at` es la fecha de la importación, así que se exige tutor a quien sea menor **ese día**, aunque entrara en el gimnasio hace años. Un alumno que entró de niño y hoy es adulto se importa sin tutor. Es lo deseado.

### Garantía en la base de datos

La importación CSV desde el editor de tablas de Supabase se salta la API, así que la regla la impone la base de datos y la API la repite para dar errores claros.

No puede ser un `CHECK`: la regla depende de la fecha actual y PostgreSQL asume que un `CHECK` es inmutable en el tiempo (lo revalida al restaurar un volcado, por ejemplo). Va en un trigger `BEFORE INSERT OR UPDATE` (ver *Migración 005*), que se ejecuta antes que los `CHECK` y rechaza la fila con `SQLSTATE 23514` (`check_violation`), el mismo código que un `CHECK`. El editor de Supabase muestra el mensaje del trigger al importar.

### Cuando el alumno cumple 18

1. El admin edita la ficha y escribe el email propio del alumno.
2. Opcionalmente vacía los campos del tutor.
3. Si quiere darle acceso a la app, lo hace después con `system_access` (la invitación va al email del alumno, ver `specs/student-accounts.md`).

### Trabajo futuro (fuera de alcance): tabla `guardians`

Que el tutor y el alumno tengan acceso a la vez, o que el tutor vea los pagos de sus hijos, necesita una entidad propia:

- `guardians (id, full_name, phone, email unique, auth_user_id)` y `student_guardians (student_id, guardian_id)`, relación N:M (un tutor con varios hijos, un menor con dos tutores).
- Migración de datos fuera del repo: deduplicar los `guardian_*` actuales por `lower(guardian_email)` y crear las filas; después, en otra migración, borrar las columnas `guardian_*`.
- Interacción con `student-accounts.md`: hoy la invitación va siempre al email del alumno y "ser alumno es tener una fila enlazada y activa" ([ADR 0006](../../../docs/decisions/0006-boxing-gym-student-accounts-student-only.md)). Una cuenta de tutor sería un tercer tipo de identidad (`get_current_guardian`) que necesita su propio ADR: qué puede ver el tutor, qué pasa cuando el alumno cumple 18 y si tutor y alumno pueden ser el mismo email.

---

## Normalización de datos

La aplica la base de datos (trigger, porque la importación se salta la API) y la repite la API (validadores `mode="before"` de Pydantic) para que la validación y el 422 vean el mismo valor que se guardará.

| Campos | Regla |
|---|---|
| `full_name`, `phone`, `email`, `guardian_name`, `guardian_phone`, `guardian_email` | Recortar espacios al principio y al final. Cadena vacía tras recortar = `null` (en `full_name`, el `null` lo rechaza el `not null`) |
| `email`, `guardian_email` | Además, a minúsculas |

**Unicidad del email:** índice único `students_email_lower_key on students (lower(email))`, que sustituye a la restricción `students_email_key`. Garantiza la unicidad sin distinguir mayúsculas también para las filas antiguas que no se hayan normalizado (la migración no reescribe filas), y admite varios `null`. `guardian_email` no tiene índice único.

---

## Endpoints

Todos bajo `/students`. Permisos en *Autorización*.

### `GET /students`

Lista paginada.

**Query:**

| Parámetro | Tipo | Default | Notas |
|---|---|---|---|
| `search` | string | - | `ilike` sobre `full_name`, `email`, `guardian_name` y `guardian_email` (buscar por el tutor encuentra a los hermanos). Máx. 100 caracteres. **422** si contiene coma, paréntesis, comillas (`"` o `'`), barra invertida o caracteres de control: son sintaxis del filtro `or` de PostgREST. Se admiten el punto, `@`, `%` y `*` (un email lleva puntos; `%` y `*` solo actúan como comodín) |
| `limit` | int | 20 | 1 a 100 |
| `offset` | int | 0 | >= 0 |

Orden estable: `full_name`, después `id`. Sin orden, PostgREST no garantiza que dos páginas no se solapen.

**Response 200:**
```json
{
  "data": [
    {
      "id": "uuid",
      "full_name": "Alumna Ficticia",
      "email": null,
      "phone": null,
      "birth_date": "2013-06-20",
      "enrollment_date": "2024-01-15",
      "level": "beginner",
      "is_active": true,
      "weight": null,
      "guardian_name": "Tutora Ficticia",
      "guardian_phone": "+34600000002",
      "guardian_email": "tutora@example.com",
      "auth_user_id": null,
      "permissions": [],
      "created_at": "2027-01-02T10:00:00+00:00",
      "updated_at": "2027-01-02T10:00:00+00:00"
    }
  ],
  "total": 1,
  "limit": 20,
  "offset": 0,
  "pages": 1
}
```

- `email` y los tres `guardian_*` son `string | null`. En la respuesta `email` es `str | None`, **no** `EmailStr`: una fila antigua con un email que no pase la validación de hoy no puede convertir el listado en un 500.
- `permissions` se lee de `app_metadata` del usuario enlazado (comportamiento actual; desaparece con `student-accounts.md`).

---

### `POST /students`

**Request body:**
```json
{
  "full_name": "Alumna Ficticia",
  "email": null,
  "phone": null,
  "birth_date": "2013-06-20",
  "enrollment_date": "2024-01-15",
  "level": "beginner",
  "is_active": true,
  "weight": null,
  "guardian_name": "Tutora Ficticia",
  "guardian_phone": "+34600000002",
  "guardian_email": "tutora@example.com",
  "system_access": null
}
```

`email`, `phone`, `weight`, `guardian_*` y `system_access` son opcionales.

**Response 201:** el alumno creado (mismo shape que un elemento de `data`).

**Errores:**

| Código | Motivo | `detail` |
|---|---|---|
| 422 | Formato o longitud inválidos (Pydantic) | Formato de FastAPI |
| 422 | Menor sin los tres campos del tutor | `"Guardian name, phone and email are required for students under 18"` |
| 422 | `system_access` y el alumno no tiene email. Se comprueba **antes** de llamar a Supabase Auth | `"Student has no email; add one before granting system access"` |
| 422 | La base de datos rechaza la fila (`23514`), por ejemplo si cambia el día entre la validación y la escritura | `"Invalid student data"` |
| 422 | `birth_date` imposible: futura (respecto a hoy en la zona de la escuela) o anterior a 1900 (Pydantic, también en `PATCH`) | Formato de FastAPI |
| 422 | La fila tiene un `NOT NULL` roto (`23502`), p. ej. una ficha antigua con `full_name` de solo espacios que el trigger normaliza a `null` | `"Invalid student data"` |
| 409 | Email ya registrado (`23505`) | `"Email already registered"` |
| 409 | El alumno cambió durante la petición (ver *Escrituras condicionales*) | `"Student changed during the request; reload and try again"` |
| 400 | Supabase Auth no pudo crear el usuario. El texto de Supabase no se devuelve ni se registra (puede incluir el email) | `"Could not create system user"` |

Los `detail` de negocio son cadenas estables en inglés: el panel las traduce.

---

### `GET /students/{id}`

**Response 200:** el alumno. **404:** `{"detail": "Student not found"}`.

---

### `PATCH /students/{id}`

Actualiza solo los campos enviados. Campos admitidos: `full_name`, `email`, `phone`, `birth_date`, `enrollment_date`, `level`, `is_active`, `weight`, `guardian_name`, `guardian_phone`, `guardian_email`, `system_access`.

- **Se distingue "no enviado" de `null`** (`model_dump(exclude_unset=True)`): `null` vacía un campo opcional (`email`, `phone`, `weight`, `guardian_*`). `null` en un campo obligatorio (`full_name`, `birth_date`, `enrollment_date`, `level`, `is_active`) es 422. Hoy se usa `exclude_none`, así que no se puede vaciar nada.
- `enrollment_date` se añade a `StudentUpdate`: hoy el panel la envía y la API la descarta en silencio.
- **Regla del tutor:** se calculan los valores efectivos (los del body y, si no vienen, los guardados) de `birth_date` y `guardian_*`. Si el alumno es menor hoy y falta alguno, 422.
- **Email efectivo y acceso:** con `system_access`, el email efectivo (el del body si viene, si no el guardado) no puede ser `null`: 422 antes de tocar Supabase Auth.
- **Vaciar el email de un alumno con cuenta** (`auth_user_id` no nulo): 409 `"Student has system access; email cannot be removed"`. **Cambiar** el email de un alumno con cuenta (distinto del actual, comparados normalizados) también es 409 `"Student has system access; email cannot be changed"`, hasta que `specs/student-accounts.md` defina el flujo: el usuario de Auth conservaría el email viejo.
- **Escrituras condicionales (carrera email/acceso):** el `UPDATE` es condicional al estado leído. Si el cuerpo cambia o vacía el email o concede acceso: sin cuenta leída exige `auth_user_id is null`, con cuenta leída exige `auth_user_id = <el leído>`. Al conceder acceso exige además el email leído (`email is null` o `email = <el leído>`), el mismo con el que se creó el usuario de Auth. Si no actualiza ninguna fila: 409 `"Student changed during the request; reload and try again"` y se borra el usuario de Auth recién creado (best effort, se registra solo el id).
- **Orden con cuenta existente:** primero se escribe la fila y después `update_user_by_id`, porque la base puede rechazar la fila y Auth no. Si Auth falla, 502 `"Could not update system user"` (sin detalle de Supabase) y la fila ya está guardada.

**Response 200:** el alumno actualizado. **404:** no existe. **409:** email duplicado (`23505`, hoy es un 500) o los casos anteriores. **422:** los mismos que en `POST`.

---

### `DELETE /students/{id}`

Borra la fila. **204** sin contenido, **404** si no existe.

Un alumno con pagos no se puede borrar (FK `payments_student_id_fkey`): responder **409** `"Student has payments; deactivate instead"` en vez del 500 actual (`23503`). Los datos del tutor se borran con la fila.

---

## Reglas de negocio

1. El email del alumno es opcional y único cuando existe, sin distinguir mayúsculas.
2. Mientras el alumno sea menor de 18, nombre, teléfono y email del tutor son obligatorios. Ver *Alumnos menores*.
3. Un alumno sin email no puede tener acceso al sistema.
4. Un alumno desactivado sigue apareciendo en la lista.
5. El nivel es uno de los tres valores del enum.
6. El `CHECK` de formato de `email` va `not valid`, pero **se aplica en cada `UPDATE`** de la fila: una ficha antigua con un email inválido no se puede editar ni desactivar hasta corregirlo. Por eso la comprobación previa 2 se corrige antes de migrar.
7. Una fila antigua de un menor sin tutor (anterior a la migración 005) no se puede editar, ni siquiera desactivar, hasta completar los tres campos del tutor: el trigger revisa la fila entera en cada escritura. El panel lo explica (ver T-02).

---

## Autorización

Permisos en `app_metadata.permissions` del JWT (ver `specs/student-accounts.md`).

| Endpoint | `admin` | `instructor` | `student` / sin rol |
|---|---|---|---|
| `GET /students`, `GET /students/{id}` | ✅ | ✅ | 403 |
| `POST /students`, `PATCH /students/{id}`, `DELETE /students/{id}` | ✅ | 403 | 403 |

- Lectura con `require_instructor` a nivel de router (también admite admin); escritura con `require_admin` por endpoint.
- **Las escrituras son solo de admin porque llevan `system_access.permissions`:** quien pueda crear o editar alumnos puede dar el rol `admin` a cualquiera, incluido a sí mismo.
- Los instructores ven también los datos del tutor (los necesitan para avisar en clase). Si eso cambia, se filtra en el schema de respuesta por rol, no en el frontend.
- Frontend: `/students` exige `staffGuard`; los instructores ven el padrón en solo lectura. Quien aplica los permisos es la API.
- `tests/test_students_authorization.py` cubre la matriz y `tests/test_router_guards.py` falla si un router se monta sin guard de rol.

---

## Migración 005: `migrations/005_student_guardians.sql`

La escribe el backend-dev en T-01. Reglas: autocontenida, idempotente donde toca objetos existentes, **nunca** inserta, actualiza ni borra filas ni toca `app_metadata`, y `python3 scripts/check_migrations.py` pasa. Se ejecuta a mano en el SQL Editor de Supabase como un único script (una transacción implícita: si un paso falla, no se aplica nada).

Pasos, en este orden:

1. **Columnas nuevas:** `alter table students add column if not exists` para `guardian_name text`, `guardian_phone text`, `guardian_email text`.
2. **Email opcional:** `alter table students alter column email drop not null` (idempotente por naturaleza).
3. **Función `students_normalize()`**, `plpgsql`, `set search_path = ''` (nada de la función depende del esquema: solo usa funciones de `pg_catalog`), sin `security definer`, `returns trigger`, con `create or replace`:
   - Normaliza `new.full_name`, `new.phone`, `new.email`, `new.guardian_name`, `new.guardian_phone`, `new.guardian_email` según *Normalización* (`nullif(btrim(x, E' \t\r\n'), '')`, y `lower(...)` en los dos emails).
   - Fecha de la escritura: en `UPDATE`, `(now() at time zone 'Europe/Madrid')::date`; en `INSERT`, `(least(coalesce(new.created_at, now()), now()) at time zone 'Europe/Madrid')::date` (el `least` evita que un `created_at` futuro convierta a un menor en adulto). Regla del tutor: si `new.birth_date + interval '18 years'` es posterior a esa fecha y alguno de los tres `guardian_*` es `null`, `raise exception` con `errcode = 'check_violation'`, mensaje `students_guardian_required: guardian_name, guardian_phone and guardian_email are required for students under 18` y `hint` con la regla.
   - `return new`.
   - Después: `revoke execute on function students_normalize() from public, anon, authenticated`. Es higiene: una función de trigger no se puede llamar por RPC, pero así no aparece concedida en `schema/public.sql`.
4. **Trigger:** `drop trigger if exists students_normalize on students;` y `create trigger students_normalize before insert or update on students for each row execute function students_normalize();`. Convive con `students_updated_at`; el orden entre ambos no importa.
5. **CHECKs**, cada uno dentro de un bloque `do $$ ... if not exists (select 1 from pg_constraint where conname = '...') ... $$`, como en 004:
   - `students_guardian_name_check`: `char_length(guardian_name) between 2 and 100`.
   - `students_guardian_phone_check`: `char_length(guardian_phone) <= 20` (igual que `phone`).
   - `students_guardian_email_check`: `char_length(guardian_email) <= 254 and guardian_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'`.
   - `students_email_check`: la misma expresión sobre `email`, **`not valid`**.
   - Los tres de `guardian_*` se crean validados: las columnas acaban de nacer y están vacías, así que ninguna fila puede violarlos. `students_email_check` va `not valid` (sigue aplicándose en los `UPDATE`, ver regla 6) porque las filas existentes se pudieron editar a mano en Supabase y podrían no cumplir el formato: así la migración no falla por una fila antigua, y cualquier escritura nueva sí se comprueba. Se validará (`validate constraint`) en una migración posterior, cuando la comprobación previa salga vacía.
   - Los `CHECK` con `null` se cumplen (en SQL, `null` no viola un `CHECK`), así que no hace falta `x is null or ...`.
6. **Unicidad:** `create unique index if not exists students_email_lower_key on students (lower(email));` y después `alter table students drop constraint if exists students_email_key;`. Si hay dos emails iguales salvo mayúsculas, el índice falla y la migración entera se deshace: por eso existe la comprobación previa.

No hace falta tocar RLS ni grants: las columnas nuevas heredan los de la tabla (RLS activado, sin policies, y `revoke all ... from anon, authenticated` de la 004).

### Comprobación previa (solo lectura, la ejecuta el propietario en producción antes de la migración)

```sql
-- 1. Emails duplicados sin distinguir mayúsculas: debe salir vacío, si no el índice falla.
select lower(btrim(email)) as email, count(*) from students group by 1 having count(*) > 1;

-- 2. Emails que no cumplen el formato nuevo: corregirlos ANTES de migrar (el CHECK va not valid, pero se aplica en cada UPDATE).
select id from students
where char_length(email) > 254 or email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$';

-- 3. Menores ya registrados: no se podrán editar hasta añadir su tutor.
select id, birth_date from students
where birth_date + interval '18 years' > (now() at time zone 'Europe/Madrid')::date;
```

Si la 1 o la 2 devuelven filas, el propietario corrige los emails desde el panel antes de ejecutar la migración. Las consultas no muestran nombres a propósito: el resultado puede acabar en una captura.

### Después de ejecutarla

Regenerar `schema/public.sql` con `./scripts/dump_schema.sh` (solo lectura) y commitearlo. El diff debe mostrar exactamente: las tres columnas, `email` sin `not null`, la función y el trigger, los cuatro `CHECK`, el índice nuevo y la restricción `students_email_key` eliminada.

---

## Importación inicial desde CSV

Para cargar los alumnos que ya existen. No hay script ni migración con datos: los datos reales nunca entran en el repo. El propietario rellena una hoja de cálculo y la importa a mano desde el panel de Supabase.

### Requisitos previos

1. Migración 005 ejecutada **y** la API nueva desplegada (T-01). Con la API anterior, un alumno sin email rompe el listado del panel (500).
2. El panel nuevo desplegado (T-02) es recomendable para revisar el resultado, no imprescindible.

### Plantilla

Ejemplo con datos inventados: [`docs/students-import-template.csv`](../docs/students-import-template.csv). La primera fila son las cabeceras y deben quedarse **exactamente** así, en este orden:

```
full_name,email,phone,birth_date,enrollment_date,level,is_active,weight,guardian_name,guardian_phone,guardian_email
```

No se incluyen `id`, `created_at`, `updated_at` ni `auth_user_id`: los pone la base de datos o quedan vacíos. Si aparecen en el archivo, aunque sea vacías, el importador puede intentar escribir `null` en ellas y la fila falla.

| Columna | Obligatoria | Formato |
|---|---|---|
| `full_name` | sí | Texto, 2 a 100 caracteres |
| `email` | no | Email propio del alumno. Vacío si no tiene. No se puede repetir |
| `phone` | no | Hasta 20 caracteres, por ejemplo `+34600000001` |
| `birth_date` | sí | `YYYY-MM-DD` |
| `enrollment_date` | sí | `YYYY-MM-DD` |
| `level` | sí | `beginner`, `intermediate` o `advanced` (en inglés, en minúsculas) |
| `is_active` | sí | `true` o `false`. No se deja vacía |
| `weight` | no | Número con punto decimal (`72.5`), sin unidades |
| `guardian_name` | si es menor | Texto, 2 a 100 caracteres |
| `guardian_phone` | si es menor | Hasta 20 caracteres |
| `guardian_email` | si es menor | Email del tutor. Puede repetirse en hermanos |

- **Menor** = menor de 18 el día de la importación (ver *Alumnos menores*). Para él son obligatorias las tres columnas del tutor. A un adulto se le pueden dejar vacías.
- Codificación **UTF-8**, separador **coma**, celdas vacías para "sin dato". Si un texto lleva comas, entre comillas dobles.
- Excel en español guarda por defecto con punto y coma y coma decimal: usar "CSV UTF-8 (delimitado por comas)" o Google Sheets (Archivo > Descargar > CSV). Formatear como **texto** las columnas de fechas y teléfonos antes de escribir, para que la hoja no convierta `2013-06-20` en `20/06/2013` ni quite el `+` del teléfono. Abrir el CSV con un editor de texto y comprobarlo antes de importar.

### Pasos

1. Rellenar la hoja a partir de la plantilla y exportarla a CSV. Guardarla en una carpeta local **no sincronizada ni compartida** (nada de carpetas públicas de Drive o Dropbox) y **nunca** dentro del repo.
2. Si ya existe el proyecto de Supabase de desarrollo, importar allí la plantilla de ejemplo para ver cómo trata el importador las celdas vacías de texto y número. Aparte, importar una copia de la plantilla con una celda de `is_active` vacía, para ver si el importador la rechaza o pone el valor por defecto; la plantilla original no se toca. Después, en producción, probar primero con un archivo de **una sola fila** real.
3. Supabase > proyecto de producción > **Table Editor** > tabla `students` > **Insert** > **Import data from CSV**. Arrastrar el archivo.
4. En la vista previa, comprobar que cada cabecera coincide con una columna y que no sobra ninguna. Confirmar la importación.
5. Si todo va bien, repetir con el archivo completo (sin la fila ya importada).

### Si falla una fila

La base de datos rechaza la fila y Supabase muestra el error. Los habituales:

| Mensaje | Causa | Arreglo |
|---|---|---|
| `students_guardian_required` | Menor sin alguno de los tres datos del tutor | Completar nombre, teléfono y email del tutor |
| `students_email_lower_key` (duplicate key) | Email repetido, también con distintas mayúsculas, o el alumno ya está importado | Corregir el email o quitar la fila |
| `students_..._check` | Longitud o formato (email sin `@`, nombre de 1 letra, teléfono largo) | Corregir la celda |
| `invalid input syntax for type date` / `numeric` / `boolean` | Fecha no `YYYY-MM-DD`, peso con coma, `is_active` vacío o en español | Corregir el formato |
| `null value in column ... violates not-null constraint` | Falta una columna obligatoria | Rellenarla |

El importador puede haber insertado parte del archivo antes del error. **Antes de reintentar**, comprobar qué entró (consultas de abajo) y quitar del CSV las filas ya importadas: un alumno sin email no tiene nada que impida duplicarlo.

### Comprobación después de importar (solo lectura, SQL Editor)

```sql
-- Total de alumnos, para comparar con las filas del CSV.
select count(*) from students;

-- Alumnos sin email propio.
select count(*) from students where email is null;

-- Menores sin tutor completo: debe salir 0 salvo fichas anteriores a la migración 005.
select count(*) from students
where birth_date + interval '18 years' > (now() at time zone 'Europe/Madrid')::date
  and (guardian_name is null or guardian_phone is null or guardian_email is null);

-- Posibles duplicados (misma persona importada dos veces).
select full_name, birth_date, count(*) from students group by 1, 2 having count(*) > 1;
```

Después, revisar en el panel unas cuantas fichas al azar.

### Al terminar

**Borrar el CSV** con los datos reales (y vaciar la papelera y la carpeta de descargas). El panel es desde ahora la única fuente de los datos.

---

## Fuera de alcance

- Acceso simultáneo de tutor y alumno, y cuentas de tutor (ver *Trabajo futuro*).
- Más de un tutor por alumno.
- Borrado automático de los datos del tutor al cumplir 18.
- Filtrado por nivel o estado activo.
- Historial de cambios de nivel.
- Importación CSV desde el panel.

---

## Tareas

Una tarea = un PR. Ninguna se mergea sin la revisión del propietario.

### T-00: infraestructura E2E del panel

- **Responsable:** tester.
- **Historias:** ninguna (infraestructura).
- **Dependencias:** ninguna.
- **Qué:** la infraestructura unitaria ya existe (`boxing-gym` tiene target `test` con `@angular/build:unit-test` y Vitest). Falta la E2E: Playwright, configuración para `boxing-gym` con la API simulada por intercepción de red (nunca contra Supabase ni la API de producción) y el workflow `e2e-boxing-gym` con vídeo como artefacto.
- **Criterios:** un `UJ-00` de humo (abrir `/login`) pasa en local y en CI y deja vídeo. Sin secretos en el workflow.
- **Accesibilidad:** no.
- **Tamaño:** M. Si ya la ha hecho otra rama, T-02 la reutiliza y esta se omite.

### T-01: migración 005 y API de alumnos con tutor

Migración y API van en **el mismo PR**: el PR muestra el SQL que el propietario ejecuta antes de mergear, y el merge despliega en Render la API que lo necesita. Separarlas facilita mergear una sin la otra.

- **Responsable:** backend-dev.
- **Historias:** alumnos menores con tutor, importación CSV (la garantía de la base de datos).
- **Dependencias:** esta spec.
- **Qué:**
  - `migrations/005_student_guardians.sql` según *Migración 005*.
  - `app/students/schemas.py`: `guardian_*`, `email` opcional, validadores de normalización, longitudes, `enrollment_date` en `StudentUpdate`, `email: str | None` en `StudentResponse`.
  - `app/students/service.py` (y un módulo puro `app/students/rules.py` si `service.py` crece): `is_minor(birth_date, on)`, fecha de hoy en `Europe/Madrid` con `zoneinfo`, regla del tutor en `POST` y `PATCH` con valores efectivos, `system_access` sin email, vaciar el email con cuenta, `exclude_unset`, orden estable, `search` sobre los campos del tutor, mapeo de `23514` a 422, `23505` a 409 también en `PATCH`, `23503` a 409 en `DELETE`.
  - `app/students/router.py`: solo traducción de errores de dominio a HTTP.
  - Tests pytest nuevos (por ejemplo `tests/test_students_guardians.py`), con el servicio de Supabase simulado.
- **Criterios de aceptación:**
  - `python3 scripts/check_migrations.py` y `uv run pytest` pasan.
  - La migración se ejecuta **dos veces seguidas** sin error en una base de pruebas local (Postgres en Docker con 001 a 004 y un esquema `auth.users` mínimo) y nunca contra producción. En esa base: una fila de menor sin tutor se rechaza con `students_guardian_required`; `' Foo@Example.COM '` se guarda como `foo@example.com`; dos filas con `a@example.com` y `A@example.com` chocan; dos hermanos con el mismo `guardian_email` entran; varias filas con `email` `null` entran; (la carga de `docs/students-import-template.csv` con `\copy` se verifica en T-03, donde llega el CSV).
  - Tests: menor sin tutor en `POST` y en `PATCH` (incluido vaciar un campo del tutor) 422; adulto sin tutor 201; adulto que vacía el tutor 200; 29 de febrero (nacido el 2008-02-29 es adulto el 2026-02-28); `system_access` sin email 422 sin llamar a Supabase Auth; vaciar el email con cuenta 409; email con mayúsculas y espacios se normaliza; cadena vacía = `null`; `null` en un campo obligatorio de `PATCH` 422; `enrollment_date` se actualiza; email duplicado en `PATCH` 409; borrar con pagos 409; listado con `email` `null` 200.
  - `tests/test_students_authorization.py` y `tests/test_router_guards.py` siguen pasando.
  - El PR incluye la comprobación previa y el orden de despliegue. `schema/public.sql` se regenera **después** de que el propietario ejecute la migración (commit aparte en el mismo PR o PR de seguimiento).
- **Accesibilidad:** no.
- **Tamaño:** M.

### T-02: panel, formulario y listado con tutor

- **Responsable:** frontend-dev.
- **Historias:** alumnos menores con tutor.
- **Dependencias:** T-01 (contrato de la API), T-00 (E2E).
- **Qué:**
  - Regenerar el cliente con `npm run generate:api` contra la API de la rama de T-01 en local; se regeneran los tres archivos de `core/api/`.
  - Función pura `isMinor(birthDate, today)` en el panel (por ejemplo `features/students/domain/age.ts`) con la misma regla del 29 de febrero que la API, y su test.
  - `student-form`: email opcional (etiqueta "Email (opcional)"). Bloque de tutor en un `<fieldset>` con `<legend>`, justo detrás de la fecha de nacimiento: visible cuando la fecha es de un menor hoy, o en la edición si la ficha ya tiene datos del tutor (para poder vaciarlos al cumplir 18). Obligatorio solo si es menor. Si en el alta la fecha deja de ser de menor, el bloque se oculta y sus valores no se envían. Los campos opcionales vacíos se envían como `null` en `PATCH`, para poder vaciarlos.
  - Acceso al sistema: la casilla "Estudiante" pasa a estar **desmarcada** por defecto en el alta (hoy crea un usuario con contraseña aleatoria por cada alta) y deshabilitada, con explicación visible, cuando el email está vacío.
  - `student-list`: la columna "Email" pasa a "Contacto": el email del alumno; si no tiene, `Tutor: <guardian_phone>` (prefijo en texto, no solo color); si no, el teléfono del alumno; si nada, "Sin contacto". Una sola línea por fila.
  - Búsqueda: placeholder "Buscar por nombre, email o tutor".
  - `data-access/students.service.ts`: mensajes claros para los `detail` estables de la API (tutor obligatorio, sin email para dar acceso, email duplicado, alumno con pagos, email con cuenta) en vez del genérico. Una ficha antigua de menor sin tutor muestra que hay que completar el tutor para guardar.
- **Criterios de aceptación:**
  - Vitest: el bloque aparece y desaparece con la fecha; obligatorio solo para menor; el payload no lleva tutor para un adulto en el alta; `null` al vaciar en edición; la casilla de acceso se deshabilita sin email; el listado muestra el contacto según la precedencia; cada `detail` muestra su mensaje.
  - `UJ-01` (Playwright, API simulada): el admin da de alta a un menor sin email con tutor y lo ve en la lista con "Tutor: ...". Vídeo en el PR.
  - Sin errores de TypeScript por `email` nullable; `npm run test:contrast` pasa.
  - Auditoría a11y aprobada.
- **Accesibilidad:** sí. El bloque que aparece no mueve el foco; un aviso `aria-live="polite"` dice que se han añadido los campos del tutor; `required` real en los campos; errores asociados con `aria-describedby` (lo hace `ds-form-field`); "Tutor:" como texto visible; objetivos de 44x44 px.
- **Tamaño:** M.

### T-03: plantilla CSV e instrucciones de importación

- **Estado:** hecha (2026-12-28). Las 6 filas de la plantilla entran con `COPY` en la base de pruebas local de T-01 y una fila de menor sin tutor se rechaza con `students_guardian_required`. **Pendiente:** probar el importador del Table Editor en el proyecto de Supabase de desarrollo cuando exista (ver `docs/infra/inventario.md`) y anotar aquí cómo trata las celdas vacías.

- **Responsable:** backend-dev (documentación).
- **Historias:** importación inicial.
- **Dependencias:** T-01 (la plantilla tiene que pasar la migración).
- **Qué:** esta sección de la spec ya está redactada; `docs/students-import-template.csv` llega con esta tarea. La tarea las verifica y añade una protección: una regla en `.gitignore` que ignora cualquier `*.csv` bajo `apps/boxing-gym-api/` salvo `docs/students-import-template.csv`, para que un CSV real no se commitee por error.
- **Criterios:** las filas de la plantilla entran con `\copy` en la base de pruebas de T-01; si existe un proyecto de Supabase de desarrollo, también por el importador del Table Editor, y se anota en la spec cómo trata las celdas vacías en columnas numéricas y booleanas. Las consultas de comprobación funcionan. Ningún dato real en el PR.
- **Accesibilidad:** no.
- **Tamaño:** S. Puede ir en el mismo PR que esta spec.

### Orden de despliegue (lo ejecuta el propietario)

1. Comprobación previa de solo lectura en producción.
2. Ejecutar `005_student_guardians.sql` en el SQL Editor de producción (copiado del PR de T-01).
3. Mergear T-01: Render despliega la API nueva. Hasta que termine (unos minutos y el arranque en frío), **no crear ni editar alumnos**: la API anterior no conoce los campos del tutor, así que editar una ficha antigua de un menor da 500 en vez de 422. La pausa de altas y de ediciones de menores sin tutor dura hasta que se despliegue también el panel de T-02 (PR #88), no solo la API. Las ediciones de menores que ya tienen el tutor completo no se ven afectadas. Leer sigue funcionando porque todavía no hay alumnos sin email.
4. Mergear T-02: Vercel despliega el panel.
5. Importar el CSV.

El orden inverso (API antes que migración) rompe todas las altas y ediciones: la API nueva escribe columnas que no existen.

---

## Riesgos técnicos

- **Datos de menores (RGPD y LOPDGDD).** Se guardan datos de menores y de terceros (tutores). Minimización: solo nombre, teléfono y email de un tutor. La base legal y el consentimiento del tutor (obligatorio por debajo de 14 años en España) son responsabilidad del gimnasio, fuera del software. Acceso: solo admin e instructor, siempre por la API (`service_role`); RLS sin policies y `revoke` de la 004 cubren las columnas nuevas. **security-auditor:** vigilar que ningún endpoint público, vista `security_invoker`, log, mensaje de error ni test exponga `guardian_*`, y que las fixtures usen solo datos ficticios.
- **El CSV real en el portátil del propietario.** Es el mayor riesgo de fuga y queda fuera del sistema: instrucciones de borrado y regla de `.gitignore` (T-03).
- **Filas antiguas con email inválido** no se pueden editar ni desactivar hasta corregirlo (el `CHECK` `not valid` se aplica en `UPDATE`). La comprobación previa 2 las lista y se corrigen antes de migrar.
- **Filas antiguas de menores sin tutor** quedan bloqueadas para editar, incluido desactivarlas (también la marca de inactividad del módulo de pagos), hasta completar el tutor. La comprobación previa las lista.
- **Cliente generado (`orval`).** `email` pasa de `string` a `string | null` en `StudentResponse` y `StudentCreate`: rompe la compilación donde se use como `string` (formulario y listado). T-02 regenera los tres archivos de `core/api/` desde la API de T-01; regenerar desde una API antigua deshace el cambio.
- **Ventana entre migración y despliegue** (ver *Orden de despliegue*). Corta y acotada a editar menores antiguos.
- **Zona horaria duplicada.** `Europe/Madrid` está en el trigger, en la API y (como fecha local del navegador) en el panel. Por [ADR 0001](../../../docs/decisions/0001-boxing-gym-one-deployment-per-school.md), una escuela en otra zona necesita cambiarla en los tres sitios. La API la lee de un ajuste con valor por defecto `Europe/Madrid`, como `school_timezone` en `app/config.py` (la variable `SCHOOL_TIMEZONE` es opcional, no hace falta definirla). El paquete `tzdata` es dependencia explícita porque la imagen `python:slim` no garantiza la base de zonas horarias. Un desfase de segundos alrededor de medianoche entre la API y la base lo cubre el mapeo de `23514` a 422.
- **Importador de Supabase.** No está verificado cómo trata las celdas vacías en columnas `numeric` y `boolean`, ni si inserta por lotes (importación parcial). Mitigación: probar primero la plantilla en el proyecto de desarrollo, después una fila real en producción, y comprobar antes de reintentar.
- **Duplicados sin email.** Sin email no hay clave natural; una reimportación duplica. No se añade una restricción por `(full_name, birth_date)` porque dos personas pueden coincidir; queda la consulta de comprobación.
- **Para el security-auditor, ya existentes y fuera de esta spec** (el de `search` se cierra en T-01): `system_access` acepta cualquier lista de permisos y el formulario de alumno deja dar `instructor` (lo corrige `student-accounts.md`); `_build_permissions_map` usa la primera página de `list_users()`, así que con más de 50 usuarios los permisos salen vacíos.
