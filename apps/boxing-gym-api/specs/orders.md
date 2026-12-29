# Spec: Módulo de Pedidos (Orders)

**Fase:** 3: alumnos en la app  
**Estado:** `draft`  
**Última actualización:** 2026-12-28  
**Depende de:** [`student-accounts.md`](student-accounts.md) (área del alumno y `get_current_student`). Solo la parte del alumno (`/me/...`): la migración, los endpoints de admin y el panel no dependen de ella (ver *Tareas*)

---

## Historia

> Como administrador, quiero publicar un catálogo de material con sus tallas o variantes, para que los alumnos me pidan lo que necesitan sin usar WhatsApp.

> Como alumno, quiero ver el catálogo y pedir material desde la web o el móvil, y saber en qué estado está mi pedido.

> Como administrador, quiero marcar los pedidos como pagados, ver una lista agrupada de lo que tengo que comprar al proveedor, marcarlo como pedido y, al entregarlo, como entregado. Todo desde el móvil.

---

## Reglas de negocio

1. **No se cobra nada en la app.** "Pagado" es un registro administrativo: el admin lo marca cuando recibe el dinero en efectivo, por transferencia o por Bizum, como en [`payments.md`](payments.md).
2. **Un pedido no entra en la compra al proveedor hasta que está pagado.**
3. **El catálogo solo se edita desde la web.** La API lo permite a cualquier admin. Que no aparezca en el móvil es una decisión de la interfaz, no una regla de seguridad.
4. El alumno puede **anular** su pedido mientras esté `requested`. El admin puede **rechazarlo** con un motivo mientras esté `requested`. Una vez pagado, solo el admin puede anularlo, y solo si ninguna línea se ha pedido al proveedor ni entregado.
5. Un alumno inactivo no puede ver el catálogo ni hacer pedidos (403, ver `get_current_student`).
6. Los productos y variantes con pedidos no se borran: se desactivan. Desactivar los saca del catálogo, pero no cambia los pedidos existentes.
7. **El precio se congela al pedir.** Cada línea guarda el nombre y el precio de ese momento, así que cambiar el catálogo no altera pedidos ya hechos.

---

## Estados

El pedido tiene un estado de **pago**. Cada línea, una vez pagado el pedido, tiene un estado de **entrega**. Las dos cosas se separan porque un mismo pedido puede llevar material de proveedores distintos, que llega en momentos distintos.

```
Pedido:   requested ──► paid
              │  └────► rejected   (admin, con motivo)
              └───────► cancelled  (alumno; o admin si está paid y ninguna línea salió de pending)

Línea (solo si el pedido está paid):   pending ──► ordered ──► delivered
                                          └──────────────────► delivered   (material que ya había en el gimnasio)
```

- **Lo que ve el alumno** se deriva así: `requested` → "Solicitado", `paid` con alguna línea `pending` → "Pagado", todas las líneas `ordered` o `delivered` con alguna `ordered` → "Pedido al proveedor", todas `delivered` → "Entregado", `rejected` → "Rechazado" (con el motivo) y `cancelled` → "Anulado". Los estados `rejected` y `cancelled` mandan sobre las líneas: aunque conserven líneas `pending`, nunca se muestran como "Pagado" ni entran en la lista de compra.
- Las transiciones que no aparecen en el diagrama devuelven **409**.

---

## Modelo de datos

### `products`
| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | uuid | auto | |
| `name` | text | sí | 2–100 chars |
| `description` | text | no | Máx. 1000 chars |
| `is_active` | boolean | sí | Default `true`. Visible en el catálogo |
| `created_at`, `updated_at` | timestamptz | auto | |

### `product_variants`
Todo producto tiene al menos una variante. Un producto sin tallas tiene una sola variante activa, con `label` null, y la interfaz no muestra el selector.

| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | uuid | auto | |
| `product_id` | uuid FK | sí | → `products.id` |
| `label` | text | no | "12 oz", "M"… Único por producto. Null solo si es la única variante **activa**: al añadir tallas, la variante original sin talla puede quedar desactivada con `label` null, o renombrarse si viene en la lista |
| `price` | numeric(10,2) | sí | > 0. Cada variante tiene su precio (unos guantes de 16 oz cuestan más que unos de 10) |
| `is_active` | boolean | sí | Default `true` |
| `position` | int | sí | Orden de las variantes en el selector |

