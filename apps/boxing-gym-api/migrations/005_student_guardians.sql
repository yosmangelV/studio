-- Migration 005: alumnos menores con tutor, email opcional y normalizacion de datos
-- Correr en: Supabase Dashboard > SQL Editor, como un unico script (una transaccion implicita:
-- si un paso falla, no se aplica nada).
-- Requiere: migrations 001-004. Ver specs/students.md (seccion "Migracion 005").
--
-- Idempotente: se puede ejecutar dos veces seguidas. No inserta, actualiza ni borra filas
-- y no toca app_metadata.
--
-- ANTES de ejecutarla, correr estas consultas de solo lectura en produccion (no muestran
-- nombres a proposito: el resultado puede acabar en una captura):
--
-- 1. Emails duplicados sin distinguir mayusculas: debe salir vacio, si no el indice del
--    paso 6 falla y la migracion entera se deshace.
--      select lower(btrim(email)) as email, count(*) from students group by 1 having count(*) > 1;
--
-- 2. Emails que no cumplen el formato nuevo: corregirlos ANTES de migrar (el CHECK va "not valid", pero se aplica en cada UPDATE: esas fichas no se podrian editar ni desactivar).
--      select id from students
--      where char_length(email) > 254 or email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$';
--
-- 3. Menores ya registrados: no se podran editar hasta anadir su tutor.
--      select id, birth_date from students
--      where birth_date + interval '18 years' > (now() at time zone 'Europe/Madrid')::date;

-- 1. Columnas del tutor. Solo lo necesario para contactar y cobrar.
alter table students add column if not exists guardian_name text;
alter table students add column if not exists guardian_phone text;
alter table students add column if not exists guardian_email text;

-- 2. El email del alumno pasa a ser opcional (un menor puede no tener).
alter table students alter column email drop not null;

-- 3. Normalizacion y regla del tutor. Va en un trigger y no en un CHECK porque depende de la
--    fecha actual (un CHECK debe ser inmutable) y porque la importacion CSV del editor de
--    Supabase se salta la API. Lanza SQLSTATE 23514 (check_violation) como un CHECK.
create or replace function students_normalize()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  write_date date;
begin
  new.full_name      := nullif(btrim(new.full_name, E' \t\r\n'), '');
  new.phone          := nullif(btrim(new.phone, E' \t\r\n'), '');
  new.email          := lower(nullif(btrim(new.email, E' \t\r\n'), ''));
  new.guardian_name  := nullif(btrim(new.guardian_name, E' \t\r\n'), '');
  new.guardian_phone := nullif(btrim(new.guardian_phone, E' \t\r\n'), '');
  new.guardian_email := lower(nullif(btrim(new.guardian_email, E' \t\r\n'), ''));

  -- Fecha de la escritura en hora de Madrid. En el alta es la de created_at, sin pasar de ahora:
  -- un created_at futuro no puede convertir a un menor en adulto.
  if tg_op = 'INSERT' then
    write_date := (least(coalesce(new.created_at, now()), now()) at time zone 'Europe/Madrid')::date;
  else
    write_date := (now() at time zone 'Europe/Madrid')::date;
  end if;

  if new.birth_date + interval '18 years' > write_date
     and (new.guardian_name is null or new.guardian_phone is null or new.guardian_email is null) then
    raise exception 'students_guardian_required: guardian_name, guardian_phone and guardian_email are required for students under 18'
      using errcode = 'check_violation',
            hint = 'A student is a minor while birth_date + 18 years is after the write date (Europe/Madrid).';
  end if;

  return new;
end;
$$;

revoke execute on function students_normalize() from public, anon, authenticated;

-- 4. Trigger. Convive con students_updated_at; el orden entre ambos no importa.
drop trigger if exists students_normalize on students;
create trigger students_normalize
  before insert or update on students
  for each row execute function students_normalize();

-- 5. CHECKs. Los null no violan un CHECK, asi que no hace falta "x is null or ...".
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'students_guardian_name_check') then
    alter table students
      add constraint students_guardian_name_check
      check (char_length(guardian_name) between 2 and 100);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'students_guardian_phone_check') then
    alter table students
      add constraint students_guardian_phone_check
      check (char_length(guardian_phone) <= 20);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'students_guardian_email_check') then
    alter table students
      add constraint students_guardian_email_check
      check (char_length(guardian_email) <= 254
             and guardian_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$');
  end if;

  -- "not valid": las filas existentes se pudieron editar a mano y podrian no cumplir el
  -- formato. Las escrituras nuevas si se comprueban. Se validara en una migracion posterior.
  if not exists (select 1 from pg_constraint where conname = 'students_email_check') then
    alter table students
      add constraint students_email_check
      check (char_length(email) <= 254
             and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
      not valid;
  end if;
end $$;

-- 6. Unicidad del email sin distinguir mayusculas, admitiendo varios null. Sustituye a
--    la restriccion students_email_key. No hay indice unico sobre guardian_email: dos
--    hermanos comparten tutor.
create unique index if not exists students_email_lower_key on students (lower(email));
alter table students drop constraint if exists students_email_key;
