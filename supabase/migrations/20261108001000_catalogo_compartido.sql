-- =====================================================================
-- 10 · Catálogo compartido entre hogares
-- =====================================================================
--  · products: los APROBADOS son comunes a todas las casas (household_id null);
--    los PROVISIONALES son de su casa hasta que su owner los aprueba.
--  · precios: cada casa guarda su propio precio de cada producto.
--  · categories: comunes; categoria_orden guarda el orden de pasillos de cada casa.
--  · Owners: crean y editan productos y categorías comunes y aprueban los
--    provisionales de su casa. Borrar productos o categorías comunes: solo el
--    admin de plataforma (afecta a todas las casas).
-- Todo en una transacción: o se aplica entero o nada.

begin;

-- =====================================================================
-- 1. Quitar lo que dependía de "cada hogar con su catálogo"
-- =====================================================================
alter table public.products    drop constraint if exists products_household_id_category_id_fkey;
alter table public.list_items  drop constraint if exists list_items_household_id_product_id_fkey;
alter table public.sugerencias drop constraint if exists sugerencias_household_id_product_id_fkey;

drop policy if exists categories_select       on public.categories;
drop policy if exists categories_insert_owner on public.categories;
drop policy if exists categories_update_owner on public.categories;
drop policy if exists categories_delete_owner on public.categories;
drop policy if exists products_select         on public.products;
drop policy if exists products_insert_owner   on public.products;
drop policy if exists products_update_owner   on public.products;
drop policy if exists products_delete_owner   on public.products;

drop trigger if exists categories_autoria on public.categories;
drop function if exists privado.tg_categories();

-- =====================================================================
-- 2. Categorías comunes + orden de pasillos por casa
-- =====================================================================
create table public.categoria_orden (
  household_id uuid not null references public.households (id) on delete cascade,
  category_id  uuid not null references public.categories (id) on delete cascade,
  orden        int  not null default 0,
  primary key (household_id, category_id)
);
create index categoria_orden_category_idx on public.categoria_orden (category_id);

insert into public.categoria_orden (household_id, category_id, orden)
select household_id, id, orden from public.categories;

-- Si dos casas tuvieran una categoría con el mismo nombre, se funden en una
create temp table _canon on commit drop as
select id, first_value(id) over (partition by lower(btrim(nombre)) order by id) as canon_id
  from public.categories;

update public.products p set category_id = c.canon_id
  from _canon c where p.category_id = c.id and c.id <> c.canon_id;

delete from public.categoria_orden co
 using _canon c
 where co.category_id = c.id and c.id <> c.canon_id
   and exists (select 1 from public.categoria_orden x where x.household_id = co.household_id and x.category_id = c.canon_id);

update public.categoria_orden co set category_id = c.canon_id
  from _canon c where co.category_id = c.id and c.id <> c.canon_id;

delete from public.categories cat using _canon c where cat.id = c.id and c.id <> c.canon_id;

alter table public.categories drop column household_id;
alter table public.categories drop column orden;
alter table public.categories add column if not exists created_at timestamptz not null default now();
create unique index categories_nombre_uq on public.categories (lower(btrim(nombre)));

-- Categoría nueva: se añade al final del orden de cada casa
create or replace function privado.tg_categoria_nueva()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.categoria_orden (household_id, category_id, orden)
  select h.id, new.id,
         coalesce((select max(co.orden) from public.categoria_orden co where co.household_id = h.id), 0) + 1
    from public.households h;
  return new;
end;
$$;

create trigger categories_orden_nueva
  after insert on public.categories
  for each row execute function privado.tg_categoria_nueva();

-- =====================================================================
-- 3. Precios por casa
-- =====================================================================
create table public.precios (
  household_id uuid not null references public.households (id) on delete cascade,
  product_id   uuid not null references public.products (id) on delete cascade,
  precio       numeric(10, 2) not null check (precio >= 0),
  updated_at   timestamptz not null default now(),
  primary key (household_id, product_id)
);
create index precios_product_idx on public.precios (product_id);

insert into public.precios (household_id, product_id, precio)
select household_id, id, precio from public.products where precio is not null;

