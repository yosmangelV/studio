# Spec: Módulo de Pagos (Payments)

**Fase:** 2, MVP  
**Estado:** `en desarrollo` (T-P1 backend y T-P2 panel en revisión)  
**Última actualización:** 2026-12-28

---

## Historia

> Como administrador del gimnasio, quiero registrar los pagos de los alumnos (mensualidades y materiales), para llevar un control de quién ha pagado, quién está en impago, y obtener métricas del método de pago usado.

---

## Contexto y reglas de negocio

- Los pagos son en efectivo (y otros métodos manuales). **No hay procesamiento online.**
- Solo el rol `admin` puede registrar, ver o anular pagos. Los alumnos no tienen acceso a este módulo.
- Cada alumno debe pagar su mensualidad dentro de los **primeros 5 días del mes** (constante `MONTHLY_FEE_DUE_DAY` en `app/payments/service.py`, no configurable). A partir del día 6, su estado pasa a "vencido".
- **Zona horaria:** todas las fechas "de hoy" y el mes por defecto usan la hora de Madrid (`Europe/Madrid`, `app/payments/clock.py`), no UTC. Así el 31-dic 23:30 UTC ya es 1 de enero.
- Si un alumno no paga durante **2 meses consecutivos completos**, se le puede marcar como inactivo (`is_active = false`); el resumen solo lo señala, la decisión es manual del admin.
- No puede existir más de un pago de mensualidad (`monthly_fee`) para el mismo alumno en el mismo mes y año; el sistema debe rechazarlo.
- El importe de la mensualidad puede variar por alumno, por lo que el admin ingresa el monto cada vez.
- Los pagos de material (`material`) no tienen periodo mensual asociado. Se describen libremente con el campo `notes`.

---

## Modelo de datos

### Tabla `payments`

| Campo            | Tipo      | Requerido       | Notas                                                                 |
|------------------|-----------|-----------------|-----------------------------------------------------------------------|
| `id`             | UUID      | auto            | Generado por Supabase                                                 |
| `student_id`     | UUID FK   | sí              | Referencia a `students.id`                                            |
| `type`           | enum      | sí              | `monthly_fee` \| `material`                                           |
| `period_year`    | int       | solo `monthly_fee` | Año del periodo, 2020-2100 (ej: 2026; el tope 2100 lo valida la API, la base solo exige >= 2020). Null si type es `material` |
| `period_month`   | int 1–12  | solo `monthly_fee` | Mes del periodo (ej: 8 para agosto). Null si type es `material`    |
| `amount`         | decimal   | sí              | Importe pagado. Positivo. Puede variar por alumno                     |
| `payment_method` | enum      | sí              | `cash` \| `transfer` \| `bizum`                                       |
| `paid_at`        | timestamp | auto            | Momento en que se registra el pago. Default `now()`                  |
| `created_by`     | UUID      | sí              | UUID del admin que registró el pago (extraído del JWT)                |
| `notes`          | text      | no              | Descripción libre. Obligatorio para `material` (ej: "Kit guantes M") |
| `created_at`     | timestamp | auto            | Generado por Supabase                                                 |

**Constraint único:** No puede haber dos registros con el mismo `student_id` + `period_year` + `period_month` cuando `type = 'monthly_fee'`.

---

## Endpoints

### `POST /payments`
Registra un pago. Solo admin.

**Request body:**
```json
{
  "student_id": "uuid",
  "type": "monthly_fee",
  "period_year": 2026,
  "period_month": 8,
  "amount": 50.00,
  "payment_method": "cash",
  "notes": null
}
```

Para `type: material`:
```json
{
  "student_id": "uuid",
  "type": "material",
  "amount": 35.00,
  "payment_method": "bizum",
  "notes": "Kit guantes talla M + casco"
}
```

**Response 201:** El pago registrado.
```json
{
  "id": "uuid",
  "student_id": "uuid",
  "type": "monthly_fee",
  "period_year": 2026,
  "period_month": 8,
  "amount": 50.00,
  "payment_method": "cash",
  "paid_at": "2026-08-03T10:30:00Z",
  "created_by": "uuid",
  "notes": null,
  "created_at": "2026-08-03T10:30:00Z"
}
```

**Errores:**
| Código | Motivo |
|--------|--------|
| 400    | `period_year` / `period_month` requeridos cuando `type` es `monthly_fee` |
| 400    | `notes` requerido cuando `type` es `material` |
| 404    | Alumno no encontrado |
| 409    | Ya existe un pago de mensualidad para ese alumno en ese mes y año |
| 422    | Campos inválidos o faltantes (Pydantic), incluido un `student_id` que no es UUID |

---

### `GET /payments`
Lista pagos con filtros y paginación. Solo admin.

**Query params:**
| Param            | Tipo   | Default | Descripción                              |
|------------------|--------|---------|------------------------------------------|
| `type`           | string | ninguno | Filtrar por tipo: `monthly_fee` / `material` |
| `period`         | string | ninguno | Filtrar por periodo `YYYY-MM` (ej: `2026-08`); año 2020-2100 y mes 01-12, si no 422 |
| `student_id`     | UUID   | ninguno | Filtrar por alumno                       |
| `payment_method` | string | ninguno | Filtrar por método de pago               |
| `limit`          | int    | 20      | Máximo de registros a devolver (max 100) |
| `offset`         | int    | 0       | Desde qué registro empezar               |

