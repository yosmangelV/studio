# Inventario de infraestructura

Qué hay desplegado, dónde, con qué plan y cuánto cuesta. La configuración real vive en los paneles de Vercel, Render y Supabase, por proyecto; `vercel.json` y `render.yaml` de la raíz no son la fuente de verdad. Este archivo es la foto que se revisa a mano.

Reglas de este documento (el repo es público):

- Solo nombres de variables, nunca valores.
- Los recursos se nombran por su rol ("proyecto de Supabase actual"), nunca por su ref, URL, dominio o cuenta.
- Lo que no se ve desde el repo se marca **a confirmar**, con el sitio exacto del panel donde mirarlo.
- "Propietario" es quien tiene las cuentas de Vercel, Render y Supabase y el repo. "Admin del panel" es quien usa el panel de boxing-gym en el día a día.

**Última revisión:** 2026-12-28. Decisión asociada: [ADR 0007](../decisions/0007-boxing-gym-production-and-development-environments.md).

## Resumen

| App | Componente | Dónde | Plan | Entornos hoy | Dominio | Coste/mes | Nivel | Revisado |
|---|---|---|---|---|---|---|---|---|
| boxing-gym | Front Angular (`projects/boxing-gym`) | Vercel, un proyecto | Hobby (a confirmar) | Production desde `main` y Preview por PR, probablemente con las mismas variables (a confirmar) | Subdominio de Vercel (a confirmar) | 0 USD | 1 Demo, pasando a 2 Beta | 2026-12-28 |
| boxing-gym | API FastAPI (`apps/boxing-gym-api`) | Render, un servicio web Docker | Free (se duerme) | Solo producción | Subdominio de Render | 0 USD | 1 Demo, pasando a 2 Beta | 2026-12-28 |
| boxing-gym | Base de datos y Auth | Supabase, **un solo proyecto** | Free | **Ninguna separación**: el desarrollo local usa la base de producción | Subdominio de Supabase | 0 USD | 1 Demo, pasando a 2 Beta | 2026-12-28 |
| announcement | API NestJS (`apps/announcement-api`) | Render, mismo workspace y mismo `render.yaml` que boxing-gym-api | Free (se duerme) | Solo producción | Subdominio de Render | 0 USD | 1 Demo (a confirmar) | 2026-12-28 |
| announcement | Front (`projects/announcement-web`) | A confirmar (Vercel > lista de proyectos) | A confirmar | A confirmar | A confirmar | A confirmar | 1 Demo (a confirmar) | 2026-12-28 |
| announcement | Base de datos MongoDB | A confirmar (proveedor detrás de `MONGODB_URI`) | A confirmar | A confirmar | No aplica | A confirmar | 1 Demo (a confirmar) | 2026-12-28 |

Las dos APIs comparten las 750 horas gratuitas al mes del workspace de Render: si una se mantiene despierta todo el mes, la otra se queda casi sin horas.

## boxing-gym en detalle

### Estado actual (2026-12-28)

**Supabase.** Hay un único proyecto. El `.env` local de la API y el del front apuntan a ese mismo proyecto, y `SUPABASE_DB_URL` (la conexión que usa `scripts/dump_schema.sh` para leer el esquema desplegado) también. Consecuencia: todo lo que se ha probado en local se ha escrito en la base de producción. Antes de cargar alumnos reales hay que dar por hecho que producción contiene datos de prueba.

**Render.** `render.yaml` define `boxing-gym-api` (Docker, plan free, `healthCheckPath: /health`) y `announcement-api` en el mismo Blueprint. El servicio gratuito se duerme tras 15 minutos sin tráfico y tarda alrededor de un minuto en despertar. `/health` no consulta la base de datos.