-- =====================================================================
-- 4. Productos: aprobados comunes, provisionales de su casa
-- =====================================================================
do $$
begin
  if exists (
    select 1 from public.products where estado = 'aprobado'
     group by nombre_normalizado having count(*) > 1
  ) then
    raise exception 'Hay productos aprobados con el mismo nombre en varias casas: hay que unificarlos antes';
  end if;
end;
$$;

alter table public.products drop constraint if exists products_household_id_nombre_normalizado_key;
alter table public.products drop constraint if exists products_household_id_id_key;
alter table public.products drop constraint if exists products_foto_path_check;
alter table public.products drop column precio;
alter table public.products alter column household_id drop not null;

-- El trigger nuevo tiene que estar antes de este UPDATE: el antiguo
-- volvería a poner la casa en los productos aprobados
-- Trigger de autoría de productos, adaptado al catálogo común
create or replace function privado.tg_products()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h uuid;
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    if auth.uid() is not null then
      v_h := public.mi_household();
      new.creado_por := auth.uid();
      -- Solo un owner crea directamente en el catálogo común
      if new.estado = 'aprobado' and public.es_owner() then
        new.household_id := null;
      else
        new.estado := 'provisional';
        new.household_id := v_h;
      end if;
    end if;
  else
    new.creado_por := old.creado_por;
    new.created_at := old.created_at;
    new.updated_at := now();
    -- Un común no vuelve a provisional; al aprobar, deja de ser de la casa
    if old.estado = 'aprobado' then
      new.estado := 'aprobado';
    end if;
    new.household_id := case when new.estado = 'aprobado' then null else old.household_id end;
  end if;

  -- Fotos nuevas: siempre en la carpeta de la casa de quien las sube
  if auth.uid() is not null
     and new.foto_path is not null
     and (tg_op = 'INSERT' or new.foto_path is distinct from old.foto_path)
     and split_part(new.foto_path, '/', 1) <> coalesce(public.mi_household()::text, '') then
    raise exception 'Ruta de foto no válida' using errcode = '22023';
  end if;

  return new;
end;
$$;


update public.products set household_id = null where estado = 'aprobado';

alter table public.products add constraint products_ambito_check
  check ((estado = 'aprobado') = (household_id is null));
alter table public.products add constraint products_foto_path_check
  check (foto_path is null or (char_length(foto_path) <= 300 and foto_path ~ '^[0-9a-f-]{36}/(catalogo|provisional|sugerencias)/'));
alter table public.products add constraint products_category_id_fkey
  foreign key (category_id) references public.categories (id);

create unique index products_nombre_aprobado_uq on public.products (nombre_normalizado) where estado = 'aprobado';
create unique index products_nombre_provisional_uq on public.products (household_id, nombre_normalizado) where estado = 'provisional';

drop index if exists public.products_category_idx;
create index products_category_idx on public.products (category_id);
create index products_household_idx on public.products (household_id) where household_id is not null;

alter table public.categories drop constraint if exists categories_household_id_id_key;

-- list_items y sugerencias apuntan al producto (común o provisional)
alter table public.list_items add constraint list_items_product_id_fkey
  foreign key (product_id) references public.products (id) on delete cascade;
alter table public.sugerencias add constraint sugerencias_product_id_fkey
  foreign key (product_id) references public.products (id) on delete cascade;
create index if not exists list_items_product_idx on public.list_items (product_id);
create index if not exists sugerencias_product_idx on public.sugerencias (product_id);

-- Un pendiente por producto Y por casa (dos casas pueden tener leche a la vez)
drop index if exists public.list_items_un_pendiente_por_producto;
create unique index list_items_un_pendiente_por_producto
  on public.list_items (household_id, product_id) where cogido = false;

-- Precios: casa y fecha nunca vienen del cliente
create or replace function privado.tg_precios()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.household_id := public.mi_household();
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger precios_autoria
  before insert or update on public.precios
  for each row execute function privado.tg_precios();

-- Sugerencias: además, solo sobre productos que tu casa puede ver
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
    if not exists (
      select 1 from public.products
       where id = new.product_id and (estado = 'aprobado' or household_id = new.household_id)
    ) then
      raise exception 'Producto no encontrado' using errcode = 'P0002';
    end if;
  else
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

-- =====================================================================
-- 5. RLS y permisos
-- =====================================================================
alter table public.categoria_orden enable row level security;
alter table public.precios enable row level security;