### `orders`
| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | uuid | auto | |
| `number` | int | auto | Número legible y correlativo ("Pedido 42"), `generated always as identity` |
| `student_id` | uuid FK | sí | Sale de `get_current_student`, nunca del cliente |
| `status` | text | sí | `requested` \| `paid` \| `cancelled` \| `rejected` |
| `student_note` | text | no | Máx. 500 chars. Por ejemplo: "para el sábado" |
| `rejection_reason` | text | si `rejected` | Máx. 500 chars. El alumno lo ve |
| `payment_id` | uuid FK | si `paid` | → `payments.id`, el registro creado al marcarlo pagado. Único y `on delete restrict`. Es el **único** enlace entre pedido y pago (ver *Cambio en `payments`*). `check ((status = 'paid') = (payment_id is not null))` |
| `paid_at`, `cancelled_at`, `rejected_at` | timestamptz | según estado | |
| `cancelled_by` | text | si `cancelled` | `student` \| `admin` |
| `created_at`, `updated_at` | timestamptz | auto | |

### `order_items`
| Campo | Tipo | Requerido | Notas |
|---|---|---|---|
| `id` | uuid | auto | |
| `order_id` | uuid FK | sí | → `orders.id` |
| `variant_id` | uuid FK | sí | → `product_variants.id` |
| `product_name`, `variant_label` | text | sí / no | Copia del momento del pedido |
| `unit_price` | numeric(10,2) | sí | Copia del momento del pedido |
| `quantity` | int | sí | 1–20 |
| `fulfilment_status` | text | sí | `pending` \| `ordered` \| `delivered`. Default `pending` |
| `ordered_at`, `delivered_at` | timestamptz | según estado | |

Una variante aparece como máximo una vez por pedido. Si el alumno pide 2 de la misma, es una línea con `quantity` 2.

### Cambio en `payments`
`payments` **no cambia de columnas.** `payments.md` anticipaba un `payments.order_id`, pero tener a la vez `orders.payment_id` y `payments.order_id` son dos fuentes de verdad para el mismo enlace, que pueden desincronizarse, y además forman una FK circular. Se queda un solo enlace, `orders.payment_id`, porque es el único lado que permite a la base de datos garantizar las reglas sin triggers:

- `unique (payment_id)`: un pago no sirve para dos pedidos, y un pedido tiene como mucho un pago (una sola columna).
- `check ((status = 'paid') = (payment_id is not null))`: nunca hay un pedido `paid` sin pago, ni un pago enlazado a un pedido que no está pagado.
- `on delete restrict`: Postgres impide borrar un pago enlazado aunque la API tuviera un fallo.

"El pago de un pedido" es `orders.payment_id`; "el pedido de un pago" es `select id from orders where payment_id = :id`.

`DELETE /payments/{payment_id}` cambia: si algún pedido apunta al pago, responde **409** con `detail` "Este pago es de un pedido: anula el pedido". Los pagos sin pedido se borran como hoy. Así nunca queda un pedido `paid` sin pago ni un pago de material suelto.

---

## Endpoints

Todos los routers declaran su guard a nivel de router. Las respuestas son schemas Pydantic. Los importes son `Decimal` serializados como en pagos.

### Alumno: `/me/...`, con `get_current_student`
| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/me/catalog` | Productos activos con sus variantes activas |
| POST | `/me/orders` | Crea un pedido: `{ items: [{ variant_id, quantity }], student_note? }`. 1–20 líneas, sin variantes repetidas. Si una variante o su producto está inactivo, 409 y el pedido no se crea |
| GET | `/me/orders` | Mis pedidos con su estado derivado, paginados, del más reciente al más antiguo |
| GET | `/me/orders/{id}` | Detalle. 404 si el pedido no es mío: nunca 403, para no revelar que existe |
| POST | `/me/orders/{id}/cancel` | Anula. Solo si `requested`; si no, 409 |

### Admin: catálogo, con `require_admin`
| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/products` | Todos, también los inactivos, con sus variantes |
| POST | `/products` | Crea un producto con sus variantes en una sola llamada |
| PATCH | `/products/{id}` | Edita nombre, descripción o `is_active` |
| PUT | `/products/{id}/variants` | Reemplaza la lista de variantes. Una variante con pedidos que no viene en la lista se desactiva en vez de borrarse |