**Vercel.** La integración con GitHub crea un despliegue de Production desde `main` (último: 2026-12-28) y un despliegue de Preview por cada PR. `scripts/set-env.js` escribe `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `API_URL` en el bundle **en tiempo de build**: cambiar una variable no afecta a los despliegues ya hechos hasta que se redespliega.

### Variables de entorno (solo nombres)

| Componente | Variable | Hoy (local) | Objetivo producción | Objetivo desarrollo |
|---|---|---|---|---|
| API (`apps/boxing-gym-api/.env`, panel de Render) | `APP_NAME` | Sí | Render | Local |
| | `DEBUG` | Sí | Render, desactivado | Local |
| | `SUPABASE_URL` | Proyecto actual | Proyecto actual (prod) | Proyecto de desarrollo |
| | `SUPABASE_SERVICE_ROLE_KEY` | Proyecto actual | Proyecto actual (prod), solo en Render | Proyecto de desarrollo |
| | `SUPABASE_JWKS_URL` | Proyecto actual | Proyecto actual (prod) | Proyecto de desarrollo |
| | `CORS_ORIGINS` | `localhost:4301` | Solo el dominio de Production de Vercel | `localhost:4301` (y la URL de una preview concreta cuando haga falta) |
| | `SUPABASE_DB_URL` | Proyecto actual (prod) | Fuera del `.env`: gestor de contraseñas, se pasa al ejecutar | Opcional, del proyecto de desarrollo |
| Front (`projects/boxing-gym/.env`, panel de Vercel) | `SUPABASE_URL` | Proyecto actual | Vercel, entorno Production | Local y Vercel, entorno Preview |
| | `SUPABASE_ANON_KEY` | Proyecto actual | Vercel, entorno Production | Local y Vercel, entorno Preview |
| | `API_URL` | `localhost:8000` | Vercel, entorno Production: API de Render prod | Local: `localhost:8000`; Preview: API de desarrollo si existe |

Cualquier variable de los `.env` locales que no aparezca en esta tabla sobra: se borra (en particular, el front nunca lleva claves de servidor).

### Riesgos abiertos

1. **Desarrollo contra producción.** Cualquier prueba local, test manual o agente con el `.env` local escribe en la base con datos de menores.
2. **Previews con variables de producción (a confirmar).** Si las variables de Vercel están marcadas para Production y Preview a la vez, cada PR despliega código no revisado que inicia sesión contra el Auth de producción. Las llamadas a la API de producción probablemente fallen por CORS (solo admite orígenes exactos), pero el login con credenciales reales sí funcionaría. El repo es público.
3. **Sin copias de seguridad.** El plan Free de Supabase no incluye copias automáticas.
4. **Pausa por inactividad.** Un proyecto Free de Supabase se pausa tras una semana sin actividad; el ping de `/health` no cuenta como actividad porque no toca la base.
5. **API que se duerme.** El primer uso del panel tras 15 minutos tarda alrededor de un minuto; Render desaconseja el plan Free para producción.
6. **Blueprint de Render (a confirmar).** Si los servicios siguen vinculados a `render.yaml` como Blueprint, una sincronización podría devolver el plan a `free`.
7. **Vercel Hobby es para uso personal o no comercial** según sus términos. Un panel que usa un negocio para su gestión puede no encajar. Decisión pendiente del propietario (ver ADR 0007).

## Nivel de madurez de boxing-gym

**Nivel actual: 1 Demo.** El panel tiene autenticación y está desplegado con URL, pero comparte base entre desarrollo y producción, no tiene copias ni monitorización, y la API se duerme.

**Siguiente: 2 Beta, obligatorio antes de cargar alumnos reales**, porque hay datos personales de menores.

| Requisito del nivel 2 | Estado | Dónde se resuelve |
|---|---|---|
| Desarrollo y producción separados | Falta | Pasos 1 a 9 |
| Base de producción con copias | Falta | Paso 12 (copia manual); Supabase Pro más adelante |
| Autenticación | Hecho (Supabase Auth, permisos en `app_metadata`) | Paso 10 revisa el registro abierto |
| Errores monitorizados | Falta | Paso 14 (uptime) esta semana; Sentry después |
| Privacidad y RGPD | Falta | Sección RGPD |
| API que no se duerme | Falta | Paso 11 |

Esta semana se cubre el mínimo de cada fila salvo la monitorización de errores de aplicación, que necesita código (tarea aparte). Hasta entonces los errores se ven en Render > servicio > Logs.

## Costes

Precios en USD sin impuestos, consultados el 2026-12-28 en las webs oficiales.

| Partida | Opción | Coste/mes | Fuente |
|---|---|---|---|
| API prod | Render Free | 0 | [render.com/docs/free](https://render.com/docs/free): se duerme tras 15 min, arranque de alrededor de un minuto, 750 h por workspace, "Do not use them for production applications" |
| API prod | Render instancia de pago más pequeña (512 MB, menos de 1 CPU) | 7 | [render.com/pricing](https://render.com/pricing) |
| Workspace Render | Hobby | 0 | [render.com/pricing](https://render.com/pricing) |
| Base de datos | Supabase Free (por proyecto, máximo 2 activos, 500 MB, sin copias, pausa tras 1 semana) | 0 | [supabase.com/pricing](https://supabase.com/pricing) |
| Base de datos | Supabase Pro (copias diarias 7 días, sin pausa, 8 GB; cada proyecto extra en la organización desde 10) | 25 | [supabase.com/pricing](https://supabase.com/pricing) |
| Front | Vercel Hobby (uso personal o no comercial) | 0 | [vercel.com/pricing](https://vercel.com/pricing), [vercel.com/legal/terms](https://vercel.com/legal/terms) sección 4 |
| Front | Vercel Pro | 20 | [vercel.com/pricing](https://vercel.com/pricing) |
| Front (alternativa) | Render Static Site | 0 (cuenta contra el ancho de banda del workspace) | [render.com/docs/static-sites](https://render.com/docs/static-sites) |
| Uptime | UptimeRobot Free (50 monitores, cada 5 min, alertas por email, uso comercial permitido) | 0 | [uptimerobot.com/pricing](https://uptimerobot.com/pricing/) |
| Errores | Sentry Developer (1 usuario, 5.000 errores) | 0 | [sentry.io/pricing](https://sentry.io/pricing/) |

**Coste de boxing-gym esta semana:** 7 USD/mes (solo la API de producción sin dormir). **Siguiente escalón recomendado:** Supabase Pro para producción (+25 USD/mes) cuando el panel sea la herramienta de trabajo del gimnasio, y resolver Vercel Hobby (+20 USD/mes o mover el front).

**Servidor propio (VPS con Coolify):** descartado por ahora. Con una sola API pequeña, el ahorro frente a 7 USD/mes no compensa parches, firewall, certificados y copias que habría que mantener a mano, ni la superficie de ataque extra con datos de menores.

## Copias y recuperación (producción)

| Qué | Cada cuánto | Cómo | Dónde se guarda |
|---|---|---|---|
| Esquema `public` con datos (`students`, `payments`, `gym_profile`, `gym_classes`) | Antes de la primera importación, después de cada importación grande y al menos cada domingo | `pg_dump` en formato custom (paso 12) | Imagen de disco cifrada fuera del repo y una segunda copia en un disco externo. **Nunca en el repo ni en una carpeta sincronizada sin cifrar** |
| Usuarios de Auth (`auth.users`) | Con cada copia de `public` | `pg_dump` aparte de la tabla `auth.users` (paso 12). Conserva los `id`, así que al restaurar se mantienen los vínculos `students.auth_user_id`; recrear una cuenta a mano le da otro `id` y deja el vínculo roto. Contiene hashes de contraseñas: mismo trato que la copia con datos | Junto a la copia de `public` |
| Esquema sin datos | Con cada migración | `migrations/` y `schema/public.sql` en el repo | Repo |

Retención: las 4 últimas semanales y la última de cada mes; borrar las demás (minimización). Restaurar: en una base Postgres local desechable para comprobar que el archivo sirve, y en producción solo si se ha perdido información. Restaurar `auth.users` antes que `public`, para que cada `students.auth_user_id` apunte a una cuenta que existe; en la prueba mensual (paso 18), comprobar que todos los `auth_user_id` no nulos de la copia de `public` aparecen en la de `auth.users`. **Nunca se restaura una copia con datos reales en el proyecto de desarrollo.**

Con Supabase Pro, las copias diarias de 7 días sustituyen a la manual de cada domingo; la copia antes de cada importación se mantiene.

## Observabilidad

| Nivel | Qué | Estado |
|---|---|---|
| 2 | Uptime de la API (`/health`) y del front, alerta por email | Esta semana (paso 14) |
| 2 | Errores de aplicación en la API y el front | Después: Sentry, sin enviar datos personales (tarea con backend-dev y security-auditor) |
| 2 | Alerta de deploy fallido | Render y Vercel envían email al propietario por defecto (a confirmar en Render > Workspace Settings > Notifications) |
| 3 | Alertas de latencia y uso, CI/CD con tests obligatorios | Fuera de alcance |

## Dominios

Esta semana no hace falta dominio: el admin del panel usa la URL de Production de Vercel. Cuando haya dominio propio (nivel 3, o antes si el gimnasio quiere su URL), la organización será `app.` para el panel, `api.` para la API de producción y `api-dev.` para la de desarrollo, y `CORS_ORIGINS` de producción pasa a ser solo `app.`.

## RGPD: qué falta (no es asesoría legal)

Con datos de menores esto bloquea el uso real tanto como la técnica. Hay que resolverlo con el responsable del tratamiento (el gimnasio) y, si hace falta, con asesoría:

- **Registro de actividades de tratamiento** del gimnasio que incluya el panel (qué datos, finalidad, plazos, encargados).
- **Información a alumnos y tutores** sobre el tratamiento, y **consentimiento del tutor** para los menores que lo requieran por edad.
- **Contrato de encargado del tratamiento** entre el gimnasio y quien opera el panel, y aceptación de los DPA de Supabase, Render y Vercel.
- **Región de los datos y transferencias internacionales**: comprobar la región del proyecto de Supabase y del servicio de Render.
- **Plazo de conservación** de alumnos dados de baja y de pagos, y procedimiento para atender derechos (acceso, rectificación, supresión).
- **Procedimiento ante brechas** (quién avisa, a quién y en qué plazo).

## Pendiente de confirmar por el propietario

| Dato | Dónde mirarlo |
|---|---|
| Plan de Vercel del proyecto boxing-gym | Vercel > equipo > Settings > Billing |
| Variables y entornos marcados (Production, Preview, Development) | Vercel > boxing-gym > Settings > Environment Variables |
| Protección de previews | Vercel > boxing-gym > Settings > Deployment Protection |
| Protección de PRs desde forks | Vercel > boxing-gym > Settings > Git |
| Dominio de Production | Vercel > boxing-gym > Settings > Domains |
| Si los servicios siguen vinculados al Blueprint | Render > Blueprints |
| Variables y `CORS_ORIGINS` de producción | Render > boxing-gym-api > Environment |
| Región del servicio de Render | Render > boxing-gym-api > Settings |
| Región y versión de Postgres del proyecto actual | Supabase > proyecto > Project Settings > General y Infrastructure |
| Otros proyectos Free activos en la cuenta (límite de 2) | Supabase > Dashboard > lista de proyectos |
| Si el registro abierto de usuarios está desactivado | Supabase > Authentication > Sign In / Providers |
| Usuarios de Auth existentes en producción (cuentas de prueba) | Supabase > Authentication > Users |
| Front y base de datos de announcement | Vercel > lista de proyectos; proveedor de `MONGODB_URI` |

## Pasos para el propietario

Nadie más que el propietario toca paneles, cuentas o variables. Copia los valores de un panel a otro sin pasar por el chat ni por el repo.

### Esta semana, antes de cargar alumnos reales

**Proyecto de desarrollo**

1. Supabase > Dashboard > **New organization**, plan Free, con un nombre genérico de desarrollo. Va en una organización aparte para que, si producción pasa a Pro, el proyecto de desarrollo no cueste 10 USD/mes extra.
2. En esa organización, **New project**: misma región que producción, contraseña de base de datos generada y guardada en el gestor de contraseñas.
3. En el proyecto nuevo, **SQL Editor > New query**: pega y ejecuta en orden `apps/boxing-gym-api/migrations/001` a `004` (y las que se añadan después, siempre primero en desarrollo). La `003` carga el perfil público del gimnasio, que no son datos personales.
4. Comprueba que el esquema coincide con producción: en la carpeta `apps/boxing-gym-api`, ejecuta `SUPABASE_DB_URL='<Session pooler del proyecto de desarrollo>' ./scripts/dump_schema.sh` (la URL está en el botón **Connect** de la barra superior > Session pooler), luego `git diff schema/public.sql`. La única diferencia esperada es el orden de columnas de `students`: en desarrollo `birth_date` va antes de `enrollment_date` y `weight` después de `is_active` (así las crea la `001`), y en producción las dos van después de `updated_at` (se añadieron más tarde). Mismas columnas con los mismos tipos en otro orden es correcto; cualquier otra línea distinta (una columna, restricción, índice, política o función que falta o cambia) es una divergencia y hay que avisar antes de seguir. Deja el archivo como estaba con `git checkout -- schema/public.sql`.
5. En desarrollo, **Authentication > Sign In / Providers**: desactiva el registro abierto de usuarios. **Authentication > URL Configuration**: Site URL `http://localhost:4301`.
6. En desarrollo, **Authentication > Users > Add user > Create new user** con un email de pruebas y "Auto Confirm User"; dale el permiso `admin` en `app_metadata` con el mismo procedimiento manual con que se creó la cuenta admin actual. Solo datos inventados en este proyecto, siempre.

