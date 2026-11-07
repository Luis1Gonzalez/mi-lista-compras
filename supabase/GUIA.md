# Guía: montar la base de datos en Supabase

Tiempo estimado: 15 minutos. Todo se hace desde el panel web de Supabase.

## 1. Crear el proyecto

1. Entra en <https://supabase.com/dashboard> → **New project**.
2. Nombre: `mi-lista-compras`. Región: **West EU (Ireland)** o **Central EU (Frankfurt)**.
3. Genera una contraseña de base de datos fuerte y guárdala en tu gestor de contraseñas.
4. Espera a que termine de aprovisionarse (1–2 min).

## 2. Configurar Auth (antes de nada)

**Authentication → Sign In / Providers → Email**
- **Allow new users to sign up**: **OFF** ← importante: las altas solo entran por la Edge Function.
- **Confirm email**: puede quedarse en ON (la Edge Function crea los usuarios ya confirmados).

**Authentication → Policies / Passwords** (según versión del panel, también en *Providers → Email*)
- **Minimum password length**: `10`.

**Authentication → URL Configuration**
- **Site URL**: de momento `http://localhost:5173` (en la fase 10 se cambia al dominio de Netlify).
- **Redirect URLs**: añade `http://localhost:5173/**`.

## 3. Crear tu usuario (owner)

**Authentication → Users → Add user → Create new user**
- Email y contraseña (mínimo 10 caracteres).
- Marca **Auto Confirm User**.

## 4. Ejecutar las migraciones

Ve a **SQL Editor → New query**. Abre cada archivo de `supabase/migrations/` en VS Code, copia **todo** su contenido, pégalo y pulsa **Run**. **En este orden** y de uno en uno:

| # | Archivo | Qué hace |
|---|---|---|
| 1 | `20261107000100_esquema.sql` | Extensiones, tablas, constraints, RLS activado |
| 2 | `20261107000200_funciones_base_y_triggers.sql` | `mi_household()`, `es_owner()` y triggers de autoría |
| 3 | `20261107000300_rls_y_permisos.sql` | Permisos por columna y políticas RLS |
| 4 | `20261107000400_rpc.sql` | Todas las funciones RPC y sus permisos |
| 5 | `20261107000500_storage.sql` | Bucket `productos` y sus políticas |
| 6 | `20261107000600_realtime_y_cron.sql` | Realtime y la tarea de pg_cron |

Cada uno debe terminar con *Success. No rows returned* (el 6 devuelve una fila con el id del job; también está bien).

> Si el 6 falla en `create extension pg_cron`, actívala a mano en **Database → Extensions → pg_cron → Enable** y vuelve a ejecutar el archivo.
>
> Si algún archivo falla a medias, **no sigas**: copia el error y pásamelo.

## 5. Bootstrap: crear el hogar y hacerte owner

En el SQL Editor, tres consultas separadas:

1. Pega y ejecuta todo el contenido de `supabase/bootstrap_owner.sql`.
2. Ejecuta (con **tu** email, el del paso 3):
   ```sql
   select public.bootstrap_owner('tu@email.com', 'Luis');
   ```
   Devuelve el id del hogar. Si quieres otro nombre de hogar: `select public.bootstrap_owner('tu@email.com', 'Luis', 'Casa González');`
3. Borra la función para que no vuelva a usarse:
   ```sql
   drop function public.bootstrap_owner(text, text, text);
   ```

## 6. Comprobar

```sql
select * from public.households;
select user_id, nombre, color, rol from public.members;
select nombre, orden from public.categories order by orden;
select jobname, schedule from cron.job;
```

Deberías ver tu hogar, a ti como `owner` color `rosa`, las 7 categorías en orden (frutas → general) y el job `finalizar-compras-caducadas` cada 15 min.

También:
- **Storage**: aparece el bucket `productos` con el candado (privado).
- **Database → Publications → supabase_realtime**: incluye `list_items`, `products`, `sugerencias` y `households`.

## 7. Claves para el frontend

**Project Settings → API** (o *Data API* / *API Keys* según versión):
- Copia la **Project URL** y la clave **anon / publishable**.
- En la raíz del proyecto, copia `.env.example` como `.env.local` y pega ambos valores.
- La clave **service_role / secret** NO va aquí: solo se usará como secret de la Edge Function (fase 3).

## 8. Security Advisor

**Advisors → Security Advisor**. Es posible que aparezcan avisos del tipo *"Function is executable by authenticated and uses SECURITY DEFINER"* para las RPC. Son **intencionados**: el diseño del proyecto pide RPCs `security definer` que validan hogar y rol por dentro. Los revisaremos uno a uno en la fase 10. Cualquier otro aviso, pásamelo.

## 9. Edge Function `aceptar-invitacion` (fase 3)

Desde la terminal de VS Code, en la raíz del proyecto (`<ref>` es el id del proyecto, lo que va entre `https://` y `.supabase.co`):

```bash
# Una sola vez: abre el navegador para autorizar la CLI
npx supabase login

# Orígenes desde los que se puede llamar (en la fase 10 se añade el de Netlify, separado por coma)
npx supabase secrets set ALLOWED_ORIGINS=http://localhost:5173 --project-ref <ref>

# Desplegar. --no-verify-jwt porque quien se registra todavía no tiene sesión
npx supabase functions deploy aceptar-invitacion --no-verify-jwt --project-ref <ref>
```

- `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` los inyecta Supabase solo; **no hay que pegar la service_role en ningún sitio**.
- Si tu proyecto tuviera desactivadas las claves *legacy*, crea un secret `SERVICE_ROLE_KEY` con la clave `sb_secret_...`.
- Logs: **Edge Functions → aceptar-invitacion → Logs**.

---

### Si hay que empezar de cero

Si algo sale mal y quieres resetear (borra TODOS los datos):

```sql
select cron.unschedule('finalizar-compras-caducadas');
alter publication supabase_realtime drop table public.list_items, public.products, public.sugerencias, public.households;
drop schema privado cascade;
drop table public.invitaciones, public.sugerencias, public.list_items, public.products, public.categories, public.members, public.households cascade;
drop function if exists public.normalizar, public.mi_household, public.es_owner, public.ping, public.agregar_item,
  public.crear_producto_provisional, public.marcar_cogido, public.finalizar_compra, public.aprobar_producto,
  public.descartar_provisional, public.aprobar_sugerencia, public.rechazar_sugerencia, public.crear_invitacion,
  public.revocar_invitacion, public.expulsar_miembro, public.reordenar_categorias, public.alta_miembro, public.bootstrap_owner;
drop policy if exists productos_select on storage.objects;
drop policy if exists productos_insert on storage.objects;
drop policy if exists productos_update_owner on storage.objects;
drop policy if exists productos_delete on storage.objects;
```
(El bucket se vacía y borra desde la pestaña Storage.)