### Admin: pedidos, con `require_admin`
| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/orders` | Filtros: `status`, `fulfilment` (`pending` \| `ordered` \| `delivered`), `student_id`. Paginado |
| GET | `/orders/{id}` | Detalle con el alumno, las líneas y el pago enlazado |
| POST | `/orders/{id}/pay` | `{ payment_method, amount? }`. Crea el registro en `payments` (`type: material`, enlazado con `orders.payment_id`, `amount` = total del pedido si no se indica otro, `notes` = "Pedido N: …" con sus líneas) y pasa el pedido a `paid`, todo en una transacción |
| POST | `/orders/{id}/reject` | `{ reason }`. Solo si `requested` |
| POST | `/orders/{id}/cancel` | Solo si `paid` y ninguna línea está `ordered` o `delivered`. Borra el pago enlazado en la misma transacción (RPC): limpia `payment_id`, borra el pago y pasa el pedido a `cancelled`. Es la única forma de borrar un pago de pedido |
| GET | `/orders/purchase-list` | Líneas `pending` de pedidos `paid`, agrupadas por `variant_id` y la `variant_label` guardada en cada línea, para que un cambio de etiqueta no junte tallas distintas: producto, etiqueta, cantidad total y, por cada línea, `item_id`, el número de pedido, el alumno, la etiqueta y la cantidad |
| POST | `/orders/purchase-list/mark-ordered` | `{ item_ids: [...] }`. Marca esas líneas como `ordered`, todas o ninguna: si alguna ya no está `pending`, 409 con sus ids. Recibe ids de línea, no de variante: un pedido pagado entre ver la lista y pulsar el botón no se marca sin haberlo visto. El admin marca las líneas al hacer la compra: si otro admin ya las marcó, el 409 se lo dice antes de comprarlas dos veces |
| POST | `/orders/items/mark-delivered` | `{ item_ids: [...] }`. Desde `pending` u `ordered`. Lo usa tanto "entregar todo el pedido" como entregar una sola línea |

Las operaciones de varios pasos (`pay`, `cancel` con pago, las de listas de líneas) se hacen en **funciones de Postgres llamadas por RPC**, como `replace_gym_schedule` en `gym-profile.md`. Así todo se aplica o nada se aplica, porque el cliente de Supabase no tiene transacciones.

---

## Notificaciones

Cada cambio que el alumno debe conocer genera un evento: pagado, rechazado (con el motivo), anulado por el admin, pedido al proveedor y entregado. Mientras no haya notificaciones push (setup de Capacitor, [ADR 0004](../../../docs/decisions/0004-boxing-gym-mobile-capacitor.md)), el alumno lo ve en "Mis pedidos". El envío push es una spec propia, que reutiliza estos eventos.

---

## Pantallas

**Alumno, web y móvil, diseño mobile-first:**
- **Catálogo:** lista de productos, con un selector de variante si tiene más de una, y precio.
- **Carrito:** cantidades, nota opcional y "Enviar pedido". El texto aclara que el pago se hace en el gimnasio.
- **Mis pedidos:** estado derivado, detalle con sus líneas, motivo de rechazo y "Anular" mientras esté solicitado.

**Admin, móvil y web:**
- **Pedidos:** pestañas *Por cobrar* (`requested`), *Por pedir* (pagados con líneas `pending`), *En camino* (con líneas `ordered`) y *Entregados*. En el detalle: marcar pagado (método e importe) y rechazar con motivo mientras esté `requested`; anular mientras esté `paid` y todas sus líneas sigan `pending`; entregar.
- **Lista de compra:** agrupada por producto y variante, con casillas y "Marcar como pedido", que se pulsa al hacer la compra. Si alguna línea ya la marcó otro admin, se avisa y se recarga la lista.

**Admin, solo web:**
- **Catálogo:** crear y editar productos y variantes, y activarlos o desactivarlos.

---

## Migraciones `006_create_orders.sql` y `007_orders_functions.sql`

El número 005 lo usa `005_student_guardians.sql` (otro PR). Estas migraciones no dependen de ella: solo de 001 a 004.

- **006**: crea `products`, `product_variants`, `orders` y `order_items` con sus `check`, FKs e índices, y la vista `order_summaries`. **Activa RLS en cada tabla, sin políticas para `anon` ni `authenticated`**, y `revoke all ... from anon, authenticated` en las tablas y la vista, como 004: solo se accede por la API. No toca `payments`.
- **007**: las funciones RPC de las operaciones de varios pasos (ver *Arquitectura*), con `revoke all ... from public, anon, authenticated` y `grant execute ... to service_role` y nada más, como 003.
- Ninguna inserta datos ni toca `app_metadata`. El catálogo lo crea el admin desde la web.
- Las dos se pueden ejecutar dos veces sin error y sin cambios en la segunda (`if not exists`, `create or replace`, `drop ... if exists`).
- Tras ejecutarlas en Supabase, el propietario regenera `schema/public.sql`.

---

## Pruebas

- **Un alumno no puede leer, anular ni ver la existencia de un pedido de otro** (404). Es la prueba que exige el ADR 0005.
- Cada transición válida, y 409 en las inválidas: anular un pedido pagado como alumno, pagar dos veces, rechazar uno pagado, anular como admin con líneas ya pedidas.
- `pay` crea exactamente un pago `material` con el importe correcto y lo enlaza en `orders.payment_id`.
- El precio y el nombre se congelan al pedir: editar la variante después no cambia el pedido.
- `purchase-list` solo incluye líneas `pending` de pedidos `paid` y separa en grupos distintos las líneas de una misma variante con etiquetas guardadas distintas, y `mark-ordered` con algún id que ya no está `pending` devuelve 409 con esos ids y no marca ninguno.
- `DELETE /payments/{id}` de un pago enlazado a un pedido devuelve 409 y no borra nada. Anular como admin un pedido pagado borra su pago y lo deja `cancelled`, todo o nada.
- Los routers nuevos pasan `tests/test_router_guards.py`.

---

## Fuera de alcance (esta fase)

- **Fotos de producto.** Requieren almacenamiento (Supabase Storage) y subida desde el panel. Es lo primero a añadir después.
- Stock e inventario.
- Pago online de cualquier tipo.
- Proveedores como entidad: la lista de compra no dice a quién se compra.
- Que el alumno edite un pedido ya enviado (puede anularlo y hacer otro).
- Corregir o devolver un pedido con líneas ya pedidas o entregadas.
- Un estado de "compra en curso" en las líneas. Con uno o dos admins comprando, basta con marcar las líneas al comprar y con el 409 de `mark-ordered`.
- Notificaciones push (spec propia).

---

## Arquitectura

- **Módulos de la API:** `app/catalog/` (productos y variantes) y `app/orders/` (pedidos, líneas y lista de compra), con la estructura de siempre (`router.py`, `schemas.py`, `service.py`). Las reglas puras, como el estado derivado que ve el alumno, van en `app/orders/status.py`, sin Supabase, para probarlas sin mocks. Más adelante, `app/me/` para los endpoints del alumno.
- **Routers:** `APIRouter(dependencies=[Depends(require_admin)])` para catálogo y pedidos. Las rutas fijas (`/orders/purchase-list`, `/orders/purchase-list/mark-ordered`, `/orders/items/mark-delivered`) se registran **antes** que `/orders/{id}`, como `summary` en pagos. Los ids de la ruta y del body se validan como `UUID`.
- **Operaciones de varios pasos en Postgres (migración 007), llamadas con `supabase.rpc(...)`:**

| Función | Qué hace |
|---|---|
| `create_product(p_name, p_description, p_variants jsonb) returns uuid` | Producto y variantes en una transacción |
| `replace_product_variants(p_product_id, p_variants jsonb)` | Cada elemento trae `id` opcional, `label`, `price` e `is_active`; `position` es el orden de la lista. Con `id`: actualiza. Sin `id`: si ya hay una variante de ese producto con esa etiqueta (por ejemplo, desactivada), la reutiliza; si no, la crea. Las que no vienen: se borran si no tienen líneas de pedido y se desactivan si las tienen. Comprueba que una variante activa con `label` null sea la única activa |
| `pay_order(p_order_id, p_payment_method, p_amount, p_created_by) returns uuid` | Bloquea el pedido (`for update`), exige `requested`, inserta el pago `material` (importe = total si `p_amount` es null; `notes` = "Pedido N: 2 x Producto (etiqueta), ...") y pasa el pedido a `paid` con `payment_id` y `paid_at` |
| `cancel_paid_order(p_order_id)` | Bloquea el pedido, exige `paid` y todas sus líneas `pending`, lo pasa a `cancelled` (`cancelled_by = 'admin'`, `payment_id` null) y después borra el pago |
| `mark_items_ordered(p_item_ids uuid[])` | Bloquea las líneas y sus pedidos en orden de `id`. Si alguna no existe, no está `pending` o su pedido no está `paid`, no cambia nada y devuelve el error con esos ids |
| `mark_items_delivered(p_item_ids uuid[])` | Igual, desde `pending` u `ordered`; en conflicto las que no existen, ya están `delivered` o cuyo pedido no está `paid` |

- **Rechazar** no necesita RPC: es una escritura condicional (`update ... where id = :id and status = 'requested'`); si no actualiza ninguna fila, el servicio lee el pedido para responder 404 o 409.
- **Errores de las funciones:** `raise exception using errcode = 'PT404' | 'PT409' | 'PT422'`, con un `message` estable en inglés (`order_not_found`, `invalid_transition`, `items_conflict`...) y, en `items_conflict`, los ids en `detail` como array JSON. PostgREST traduce `PTxxx` al código HTTP y el cliente lanza `APIError` con ese `code`. El servicio lo convierte en excepciones de dominio y el router en `HTTPException`; nunca se devuelve el texto de Supabase al cliente.
- **Funciones:** `security invoker` (no `security definer`), `set search_path = ''` con nombres cualificados (`public.orders`), la misma convención que `005_student_guardians.sql`. Nada de SQL dinámico.
- **Listado de pedidos:** vista `order_summaries` (`security_invoker = true`) con los campos del pedido, `student_full_name`, `total_amount`, `item_count` y el número de líneas en cada estado de entrega. El filtro `fulfilment` de `GET /orders` se resuelve sobre ella: `pending` = `paid` con alguna línea `pending`; `ordered` = `paid` con alguna `ordered`; `delivered` = `paid` con todas `delivered`. Un pedido con líneas mezcladas aparece en *Por pedir* y en *En camino*, que es lo que piden las pestañas.
- **Panel:** `projects/boxing-gym/src/app/features/orders/` (pedidos y lista de compra) y `features/catalog/` (solo web: la ruta no aparece en la navegación móvil), con `data-access/`, `ui/` y página smart como en `features/payments/`. Cliente generado con orval: entradas nuevas en `projects/boxing-gym/orval.config.ts`. Componentes del design-system existentes; si falta uno, se pide como tarea aparte, no se crea dentro de la feature.

### Modelo de dominio: detalles para la migración

- `products`: `name` 2 a 100, `description` máx. 1000, `is_active` default `true`, `created_at`, `updated_at` con trigger propio.
- `product_variants`: `product_id` FK `on delete restrict`; `label` 1 a 30 cuando existe; `price numeric(10,2) > 0`; `position int >= 0`. Índices únicos: `(product_id, label) where label is not null` (también entre las desactivadas, para que una talla quitada y vuelta a añadir sea la misma variante) y `(product_id) where label is null` (como mucho una variante sin talla por producto).
- `orders`: `number int generated always as identity unique`; `student_id` FK `on delete restrict`; `payment_id` FK `unique on delete restrict`; `student_note` y `rejection_reason` máx. 500; checks de coherencia por estado: `paid` exige `paid_at`; `rejected` exige `rejection_reason` y `rejected_at`; `cancelled` exige `cancelled_at` y `cancelled_by in ('student', 'admin')`; y `(status = 'paid') = (payment_id is not null)`. Índices en `(status, created_at desc)` y `(student_id, created_at desc)`.
- `order_items`: `order_id` y `variant_id` FK `on delete restrict`; `unique (order_id, variant_id)`; `quantity` 1 a 20; `unit_price numeric(10,2) > 0`; `product_name` 2 a 100; `fulfilment_status` default `pending`; `ordered` exige `ordered_at`, `delivered` exige `delivered_at`. Índices en `order_id`, `variant_id` y `(fulfilment_status) where fulfilment_status = 'pending'` para la lista de compra.
- Ninguna FK en cascada: pedidos, líneas y productos no se borran.

---

## Tareas

Responsables: `backend-dev` y `frontend-dev`; el `tester` escribe las pruebas de cada tarea y el `security-auditor` revisa todas. Una tarea = un PR. Ningún PR ejecuta nada contra producción: las migraciones las ejecuta el propietario a mano.

**Verificación de una migración** (la piden T-01, T-03 y T-11): en un Postgres local desechable (misma versión mayor que el proyecto de Supabase) con los roles `anon`, `authenticated` y `service_role` y un `auth.users (id uuid primary key)` mínimo, ejecutar 001 a 004, después las migraciones de pedidos de las que depende la tarea (ninguna para T-01; 006 para T-03; 006 y 007 para T-11), y por último la migración nueva **dos veces**. La segunda termina sin error y `pg_dump --schema-only` es idéntico tras la primera y tras la segunda. Las filas de prueba de esa base no salen de ella. El PR copia los comandos y la salida. No se regenera `schema/public.sql` en el PR: lo hace el propietario tras ejecutar la migración.

**Pruebas de API:** pytest con Supabase mockeado (`monkeypatch` del servicio en las pruebas de router, como `tests/test_gym_profile.py`, y de `supabase.table(...)` / `supabase.rpc(...)` en las del servicio, incluida la traducción de `APIError` con `PT404`, `PT409` y `PT422`). `tests/test_router_guards.py` sigue pasando y cada endpoint nuevo tiene una prueba de 403 sin `admin`.

### Etapa 1: base de datos y API de admin (no depende de `student-accounts.md`)

**T-01. Migración `006_create_orders.sql`: tablas, vista, RLS y permisos** (S)
- Responsable: `backend-dev`. Historias: catálogo, pedidos y lista de compra del admin. Dependencias: ninguna (ni de 005). Accesibilidad: no.
- Criterios:
  - Crea `products`, `product_variants`, `orders`, `order_items` y la vista `order_summaries` según *Modelo de dominio*, con `create table if not exists`, `create index if not exists`, `create or replace` y `drop trigger if exists` para que se pueda repetir. Función de `updated_at` propia, sin usar las de migraciones anteriores.
  - `enable row level security` en las cuatro tablas, ninguna política, y `revoke all ... from anon, authenticated` en las cuatro tablas y la vista; `revoke all on function ... from public, anon, authenticated` en la función del trigger.
  - No toca `payments` ni `students` salvo para referenciarlas. Ningún `insert`, `update`, `delete` ni `app_metadata`: `scripts/check_migrations.py` pasa.
  - Verificación de la migración, y además en esa base local: `pg_policies` sin filas para estas tablas; `has_table_privilege` falso para `anon` y `authenticated` en `select`, `insert`, `update` y `delete` de las cuatro tablas y la vista; y cada invariante falla con su código (pedido `paid` sin `payment_id`, dos pedidos con el mismo pago, borrar un pago enlazado, variante repetida en un pedido, segunda variante sin talla, `quantity` 21).
  - Prueba nueva `tests/test_migrations_rls.py` (sin base de datos): toda tabla creada en una migración desde la 006 activa RLS y aparece en un `revoke ... from anon, authenticated` en el mismo archivo.

**T-02. `check_migrations.py`: escrituras dentro de funciones y tablas de pedidos** (S)
- Responsable: `backend-dev`. Dependencias: ninguna. Accesibilidad: no. Revisión obligatoria del `security-auditor` y aprobación explícita del propietario en el PR: cambia un control de CI.
- Hoy el script trata el cuerpo de cualquier `$$ ... $$` como escritura, así que bloquearía `pay_order` y `cancel_paid_order`, que escriben `payments` cuando se llaman, no cuando se ejecuta la migración.
- Criterios:
  - Las sentencias DML dentro del cuerpo de un `create [or replace] function` se permiten; en un bloque `do $$ ... $$`, en SQL de primer nivel y en cualquier otro sitio siguen fallando.
  - Ninguna función se ejecuta durante la migración: fallan las sentencias de primer nivel que empiezan por `select`, `call`, `perform`, `execute` o `with`, y `create table ... as` y `create materialized view` (que ejecutan su consulta). `create view ... as select` sigue permitido, porque no ejecuta nada al crearse.
  - Además, el nombre de una función cuyo cuerpo tiene DML solo puede aparecer en su propio `create`, en `grant`, `revoke`, `comment on`, `drop function`, en `create trigger ... execute function` y dentro del cuerpo de otra función. Cualquier otra mención falla (por ejemplo en un `check`, un `default`, un índice de expresión o una vista), porque Postgres puede ejecutarla al crear el objeto o al validar filas existentes.
  - `orders` y `order_items` pasan a la lista de tablas personales.
  - La regla de `app_metadata` / `user_metadata` sigue aplicándose también dentro de las funciones.
  - Casos nuevos en `tests/test_check_migrations.py`: función que inserta en `payments` pasa; `do` que inserta en `payments` falla; `insert into orders` de primer nivel falla; función que toca `raw_app_meta_data` falla; función que borra en `payments` seguida de `select f();` falla; la misma con `call`, `perform` dentro de un `do`, `create table t as select f()` y `alter table ... add check (f(...))` falla; `create view` con un `select` de tablas pasa; 001 a 006 siguen pasando.

**T-03. Migración `007_orders_functions.sql`: funciones RPC** (M)
- Responsable: `backend-dev`. Dependencias: T-01, T-02. Accesibilidad: no.
- Criterios:
  - Las seis funciones de *Arquitectura*, `security invoker`, `search_path = ''`, `revoke all ... from public, anon, authenticated` y `grant execute ... to service_role`.
  - Errores con `PT404`, `PT409` y `PT422` y los `message` documentados en la spec; `items_conflict` con los ids en `detail`.
  - Verificación de la migración, y además en esa base local, un caso por regla: `pay_order` dos veces (la segunda `PT409`, un solo pago); importe por defecto = total; `cancel_paid_order` con una línea `ordered` (`PT409`, nada cambia) y sin ella (pedido `cancelled`, pago borrado); `mark_items_ordered` con un id ya `ordered` (`PT409` con ese id y ninguna línea cambia); `mark_items_delivered` desde `pending` y desde `ordered`; `replace_product_variants` desactiva una variante con líneas y borra una sin ellas, reutiliza una etiqueta desactivada y rechaza una variante sin talla junto a otras activas.
  - `scripts/check_migrations.py` pasa con T-02.

**T-04. Endpoints de catálogo** (M)
- Responsable: `backend-dev`. Dependencias: T-01, T-03. Accesibilidad: no.
- `GET /products`, `POST /products`, `PATCH /products/{id}`, `PUT /products/{id}/variants` en `app/catalog/`, montado en `app/main.py`.
- Criterios: schemas Pydantic con los límites del modelo (1 a 20 variantes, etiquetas únicas en la lista, como mucho una sin talla y solo si es la única activa, `price` `Decimal` > 0 con 2 decimales), 422 en lo que se valida en Pydantic y 404 / 409 desde las RPC; `GET /products` devuelve también los inactivos, con las variantes ordenadas por `position`. Pruebas pytest de cada caso y de 403 sin `admin`.

**T-05. Lectura de pedidos y lista de compra** (M)
- Responsable: `backend-dev`. Dependencias: T-01. Accesibilidad: no.
- `GET /orders` (filtros `status`, `fulfilment`, `student_id`; paginado `limit` / `offset` como pagos; del más reciente al más antiguo), `GET /orders/{id}` (alumno, líneas, total y pago enlazado) y `GET /orders/purchase-list`, en `app/orders/`. Incluye `app/orders/status.py` con el estado derivado de la spec.
- Criterios: `GET /orders` lee `order_summaries`; la lista de compra solo incluye líneas `pending` de pedidos `paid` y agrupa por `variant_id` y la `variant_label` guardada (dos etiquetas guardadas distintas de una misma variante, dos grupos); 404 con un id inexistente y 422 con uno que no es UUID; pruebas del estado derivado con todas las combinaciones de la sección *Estados*, incluidos `rejected` y `cancelled` con líneas `pending`.

**T-06. Transiciones de pedidos y de líneas** (M)
- Responsable: `backend-dev`. Dependencias: T-03, T-05. Accesibilidad: no.
- `POST /orders/{id}/pay`, `/reject`, `/cancel`, `/orders/purchase-list/mark-ordered` y `/orders/items/mark-delivered`.
- Criterios: `pay` pasa `created_by` del JWT, nunca del body; `reject` exige `reason` de 1 a 500 caracteres y es una escritura condicional; las listas de ids tienen de 1 a 100 UUID sin repetir (422 si no); cada transición válida devuelve el pedido o las líneas actualizadas y cada inválida 409 (pagar dos veces, rechazar uno pagado, anular con líneas pedidas, marcar una línea que ya no está `pending`, con los ids en la respuesta). Pruebas con `supabase.rpc` mockeado que comprueban los argumentos enviados y la traducción de cada `PTxxx`.

**T-07. Pagos y alumnos enlazados a pedidos** (S)
- Responsable: `backend-dev`. Dependencias: T-01; se rebasa sobre los PR abiertos de pagos (`app/payments/`) y de alumnos con tutor (`app/students/`, `app/main.py`). Accesibilidad: no.
- Criterios: `DELETE /payments/{id}` de un pago al que apunta un pedido devuelve 409 "Este pago es de un pedido: anula el pedido" y no borra nada (comprobación previa en el servicio; la FK `restrict` queda como red); los demás se borran como hoy. `DELETE /students/{id}` de un alumno con pedidos devuelve 409, no 500 (si el PR de alumnos ya traduce cualquier violación de FK a 409, basta con una prueba). `specs/payments.md` deja de anunciar `payments.order_id` y enlaza a esta spec.
- Despliegue: la API con T-07 solo se despliega después de ejecutar 006, porque `DELETE /payments` pasa a leer `orders`.

**T-15. Pedido creado por el admin en nombre del alumno** (S)
- Bloqueada por: Q-01. Si se aprueba, va después de T-06 y antes del panel: es la única forma de tener pedidos reales antes de las cuentas de alumno.

### Etapa 2: panel del admin

**T-00. Infraestructura E2E de `boxing-gym`** (S)
- Responsable: `tester`. Dependencias: ninguna. Accesibilidad: no.
- La infraestructura unitaria existe (`@angular/build:unit-test` con Vitest en `angular.json`, y pytest en la API). Falta la E2E: Playwright y el workflow `e2e-boxing-gym` con vídeo como evidencia, con la API simulada en el navegador para que la E2E no dependa de Render ni de Supabase. Si otra tarea de `boxing-gym` ya la ha creado cuando se empiece esta, T-00 se cierra sin PR.

**T-08. Panel: catálogo (solo web)** (M)
- Responsable: `frontend-dev`. Dependencias: T-00, T-04. Accesibilidad: sí.
- Criterios: lista de productos con su estado, alta y edición de producto y variantes en un formulario (añadir, reordenar, quitar, activar y desactivar), selector de talla oculto en productos de una sola variante sin etiqueta; errores 409 / 422 mostrados junto al campo; la entrada de navegación no aparece en móvil. Cliente regenerado con orval. Vitest de la lógica del formulario y journey Playwright "crear un producto con tallas y desactivar una" con vídeo.

**T-09. Panel: pedidos y detalle** (M)
- Responsable: `frontend-dev`. Dependencias: T-00, T-05, T-06. Accesibilidad: sí.
- Criterios: pestañas *Por cobrar*, *Por pedir*, *En camino* y *Entregados* con los filtros de T-05; detalle con alumno, líneas, total y nota; acciones según el estado (marcar pagado con método e importe precargado con el total, rechazar con motivo, anular, entregar todo o una línea), con confirmación en las destructivas, botones deshabilitados mientras la petición está en curso (Render puede tardar 30 a 60 s en despertar) y el 409 explicado y seguido de recarga. Mobile-first. Vitest y journeys Playwright "cobrar un pedido" y "rechazar un pedido" con vídeo.

**T-10. Panel: lista de compra** (S)
- Responsable: `frontend-dev`. Dependencias: T-09. Accesibilidad: sí.
- Criterios: grupos por producto y etiqueta con la cantidad total y el desglose por pedido, casillas por línea y por grupo, "Marcar como pedido"; con 409 avisa de qué líneas marcó otra persona y recarga. Journey Playwright "marcar como pedido con un conflicto" con vídeo.

### Etapa 3: alumno (después de `student-accounts.md`)

**T-11. Crear pedido y catálogo del alumno** (M)
- Responsable: `backend-dev`. Bloqueada por: `specs/student-accounts.md` (`get_current_student`).
- Migración `008` con `create_order` (congela nombre y precio; 409 si una variante o su producto está inactivo; 1 a 20 líneas sin repetir), `GET /me/catalog` y `POST /me/orders` en `app/me/`. Mismas verificaciones que T-03.

**T-12. Mis pedidos del alumno** (M)
- Responsable: `backend-dev`. Dependencias: T-05 (estado derivado), T-11. Bloqueada por: `specs/student-accounts.md`.
- `GET /me/orders`, `GET /me/orders/{id}` y `POST /me/orders/{id}/cancel`. Prueba obligatoria del ADR 0005: un alumno recibe 404 al leer o anular el pedido de otro.

**T-13. Pantallas del alumno: catálogo y carrito** (M)
- Responsable: `frontend-dev`. Dependencias: T-00, T-11. Bloqueada por: `specs/student-accounts.md` (área del alumno). Accesibilidad: sí.

**T-14. Pantalla del alumno: mis pedidos** (M)
- Responsable: `frontend-dev`. Dependencias: T-12, T-13. Bloqueada por: `specs/student-accounts.md`. Accesibilidad: sí.

Orden: T-01 y T-02 en paralelo, T-03, después T-04, T-05 y T-07 en paralelo, T-06. T-00 en paralelo con la etapa 1. Después T-08, T-09 y T-10. La etapa 3 espera a `student-accounts.md`.

---

## Riesgos técnicos

- **La lógica de las RPC no la cubre pytest**, porque Supabase está mockeado. La cubren los casos en Postgres local de T-01 y T-03, que no corren en CI. Si el módulo crece, conviene un job de CI con Postgres (consultar al `devops-advisor` por el coste en minutos de Actions).
- **T-02 relaja un control de CI** que protege los datos personales: `security-auditor` y propietario lo aprueban explícitamente.
- **Datos personales, también de menores:** los pedidos enlazan alumnos y guardan texto libre (`student_note`, `rejection_reason`). Solo por la API, nunca por la anon key; no se registran en logs ni se devuelven en mensajes de error. Para el `security-auditor`.
- **Orden de despliegue:** 006, después 007, después la API. Una API con T-07 antes de 006 rompe `DELETE /payments`. El propietario regenera `schema/public.sql` tras ejecutar cada migración.
- **Conflictos con los PR abiertos** de pagos y de alumnos con tutor (`app/payments/service.py`, `app/payments/router.py`, `app/main.py`, `app/students/service.py`, manejador global de `APIError`): T-05, T-06 y T-07 se rebasan sobre ellos antes de pedir revisión.
- **Dos admins a la vez:** las RPC bloquean filas en orden de `id` para no provocar interbloqueos; las escrituras condicionales y el 409 resuelven el resto.
- **`number` con huecos:** una identity no reutiliza números de transacciones fallidas. Correlativo sí, sin huecos no (ver Q-02).
- **Arranque en frío de Render:** pulsar dos veces "Marcar pagado" con la API dormida no crea dos pagos (bloqueo y 409), pero la interfaz debe evitarlo y explicar la espera.

---

## Preguntas abiertas

- **Q-01 (producto).** Sin la parte del alumno no hay forma de crear pedidos, así que el panel no tiene datos reales hasta que exista `student-accounts.md`. ¿Debe el admin poder crear un pedido en nombre de un alumno (`POST /orders` con `student_id`, por ejemplo para los que llegan por WhatsApp)? Bloquea solo T-15; el resto se planifica sin ella.
- **Q-02 (producto, no bloquea).** ¿"Correlativo" significa sin huecos? Si un pedido que falla al crearse no puede dejar un número sin usar, hace falta un contador propio en vez de una identity. Se planifica con identity.