**`.env` locales**

7. `apps/boxing-gym-api/.env`: cambia `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y `SUPABASE_JWKS_URL` a los del proyecto de desarrollo (**Project Settings > API Keys** y la URL del proyecto; JWKS es la URL del proyecto con `/auth/v1/.well-known/jwks.json`). Deja `CORS_ORIGINS` en `localhost:4301`. **Borra `SUPABASE_DB_URL`** y guarda la de producción en el gestor de contraseñas: el script ya la acepta como variable al ejecutarlo. Borra cualquier otra variable que no esté en la tabla de variables, o pásala a la cuenta de pruebas del paso 6 si es una credencial de pruebas.
8. `projects/boxing-gym/.env`: cambia `SUPABASE_URL` y `SUPABASE_ANON_KEY` a los de desarrollo, deja `API_URL` en `localhost:8000` y **borra cualquier clave de servidor** (el front solo necesita las tres variables de la tabla). Arranca API y front en local y comprueba que inicias sesión con la cuenta de pruebas y que la lista de alumnos está vacía.

**Vercel**

9. Vercel > boxing-gym > **Settings > Environment Variables**. Para `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `API_URL`: edita la existente para que quede marcada **solo en Production** (valores de producción) y crea otra con el mismo nombre marcada **solo en Preview** con los valores de desarrollo; en `API_URL` de Preview pon la API de desarrollo si la creas (paso 17) o `http://localhost:8000` mientras tanto (las previews cargarán, pero sin datos). Después:
   - **Settings > Deployment Protection**: activa Vercel Authentication para las previews.
   - **Settings > Git**: comprueba que la protección de PRs desde forks está activada (el repo es público).
   - **Deployments**: en el último de Production, menú **...** > **Redeploy**, porque las variables se incrustan en el build.

