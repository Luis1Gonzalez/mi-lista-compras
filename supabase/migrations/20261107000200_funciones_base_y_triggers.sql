-- =====================================================================
-- 02 · Helpers de pertenencia/rol y triggers de autoría
-- =====================================================================

-- ---------------------------------------------------------------------
-- Helpers públicos (los usan las políticas RLS, así que authenticated
-- necesita poder ejecutarlos).
-- ---------------------------------------------------------------------
create or replace function public.mi_household()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.household_id from public.members m where m.user_id = auth.uid()
$$;

create or replace function public.es_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select m.rol = 'owner' from public.members m where m.user_id = auth.uid()),
    false
  )
$$;

-- ---------------------------------------------------------------------
-- Helpers internos (esquema privado, no accesibles desde la API)
-- ---------------------------------------------------------------------
create or replace function privado.requiere_miembro()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_h uuid := public.mi_household();
begin
  if v_h is null then
    raise exception 'No perteneces a ningún hogar' using errcode = '42501';
  end if;
  return v_h;
end;
$$;

create or replace function privado.requiere_owner()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_h uuid := privado.requiere_miembro();
begin
  if not public.es_owner() then
    raise exception 'Solo el owner puede hacer esto' using errcode = '42501';
  end if;
  return v_h;
end;
$$;

-- ¿La ruta de Storage pertenece al hogar y a la carpeta indicada?
create or replace function privado.ruta_en(p_path text, p_household uuid, p_carpeta text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_path is not null
     and split_part(p_path, '/', 1) = p_household::text
     and split_part(p_path, '/', 2) = p_carpeta
     and p_path !~ '\.\.'
$$;

-- ---------------------------------------------------------------------
-- Triggers: household_id, autoría y fechas nunca vienen del cliente.
-- Si auth.uid() es null (SQL Editor, cron, service_role) se respetan los
-- valores recibidos: esos contextos ya son de confianza.
-- ---------------------------------------------------------------------

-- categories
create or replace function privado.tg_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.household_id := public.mi_household();
    end if;
  else
    new.household_id := old.household_id;
  end if;
  return new;
end;
$$;

create trigger categories_autoria
  before insert or update on public.categories
  for each row execute function privado.tg_categories();

-- products
create or replace function privado.tg_products()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    if auth.uid() is not null then
      new.household_id := public.mi_household();
      new.creado_por   := auth.uid();
      if not public.es_owner() then
        new.estado := 'provisional';
      end if;
    end if;
  else
    new.household_id := old.household_id;
    new.creado_por   := old.creado_por;
    new.created_at   := old.created_at;
    new.updated_at   := now();
  end if;
  return new;
end;
$$;

create trigger products_autoria
  before insert or update on public.products
  for each row execute function privado.tg_products();

-- list_items: además, al marcar el primer cogido arranca la compra.
create or replace function privado.tg_list_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.cogido     := false;
    new.cogido_por := null;
    new.cogido_at  := null;
    if auth.uid() is not null then
      new.household_id := public.mi_household();
      new.anadido_por  := auth.uid();
    end if;
    return new;
  end if;

  -- UPDATE
  new.household_id := old.household_id;
  new.product_id   := old.product_id;
  new.anadido_por  := old.anadido_por;
  new.created_at   := old.created_at;

  if new.cogido is distinct from old.cogido then
    if new.cogido then
      new.cogido_por := auth.uid();
      new.cogido_at  := now();

      update public.households
         set compra_iniciada_at  = now(),
             compra_iniciada_por = auth.uid()
       where id = new.household_id
         and compra_iniciada_at is null;
    else
      new.cogido_por := null;
      new.cogido_at  := null;
    end if;
  else
    new.cogido_por := old.cogido_por;
    new.cogido_at  := old.cogido_at;
  end if;

  return new;
end;
$$;

create trigger list_items_autoria
  before insert or update on public.list_items
  for each row execute function privado.tg_list_items();

-- sugerencias
create or replace function privado.tg_sugerencias()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.estado     := 'pendiente';
    if auth.uid() is not null then
      new.household_id := public.mi_household();
      new.sugerido_por := auth.uid();
    end if;
  else
    -- Solo puede cambiar el estado (y eso solo vía RPC del owner).
    new.household_id    := old.household_id;
    new.product_id      := old.product_id;
    new.tipo            := old.tipo;
    new.precio_sugerido := old.precio_sugerido;
    new.foto_path       := old.foto_path;
    new.sugerido_por    := old.sugerido_por;
    new.created_at      := old.created_at;
  end if;
  return new;
end;
$$;

create trigger sugerencias_autoria
  before insert or update on public.sugerencias
  for each row execute function privado.tg_sugerencias();

-- members: el usuario solo puede cambiar su nombre (ver permisos de columna
-- en la migración 03); este trigger blinda el resto por si acaso.
create or replace function privado.tg_members()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.user_id      := old.user_id;
    new.household_id := old.household_id;
    new.color        := old.color;
    new.rol          := old.rol;
    new.created_at   := old.created_at;
  end if;
  return new;
end;
$$;

create trigger members_bloqueo
  before update on public.members
  for each row execute function privado.tg_members();
