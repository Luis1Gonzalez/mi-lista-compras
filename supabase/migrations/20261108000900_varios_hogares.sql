-- =====================================================================
-- 09 · Varios hogares: invitaciones para crear una casa nueva + 8 colores
-- =====================================================================
-- · Solo un "admin de plataforma" (Luis) puede generar invitaciones de tipo
--   'hogar'. Quien se registra con una crea su propio hogar y es su owner.
-- · Cada hogar pasa de 5 a 8 personas como máximo (8 colores).

-- ---------------------------------------------------------------------
-- Admins de plataforma: pueden invitar a crear hogares nuevos
-- ---------------------------------------------------------------------
create table if not exists public.plataforma_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.plataforma_admins enable row level security;
revoke all on public.plataforma_admins from anon, authenticated;

-- El primer owner (el del bootstrap) es el admin de plataforma
insert into public.plataforma_admins (user_id)
select m.user_id
  from public.members m
 where m.rol = 'owner'
 order by m.created_at
 limit 1
on conflict do nothing;

create or replace function public.es_admin_plataforma()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.plataforma_admins where user_id = auth.uid())
$$;

-- ---------------------------------------------------------------------
-- 8 colores
-- ---------------------------------------------------------------------
alter table public.members drop constraint if exists members_color_check;
alter table public.members add constraint members_color_check
  check (color in ('rosa', 'menta', 'lavanda', 'amarillo', 'celeste', 'melocoton', 'lima', 'pizarra'));

create or replace function public.alta_miembro(p_user_id uuid, p_household_id uuid, p_nombre text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_color text;
begin
  perform 1 from public.households where id = p_household_id for update;
  if not found then
    raise exception 'Hogar no encontrado' using errcode = 'P0002';
  end if;

  select c.nombre into v_color
    from (values (1, 'rosa'), (2, 'menta'), (3, 'lavanda'), (4, 'amarillo'),
                 (5, 'celeste'), (6, 'melocoton'), (7, 'lima'), (8, 'pizarra')) as c(orden, nombre)
   where not exists (
     select 1 from public.members m where m.household_id = p_household_id and m.color = c.nombre
   )
   order by c.orden
   limit 1;

  if v_color is null then
    raise exception 'El hogar ya está completo' using errcode = '22023';
  end if;

  insert into public.members (user_id, household_id, nombre, color, rol)
  values (p_user_id, p_household_id, btrim(p_nombre), v_color, 'miembro');

  return jsonb_build_object('color', v_color);
end;
$$;

-- ---------------------------------------------------------------------
-- Tipo de invitación
-- household_id de una invitación 'hogar' es el de quien la creó (solo
-- informativo): el hogar nuevo lo crea alta_hogar al registrarse.
-- ---------------------------------------------------------------------
alter table public.invitaciones
  add column if not exists tipo text not null default 'miembro' check (tipo in ('miembro', 'hogar'));

grant select (tipo) on public.invitaciones to authenticated;
grant select (tipo) on public.invitaciones to service_role;

drop function if exists public.crear_invitacion();

create or replace function public.crear_invitacion(p_tipo text default 'miembro')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h     uuid := privado.requiere_owner();
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_id    uuid;
  v_exp   timestamptz;
begin
  if p_tipo not in ('miembro', 'hogar') then
    raise exception 'Tipo de invitación no válido' using errcode = '22023';
  end if;

  if p_tipo = 'hogar' and not public.es_admin_plataforma() then
    raise exception 'No puedes invitar a crear casas nuevas' using errcode = '42501';
  end if;

  -- 8 colores = 8 personas por hogar como máximo
  if p_tipo = 'miembro' and (select count(*) from public.members where household_id = v_h) >= 8 then
    raise exception 'El hogar ya está completo (máximo 8 personas)' using errcode = '22023';
  end if;

  insert into public.invitaciones (household_id, token_hash, creada_por, expira_at, tipo)
  values (v_h, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), auth.uid(), now() + interval '48 hours', p_tipo)
  returning id, expira_at into v_id, v_exp;

  return jsonb_build_object('id', v_id, 'token', v_token, 'expira_at', v_exp, 'tipo', p_tipo);
end;
$$;

-- ---------------------------------------------------------------------
-- alta_hogar: SOLO service_role (la llama la Edge Function con una
-- invitación de tipo 'hogar'). Crea el hogar, sus categorías iniciales y
-- al usuario como owner.
-- ---------------------------------------------------------------------
create or replace function public.alta_hogar(p_user_id uuid, p_nombre text, p_nombre_hogar text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h uuid;
begin
  if exists (select 1 from public.members where user_id = p_user_id) then
    raise exception 'Este usuario ya pertenece a un hogar' using errcode = '22023';
  end if;

  insert into public.households (nombre)
  values (coalesce(nullif(btrim(p_nombre_hogar), ''), 'Casa de ' || btrim(p_nombre)))
  returning id into v_h;

  insert into public.members (user_id, household_id, nombre, color, rol)
  values (p_user_id, v_h, btrim(p_nombre), 'rosa', 'owner');

  insert into public.categories (household_id, nombre, orden)
  select v_h, t.nombre, t.orden
    from unnest(array['frutas', 'verduras', 'despensa', 'bebidas', 'limpieza', 'higiene', 'general'])
         with ordinality as t(nombre, orden);

  return v_h;
end;
$$;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------
revoke execute on function public.es_admin_plataforma() from public, anon;
revoke execute on function public.crear_invitacion(text) from public, anon;
revoke execute on function public.alta_miembro(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.alta_hogar(uuid, text, text) from public, anon, authenticated;

grant execute on function public.es_admin_plataforma() to authenticated;
grant execute on function public.crear_invitacion(text) to authenticated;
grant execute on function public.alta_miembro(uuid, uuid, text) to service_role;
grant execute on function public.alta_hogar(uuid, text, text) to service_role;