**Producción**

10. Supabase, proyecto actual > **Authentication > Sign In / Providers**: el registro abierto de usuarios debe estar desactivado (las cuentas las crea el admin). **Authentication > URL Configuration**: Site URL igual al dominio de Production de Vercel. Las cuentas de prueba de **Authentication > Users** se borran en el paso 13, después de sus fichas.
11. Render > Workspace Settings > **Billing**: añade método de pago. Render > Blueprints: si `boxing-gym-api` aparece vinculado, avisa antes de seguir (hay que cambiar `plan` en `render.yaml` con un PR o desvincularlo, si no una sincronización lo devuelve a free). Luego Render > boxing-gym-api > **Settings > Instance Type** > la de 7 USD/mes (512 MB) > Save. En **Environment**, comprueba que `CORS_ORIGINS` contiene solo el dominio de Production de Vercel y que `DEBUG` no está activado.
12. Primera copia de producción, antes de tocar datos. Crea en macOS una imagen cifrada: Utilidad de Discos > Archivo > Nueva imagen > Imagen en blanco, Cifrado AES de 256 bits, guardada fuera del repo y fuera de carpetas sincronizadas sin cifrar. Ábrela y ejecuta, con un `pg_dump` de la misma versión mayor que el Postgres del proyecto o superior:
    ```sh
    read -rs PROD_DB_URL   # pega la Session pooler URI de producción desde el gestor de contraseñas
    STAMP=$(date +%Y-%m-%d-%H%M%S)   # fecha y hora: dos copias del mismo día no se pisan
    DIR="/Volumes/<imagen cifrada>"
    [ -e "$DIR/boxing-gym-prod-$STAMP.dump" ] && echo "Ya existe, no sigas" || {
      pg_dump "$PROD_DB_URL" --format=custom --no-owner --no-privileges --schema=public \
        --file="$DIR/boxing-gym-prod-$STAMP.dump"
      pg_dump "$PROD_DB_URL" --format=custom --no-owner --no-privileges --data-only --table=auth.users \
        --file="$DIR/boxing-gym-prod-auth-$STAMP.dump"
    }
    unset PROD_DB_URL
    ```
    Comprueba que los dos archivos existen y pesan más de 0 bytes, y expulsa la imagen. No borres ni renombres copias anteriores salvo por la retención de arriba.