-- categories (comunes)
revoke all on public.categories from anon, authenticated;
grant select on public.categories to authenticated;
grant insert (nombre), update (nombre) on public.categories to authenticated;

create policy categories_select on public.categories
  for select to authenticated
  using ((select public.mi_household()) is not null);
create policy categories_insert_owner on public.categories
  for insert to authenticated
  with check ((select public.es_owner()));
create policy categories_update_owner on public.categories
  for update to authenticated
  using ((select public.es_owner()))
  with check ((select public.es_owner()));
-- (borrar: solo vía borrar_categoria, admin de plataforma)

-- categoria_orden (cada casa la suya; se cambia con reordenar_categorias)
revoke all on public.categoria_orden from anon, authenticated;
grant select on public.categoria_orden to authenticated;
create policy categoria_orden_select on public.categoria_orden
  for select to authenticated
  using (household_id = (select public.mi_household()));

-- precios (cada casa los suyos; se cambian con poner_precio y las RPC)
revoke all on public.precios from anon, authenticated;
grant select on public.precios to authenticated;
create policy precios_select on public.precios
  for select to authenticated
  using (household_id = (select public.mi_household()));

-- products
revoke all on public.products from anon, authenticated;
grant select on public.products to authenticated;
grant insert (id, nombre, category_id, unidad, foto_path, estado) on public.products to authenticated;
-- sin `estado`: aprobar va siempre por la RPC
grant update (nombre, category_id, unidad, foto_path) on public.products to authenticated;
grant delete on public.products to authenticated;

create policy products_select on public.products
  for select to authenticated
  using (
    (select public.mi_household()) is not null
    and (estado = 'aprobado' or household_id = (select public.mi_household()))
  );
create policy products_insert_owner on public.products
  for insert to authenticated
  with check (
    (select public.es_owner())
    and (household_id is null or household_id = (select public.mi_household()))
  );
create policy products_update_owner on public.products
  for update to authenticated
  using ((select public.es_owner()) and (estado = 'aprobado' or household_id = (select public.mi_household())))
  with check ((select public.es_owner()) and (estado = 'aprobado' or household_id = (select public.mi_household())));
create policy products_delete on public.products
  for delete to authenticated
  using (
    (estado = 'aprobado' and (select public.es_admin_plataforma()))
    or (estado = 'provisional' and household_id = (select public.mi_household()) and (select public.es_owner()))
  );

-- Storage: las fotos del catálogo común las ve cualquier casa
drop policy if exists productos_select on storage.objects;
create policy productos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'productos'
    and (select public.mi_household()) is not null
    and (
      (storage.foldername(name))[1] = (select public.mi_household()::text)
      or (storage.foldername(name))[2] = 'catalogo'
    )
  );

-- =====================================================================
-- 6. Funciones
-- =====================================================================

-- ¿Puede esta casa usar este producto? (común, o provisional suyo)
create or replace function privado.producto_visible(p_product_id uuid, p_household uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.products
     where id = p_product_id and (estado = 'aprobado' or household_id = p_household)
  )
$$;