`student_id` y `{id}` de pago deben ser UUID válidos (422 si no). Orden estable: `paid_at` descendente y luego `id`.

**Response 200:**
```json
{
  "data": [
    {
      "id": "uuid",
      "student_id": "uuid",
      "type": "monthly_fee",
      "period_year": 2026,
      "period_month": 8,
      "amount": 50.00,
      "payment_method": "cash",
      "paid_at": "2026-08-03T10:30:00Z",
      "created_by": "uuid",
      "notes": null,
      "created_at": "2026-08-03T10:30:00Z"
    }
  ],
  "total": 150,
  "limit": 20,
  "offset": 0
}
```

> `total` es el número de registros que coinciden con los filtros aplicados (no solo los devueltos). Permite al cliente saber cuántas páginas hay en total.

---

### `GET /payments/summary`
Resumen del mes para el admin: quién pagó, quién no, quién está en riesgo de inactividad. Solo admin.

> **Nota de diseño:** Este endpoint debe registrarse en el router **antes** que `GET /payments/{id}` para que FastAPI no interprete la palabra `summary` como un UUID.

**Query params:**
| Param    | Tipo   | Descripción                                    |
|----------|--------|------------------------------------------------|
| `period` | string | `YYYY-MM` (año 2020-2100, mes 01-12; si no, 422). Default: mes y año actuales en Madrid |

**Response 200:**
```json
{
  "period": "2027-01",
  "total_amount": 50.00,
  "paid": [
    {
      "payment_id": "uuid",
      "student_id": "uuid",
      "student_name": "Alumno Uno",
      "paid_at": "2027-01-03T10:30:00Z",
      "amount": 50.00,
      "payment_method": "cash"
    }
  ],
  "pending": [
    { "student_id": "uuid", "student_name": "Alumno Dos" }
  ],
  "overdue": [
    { "student_id": "uuid", "student_name": "Alumno Tres" }
  ],
  "at_risk_of_inactivity": [
    { "student_id": "uuid", "student_name": "Alumno Cuatro", "months_unpaid": 3 }
  ]
}
```

`payment_id` y `payment_method` permiten al panel listar los pagos del mes y anularlos (`DELETE /payments/{id}`) sin otra petición. `total_amount` es la suma de las mensualidades del mes de los alumnos de `paid`, redondeada a 2 decimales.

**Alcance:** solo alumnos activos (`is_active = true`). Un alumno con `enrollment_date` posterior al último día del mes consultado no aparece en ninguna lista de ese mes.

**Orden:** cada lista va ordenada por `student_name` (`casefold`).

**Lógica de clasificación** (para el mes consultado, "hoy" = fecha de Madrid):
- `paid`: tiene un pago `monthly_fee` en ese mes.
- `pending`: sin pago y (el mes consultado es posterior al actual, **o** es el mes actual y hoy es día <= 5, **o** se dio de alta ese mismo mes después del día 5).
- `overdue`: sin pago y no es `pending` (mes pasado, o mes actual con hoy > 5).
- `at_risk_of_inactivity`: alumno activo sin pago en el mes consultado, con `months_unpaid >= 2`, cuya `enrollment_date` es anterior o igual al último día del mes anterior y que tiene al menos un pago `monthly_fee` de un periodo anterior al consultado (sin historial no sabemos si debía los meses previos, así que los alumnos importados sin pagos no entran). `months_unpaid` = meses ya vencidos desde su último pago, sin contar ese: es la distancia en meses entre el último mes vencido y el mes de su último pago (el conteo empieza tras el último pago o, si es posterior, tras el mes anterior al primer mes exigible por alta: un alta después del día 5 no debe ese mes; último pago en octubre, consulta en enero con hoy > día 5: nov, dic y ene = 3; con hoy <= día 5 enero aún no vence: 2). Un mes está vencido si es pasado, o es el actual y el día de Madrid > `MONTHLY_FEE_DUE_DAY`; el mes de alta tras el día 5 nunca cuenta como vencido. No se calcula para meses futuros. Se obtiene con una sola consulta extra de pagos anteriores, no una por alumno.

**Decisión por defecto (2026-12-28), a confirmar por el propietario:** un alumno que se da de alta después del día 5 de un mes queda `pending` durante todo ese mes, no `overdue`. Desde el mes siguiente se le aplican las reglas normales.

---

### `GET /payments/analytics`
Métricas de pagos por método. Solo admin.

> **Nota de diseño:** Igual que `summary`, debe registrarse antes que `GET /payments/{id}`.

**Query params:**
| Param    | Tipo   | Descripción                     |
|----------|--------|---------------------------------|
| `period` | string | `YYYY-MM` (año 2020-2100, mes 01-12; si no, 422). Default: mes actual en Madrid |
| `type`   | string | `monthly_fee` / `material` / omitir para todos |