13. Limpia los datos de prueba de producción, en este orden: Supabase, proyecto actual > **Table Editor** > `payments` y luego `students`, borra las filas inventadas (así ninguna ficha sigue apuntando con `auth_user_id` a una cuenta de prueba). Después, **Authentication > Users**: borra las cuentas de prueba o de auditoría que no sean del staff real. Si al borrar una cuenta Supabase da un error de clave foránea, queda una ficha que la usa: búscala en `students` por `auth_user_id` y bórrala o vacía ese campo antes. No toques `gym_profile` ni `gym_classes` salvo que también tengan datos de prueba.
14. UptimeRobot > crea cuenta Free > **New monitor** > HTTP(s): uno para `/health` de la API de producción y otro para la URL de Production del front, intervalo de 5 minutos, alerta a tu email.
15. Antes de cargar ningún dato real (importación o alta desde el panel), confirma con el gimnasio los puntos de la sección RGPD que bloquean: información a alumnos y tutores, consentimiento del tutor y contrato de encargado. Si alguno no está resuelto, para aquí.
16. Ejecuta en producción las migraciones nuevas de los PRs de esta semana, solo después de probarlas en desarrollo y de la copia del paso 12. Crea la cuenta admin del dueño del gimnasio (Authentication > Users > Add user, más el permiso `admin` por el mismo procedimiento manual). Importa el CSV de alumnos siguiendo la sección *Importación inicial desde CSV* de `apps/boxing-gym-api/specs/students.md` (plantilla, requisitos previos, pasos y errores habituales; llega con el PR de la plantilla CSV) y haz otra copia (paso 12) justo después.

