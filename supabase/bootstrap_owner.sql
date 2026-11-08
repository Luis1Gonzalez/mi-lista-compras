-- =====================================================================
-- bootstrap_owner · SE EJECUTA UNA SOLA VEZ, A MANO, EN EL SQL EDITOR
-- =====================================================================
-- Solo para un proyecto de Supabase nuevo (con todas las migraciones ya
-- aplicadas). En el proyecto actual ya se ejecutó: las casas nuevas se crean
-- ahora con las invitaciones de tipo «hogar».
-- No está en migrations/ a propósito: no debe volver a crearse nunca.
-- Requisito: haber creado antes tu usuario en Authentication → Users →
-- "Add user" → "Create new user" (marcando "Auto Confirm User").
--
-- Pasos (ver supabase/GUIA.md):
--   1. Ejecuta este archivo entero (crea la función).
--   2. Ejecuta:  select public.bootstrap_owner('tu@email.com', 'Luis');
--   3. Ejecuta:  drop function public.bootstrap_owner(text, text, text);

create or replace function public.bootstrap_owner(
  p_email        text,
  p_nombre       text,
  p_nombre_hogar text default 'Mi casa'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_h   uuid;
begin
  if exists (select 1 from public.households) then
    raise exception 'Ya existe un hogar: el bootstrap solo se ejecuta una vez';
  end if;

  select id into v_uid from auth.users where lower(email) = lower(btrim(p_email));
  if v_uid is null then
    raise exception 'No existe ningún usuario con ese email. Créalo antes en Authentication → Users';
  end if;

  insert into public.households (nombre)
  values (btrim(p_nombre_hogar))
  returning id into v_h;

  insert into public.members (user_id, household_id, nombre, color, rol)
  values (v_uid, v_h, btrim(p_nombre), 'rosa', 'owner');

  -- Primer owner = admin de plataforma (puede invitar a crear otras casas)
  insert into public.plataforma_admins (user_id) values (v_uid) on conflict do nothing;

  -- Categorías comunes iniciales. El trigger les da orden en esta casa (1..7)
  insert into public.categories (nombre)
  select t.nombre
    from unnest(array['frutas', 'verduras', 'despensa', 'bebidas', 'limpieza', 'higiene', 'general'])
         with ordinality as t(nombre, orden)
   order by t.orden;

  return v_h;
end;
$$;

-- Nadie salvo postgres (el SQL Editor) puede ejecutarla.
revoke execute on function public.bootstrap_owner(text, text, text) from public, anon, authenticated, service_role;