**Response 200:**
```json
{
  "period": "2026-08",
  "total_amount": 1500.00,
  "total_payments": 18,
  "by_method": {
    "cash":     { "count": 10, "amount": 800.00 },
    "transfer": { "count": 5,  "amount": 500.00 },
    "bizum":    { "count": 3,  "amount": 200.00 }
  }
}
```

---

### `GET /payments/{id}`
Detalle de un pago. Solo admin.

**Response 200:** El pago.  
**Response 404:** `{ "detail": "Payment not found" }`

---

### `GET /students/{id}/payments`
Historial de pagos de un alumno específico. Solo admin.

**Query params:**
| Param   | Tipo | Default | Descripción                              |
|---------|------|---------|------------------------------------------|
| `limit` | int  | 20      | Máximo de registros a devolver (max 100) |
| `offset`| int  | 0       | Desde qué registro empezar               |

**Response 200:** Mismo shape y orden que `GET /payments`.  
**Response 422:** `{id}` no es un UUID.  
**Response 404:** `{ "detail": "Student not found" }`

---

### `DELETE /payments/{id}`
Anula (elimina) un pago registrado por error. Solo admin.

**Response 204:** Sin contenido.  
**Response 404:** `{ "detail": "Payment not found" }`

> **Nota:** Se elimina físicamente. No hay soft delete en esta fase. Si se elimina una mensualidad, el alumno vuelve a aparecer como "sin pagar" en ese mes.

---

## Tabla SQL en Supabase

```sql
create table payments (
  id             uuid          primary key default gen_random_uuid(),
  student_id     uuid          not null references students(id),
  type           text          not null check (type in ('monthly_fee', 'material')),
  period_year    int           check (period_year >= 2020),
  period_month   int           check (period_month between 1 and 12),
  amount         numeric(10,2) not null check (amount > 0),
  payment_method text          not null check (payment_method in ('cash', 'transfer', 'bizum')),
  paid_at        timestamptz   not null default now(),
  created_by     uuid          not null,
  notes          text,
  created_at     timestamptz   not null default now()
);

-- Evita duplicar la mensualidad del mismo alumno en el mismo mes
create unique index payments_monthly_unique
  on payments (student_id, period_year, period_month)
  where type = 'monthly_fee';
```

---

## Fuera de alcance (esta fase)

- **P2, histórico a gran escala:** la consulta de pagos anteriores del resumen lee todas las filas `monthly_fee` previas y las agrupa en Python (paginación por clave `id`, con tope de seguridad). Con el volumen de un gimnasio basta; si crece, sustituirla por una vista o RPC que devuelva el último periodo pagado por alumno.

- **Trabajo futuro, selector de alumnos:** `GET /students` no tiene filtro `is_active` ni un lookup mínimo; hoy el selector del panel de pagos trae hasta 100 fichas completas y descarta los inactivos en cliente. Conviene un filtro `is_active` y un lookup ligero `{id, full_name}` (con orden por nombre).
- **Pendiente, E2E:** los recorridos de usuario `UJ-xx` de pagos con Playwright quedan pendientes de T-00.
- Envío de recordatorios automáticos por email (los 5 días son una regla de negocio registrada, el envío queda para otro módulo)
- Marcado automático de inactividad vía job programado (se calcula en `GET /payments/summary`, el admin actúa manualmente con `PATCH /students/{id}`)
- Vista del alumno de sus propios pagos
- Integración con módulo de materiales/pedidos (cuando exista, se añadirá `order_id UUID nullable FK → orders` via migration)
- Procesamiento de pagos online (Stripe, etc.)

---

## Tareas

Contexto: desde enero de 2027 el admin usa el panel en producción con alumnos importados sin historial de pagos.

- [ ] **T-P1: resumen de pagos listo para enero (backend, este PR).** Fecha de Madrid, mes futuro `pending`, riesgo de inactividad con historial, alumnos con alta posterior, constante `MONTHLY_FEE_DUE_DAY`, orden estable en listados, `payment_id` / `payment_method` / `total_amount` en el resumen, validación UUID (422). Aditivo en el contrato: hay que regenerar el cliente del panel (`npm run generate:api`), aunque no rompe nada.
- [x] **T-P2: panel de pagos (frontend).** Hecha el 2026-12-28; los E2E `UJ` quedan pendientes de T-00. Selector de alumnos con búsqueda propia (combobox accesible, hasta 100 resultados por búsqueda, solo activos, siempre incluye al alumno prefijado, sin compartir estado con la pantalla de Alumnos); periodo del formulario igual al mes seleccionado en el resumen, visible como "Mensualidad de <mes> de <año>", con mensaje de éxito (alumno y mes) tras guardar; sección Pagados con importe, método, fecha y botón Anular por fila; cabecera con total cobrado y recuento pagados/pendientes/vencidos; meses sin pagar reales (`months_unpaid`) en riesgo de inactividad; el resumen se limpia al cambiar de mes o fallar y se descartan respuestas obsoletas; "Cargar más" acumula; Guardar se desactiva mientras se envía; nombres accesibles por fila. Pendiente: sustituir el `confirm()` nativo cuando haya un diálogo en el design-system.