### Después

17. API de desarrollo: Render > **New > Web Service** desde este repo, Root Directory `apps/boxing-gym-api`, Docker, instancia Free, variables del proyecto de desarrollo y `CORS_ORIGINS` con `localhost:4301`. Pon su URL en `API_URL` del entorno Preview de Vercel y redespliega una preview. Antes de probarla, añade la URL exacta de esa preview a `CORS_ORIGINS` de la API de desarrollo (separada por coma de `localhost:4301`): la API solo acepta orígenes de la lista exacta y cada preview tiene su propia URL, así que hay que repetirlo con cada preview que se quiera probar. Si se quiere que cualquier preview funcione sin añadir su URL a mano, hace falta una regex de CORS solo en desarrollo: es un cambio de código y de superficie de ataque, a revisar con el security-auditor.
18. Copia de producción cada domingo (paso 12) y una prueba de restauración al mes en un Postgres local desechable (por ejemplo un contenedor que se borra después), nunca en el proyecto de desarrollo.
19. Supabase Pro para producción (25 USD/mes) en cuanto el panel sea la herramienta de trabajo del gimnasio: copias diarias de 7 días y sin pausa por inactividad. Mientras siga en Free, si el panel no se usa en una semana el proyecto se pausa y se restaura desde el Dashboard con un botón.
20. Decidir el front: Vercel Pro (20 USD/mes) o mover a Render Static Site (gratis), por la restricción de uso no comercial de Hobby. Registrar la decisión en un ADR.
21. Monitorización de errores con Sentry en API y front, sin enviar datos personales (tarea con backend-dev, frontend-dev y security-auditor).
22. Completar la documentación RGPD restante (registro de tratamiento, plazos de conservación, procedimiento de brechas) y confirmar las regiones de Supabase y Render.
23. Confirmar la fila de announcement (front, MongoDB, plan) y actualizar este inventario.