create or replace function privado.guardar_precio(p_household uuid, p_product_id uuid, p_precio numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_precio is null then
    delete from public.precios where household_id = p_household and product_id = p_product_id;
  else
    insert into public.precios (household_id, product_id, precio)
    values (p_household, p_product_id, p_precio)
    on conflict (household_id, product_id) do update set precio = excluded.precio, updated_at = now();
  end if;
end;
$$;

-- Precio de un producto en mi casa (owner). p_precio null = quitarlo.
create or replace function public.poner_precio(p_product_id uuid, p_precio numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h uuid := privado.requiere_owner();
begin
  if not privado.producto_visible(p_product_id, v_h) then
    raise exception 'Producto no encontrado' using errcode = 'P0002';
  end if;
  if p_precio is not null and (p_precio < 0 or p_precio >= 100000000) then
    raise exception 'Precio no válido' using errcode = '22023';
  end if;
  perform privado.guardar_precio(v_h, p_product_id, round(p_precio, 2));
end;
$$;

create or replace function public.agregar_item(
  p_product_id uuid,
  p_cantidad   numeric,
  p_nota       text    default null,
  p_sumar      boolean default false,
  p_item_id    uuid    default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h    uuid := privado.requiere_miembro();
  v_nota text := nullif(btrim(p_nota), '');
  v_id   uuid;
begin
  if p_cantidad is null or p_cantidad <= 0 then
    raise exception 'Cantidad no válida' using errcode = '22023';
  end if;

  if not privado.producto_visible(p_product_id, v_h) then
    raise exception 'Producto no encontrado' using errcode = 'P0002';
  end if;

  if p_item_id is not null
     and exists (select 1 from public.list_items where id = p_item_id and household_id = v_h) then
    return jsonb_build_object('estado', 'ya_existia', 'item', privado.item_json(p_item_id));
  end if;

  insert into public.list_items (id, product_id, cantidad, nota)
  values (coalesce(p_item_id, gen_random_uuid()), p_product_id, p_cantidad, v_nota)
  on conflict (household_id, product_id) where cogido = false do nothing
  returning id into v_id;

  if v_id is not null then
    return jsonb_build_object('estado', 'creado', 'item', privado.item_json(v_id));
  end if;

  select id into v_id
    from public.list_items
   where household_id = v_h and product_id = p_product_id and cogido = false
   for update;

  if v_id is null then
    raise exception 'La lista ha cambiado, inténtalo de nuevo' using errcode = '40001';
  end if;

  if not p_sumar then
    return jsonb_build_object('estado', 'duplicado', 'item', privado.item_json(v_id));
  end if;

  update public.list_items
     set cantidad = cantidad + p_cantidad,
         nota = coalesce(nota, v_nota)
   where id = v_id;

  return jsonb_build_object('estado', 'sumado', 'item', privado.item_json(v_id));
end;
$$;

create or replace function public.crear_producto_provisional(
  p_nombre      text,
  p_category_id uuid,
  p_unidad      text,
  p_precio      numeric default null,
  p_cantidad    numeric default 1,
  p_nota        text    default null,
  p_foto_path   text    default null,
  p_product_id  uuid    default null,
  p_item_id     uuid    default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h      uuid := privado.requiere_miembro();
  v_nombre text := btrim(p_nombre);
  v_prod   record;
  v_pid    uuid;
begin
  -- Reintento: el producto ya se creó en una llamada anterior
  if p_product_id is not null and privado.producto_visible(p_product_id, v_h) then
    return public.agregar_item(p_product_id, p_cantidad, p_nota, true, p_item_id);
  end if;

  -- ¿Ya existe en el catálogo común o como provisional de esta casa?
  select id, nombre, estado into v_prod
    from public.products
   where nombre_normalizado = public.normalizar(v_nombre)
     and (estado = 'aprobado' or household_id = v_h)
   limit 1;

  if found then
    return jsonb_build_object(
      'estado', 'producto_existe',
      'product', jsonb_build_object('id', v_prod.id, 'nombre', v_prod.nombre, 'estado', v_prod.estado)
    );
  end if;

  if not exists (select 1 from public.categories where id = p_category_id) then
    raise exception 'Categoría no válida' using errcode = '22023';
  end if;

  if p_foto_path is not null and not privado.ruta_en(p_foto_path, v_h, 'provisional') then
    raise exception 'Ruta de foto no válida' using errcode = '22023';
  end if;

  begin
    insert into public.products (id, nombre, category_id, unidad, foto_path, estado)
    values (coalesce(p_product_id, gen_random_uuid()), v_nombre, p_category_id, p_unidad, p_foto_path, 'provisional')
    returning id into v_pid;
  exception when unique_violation then
    select id, nombre, estado into v_prod
      from public.products
     where nombre_normalizado = public.normalizar(v_nombre)
       and (estado = 'aprobado' or household_id = v_h)
     limit 1;
    return jsonb_build_object(
      'estado', 'producto_existe',
      'product', jsonb_build_object('id', v_prod.id, 'nombre', v_prod.nombre, 'estado', v_prod.estado)
    );
  end;

  if p_precio is not null then
    perform privado.guardar_precio(v_h, v_pid, round(p_precio, 2));
  end if;

  return public.agregar_item(v_pid, p_cantidad, p_nota, false, p_item_id);
end;
$$;

create or replace function public.marcar_cogido(p_item_id uuid, p_cogido boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h    uuid := privado.requiere_miembro();
  v_item public.list_items;
  v_pend uuid;
begin
  select * into v_item
    from public.list_items
   where id = p_item_id and household_id = v_h
   for update;

  if not found then
    return jsonb_build_object('estado', 'no_existe');
  end if;

  if v_item.cogido = p_cogido then
    return jsonb_build_object('estado', 'sin_cambios', 'item', privado.item_json(p_item_id));
  end if;

  if not p_cogido then
    select id into v_pend
      from public.list_items
     where household_id = v_h and product_id = v_item.product_id and cogido = false
     for update;

    if v_pend is not null then
      update public.list_items set cantidad = cantidad + v_item.cantidad where id = v_pend;
      delete from public.list_items where id = p_item_id;
      return jsonb_build_object('estado', 'fusionado', 'item', privado.item_json(v_pend));
    end if;
  end if;

  update public.list_items set cogido = p_cogido where id = p_item_id;

  return jsonb_build_object('estado', 'ok', 'item', privado.item_json(p_item_id));
end;
$$;

-- Aprobar un provisional de mi casa: pasa al catálogo común.
-- p_cambios: nombre, category_id, unidad, foto_path, precio (el precio va a mi casa).
create or replace function public.aprobar_producto(p_product_id uuid, p_cambios jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h         uuid := privado.requiere_owner();
  v_prod      public.products;
  v_foto      text;
  v_foto_orig text;
begin
  select * into v_prod
    from public.products
   where id = p_product_id and household_id = v_h and estado = 'provisional'
   for update;

  if not found then
    raise exception 'Producto provisional no encontrado' using errcode = 'P0002';
  end if;

  v_foto_orig := v_prod.foto_path;
  v_foto := case when p_cambios ? 'foto_path' then p_cambios->>'foto_path' else v_prod.foto_path end;

  if v_foto is distinct from v_prod.foto_path and v_foto is not null
     and not (privado.ruta_en(v_foto, v_h, 'catalogo') or privado.ruta_en(v_foto, v_h, 'provisional')) then
    raise exception 'Ruta de foto no válida' using errcode = '22023';
  end if;

  if p_cambios ? 'category_id'
     and not exists (select 1 from public.categories where id = (p_cambios->>'category_id')::uuid) then
    raise exception 'Categoría no válida' using errcode = '22023';
  end if;

  begin
    update public.products
       set nombre      = coalesce(nullif(btrim(p_cambios->>'nombre'), ''), nombre),
           category_id = coalesce((p_cambios->>'category_id')::uuid, category_id),
           unidad      = coalesce(p_cambios->>'unidad', unidad),
           foto_path   = v_foto,
           estado      = 'aprobado'
     where id = p_product_id
     returning * into v_prod;
  exception when unique_violation then
    raise exception 'Ya existe un producto con ese nombre en el catálogo común' using errcode = '22023';
  end;

  if p_cambios ? 'precio' then
    perform privado.guardar_precio(v_h, p_product_id, round((p_cambios->>'precio')::numeric, 2));
  end if;

  return to_jsonb(v_prod) || jsonb_build_object(
    'foto_anterior', case when v_foto is distinct from v_foto_orig then v_foto_orig end
  );
end;
$$;

-- Sugerencia de precio → precio de mi casa; de foto → foto del producto común
create or replace function public.aprobar_sugerencia(p_id uuid, p_foto_path text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h        uuid := privado.requiere_owner();
  v_sug      public.sugerencias;
  v_nueva    text;
  v_anterior text;
begin
  select * into v_sug
    from public.sugerencias
   where id = p_id and household_id = v_h and estado = 'pendiente'
   for update;

  if not found then
    raise exception 'Sugerencia no encontrada' using errcode = 'P0002';
  end if;

  if not privado.producto_visible(v_sug.product_id, v_h) then
    raise exception 'Producto no encontrado' using errcode = 'P0002';
  end if;

  if v_sug.tipo = 'precio' then
    perform privado.guardar_precio(v_h, v_sug.product_id, v_sug.precio_sugerido);
  else
    v_nueva := coalesce(p_foto_path, v_sug.foto_path);
    if not (privado.ruta_en(v_nueva, v_h, 'catalogo') or privado.ruta_en(v_nueva, v_h, 'sugerencias')) then
      raise exception 'Ruta de foto no válida' using errcode = '22023';
    end if;

    select foto_path into v_anterior from public.products where id = v_sug.product_id for update;
    update public.products set foto_path = v_nueva where id = v_sug.product_id;
  end if;

  update public.sugerencias set estado = 'aprobada' where id = p_id;

  return jsonb_build_object(
    'foto_anterior', v_anterior,
    'foto_sugerencia', case when v_nueva is distinct from v_sug.foto_path then v_sug.foto_path end
  );
end;
$$;

-- Orden de pasillos de MI casa. Recibe todas las categorías en el orden nuevo.
create or replace function public.reordenar_categorias(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h uuid := privado.requiere_owner();
begin
  if p_ids is null
     or cardinality(p_ids) <> (select count(*) from public.categories)
     or cardinality(p_ids) <> (select count(distinct x) from unnest(p_ids) x)
     or exists (select 1 from unnest(p_ids) x where not exists (select 1 from public.categories c where c.id = x)) then
    raise exception 'Lista de categorías no válida' using errcode = '22023';
  end if;

  insert into public.categoria_orden (household_id, category_id, orden)
  select v_h, x.id, x.ord from unnest(p_ids) with ordinality as x(id, ord)
  on conflict (household_id, category_id) do update set orden = excluded.orden;
end;
$$;

-- Borrar una categoría común (solo admin de plataforma): sus productos pasan a p_destino
create or replace function public.borrar_categoria(p_id uuid, p_destino uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_movidos int;
begin
  perform privado.requiere_owner();
  if not public.es_admin_plataforma() then
    raise exception 'Solo el administrador puede borrar categorías' using errcode = '42501';
  end if;

  perform 1 from public.categories where id = p_id for update;
  if not found then
    raise exception 'Categoría no encontrada' using errcode = 'P0002';
  end if;

  if (select count(*) from public.categories) <= 1 then
    raise exception 'Tiene que quedar al menos una categoría' using errcode = '22023';
  end if;

  if exists (select 1 from public.products where category_id = p_id) then
    if p_destino is null or p_destino = p_id or not exists (select 1 from public.categories where id = p_destino) then
      raise exception 'Elige otra categoría para sus productos' using errcode = '22023';
    end if;
  end if;

  update public.products set category_id = p_destino where category_id = p_id;
  get diagnostics v_movidos = row_count;

  delete from public.categories where id = p_id;

  return jsonb_build_object('movidos', v_movidos);
end;
$$;

-- Alta de una casa nueva (SOLO service_role, desde la Edge Function).
-- El orden de pasillos inicial copia el de la primera casa.
create or replace function public.alta_hogar(p_user_id uuid, p_nombre text, p_nombre_hogar text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h      uuid;
  v_modelo uuid;
begin
  if exists (select 1 from public.members where user_id = p_user_id) then
    raise exception 'Este usuario ya pertenece a un hogar' using errcode = '22023';
  end if;

  select id into v_modelo from public.households order by created_at limit 1;

  insert into public.households (nombre)
  values (coalesce(nullif(btrim(p_nombre_hogar), ''), 'Casa de ' || btrim(p_nombre)))
  returning id into v_h;

  insert into public.members (user_id, household_id, nombre, color, rol)
  values (p_user_id, v_h, btrim(p_nombre), 'rosa', 'owner');

  insert into public.categoria_orden (household_id, category_id, orden)
  select v_h, c.id, row_number() over (order by m.orden nulls last, c.nombre)
    from public.categories c
    left join public.categoria_orden m on m.category_id = c.id and m.household_id = v_modelo;

  return v_h;
end;
$$;

-- =====================================================================
-- 7. Permisos de ejecución y Realtime
-- =====================================================================
revoke execute on all functions in schema privado from public, anon, authenticated;

revoke execute on function public.poner_precio(uuid, numeric) from public, anon;
revoke execute on function public.alta_hogar(uuid, text, text) from public, anon, authenticated;
grant execute on function public.poner_precio(uuid, numeric) to authenticated;
grant execute on function public.alta_hogar(uuid, text, text) to service_role;
-- (agregar_item, crear_producto_provisional, marcar_cogido, aprobar_producto,
--  aprobar_sugerencia, reordenar_categorias y borrar_categoria conservan sus
--  permisos: create or replace no los cambia)

alter publication supabase_realtime add table public.precios;

commit;
