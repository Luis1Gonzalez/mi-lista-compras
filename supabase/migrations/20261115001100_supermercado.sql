-- =====================================================================
-- 11 · Supermercado donde cada casa compra cada producto
-- =====================================================================
-- Igual que el precio, es de cada casa (el catálogo es común, pero cada
-- familia compra donde quiere). Se guarda en la misma tabla `precios`, que
-- pasa a ser "datos del producto en mi casa": precio y/o supermercado.
-- Una fila existe si tiene al menos uno de los dos.

begin;

alter table public.precios alter column precio drop not null;
alter table public.precios
  add column if not exists supermercado text
  check (supermercado is null or char_length(supermercado) between 1 and 40);
alter table public.precios drop constraint if exists precios_algun_dato;
alter table public.precios add constraint precios_algun_dato
  check (precio is not null or supermercado is not null);

-- Precio: si se quita y tampoco hay supermercado, la fila sobra.
-- (Primero se borra y luego se actualiza, para no violar precios_algun_dato.)
create or replace function privado.guardar_precio(p_household uuid, p_product_id uuid, p_precio numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_precio is null then
    delete from public.precios
     where household_id = p_household and product_id = p_product_id and supermercado is null;
    update public.precios set precio = null, updated_at = now()
     where household_id = p_household and product_id = p_product_id;
  else
    insert into public.precios (household_id, product_id, precio)
    values (p_household, p_product_id, p_precio)
    on conflict (household_id, product_id) do update set precio = excluded.precio, updated_at = now();
  end if;
end;
$$;

create or replace function privado.guardar_supermercado(p_household uuid, p_product_id uuid, p_supermercado text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_super text := nullif(btrim(p_supermercado), '');
begin
  if v_super is null then
    delete from public.precios
     where household_id = p_household and product_id = p_product_id and precio is null;
    update public.precios set supermercado = null, updated_at = now()
     where household_id = p_household and product_id = p_product_id;
  else
    if char_length(v_super) > 40 then
      raise exception 'El supermercado puede tener como mucho 40 caracteres' using errcode = '22023';
    end if;
    insert into public.precios (household_id, product_id, supermercado)
    values (p_household, p_product_id, v_super)
    on conflict (household_id, product_id) do update set supermercado = excluded.supermercado, updated_at = now();
  end if;
end;
$$;

-- Supermercado de un producto en mi casa (owner). null o '' = quitarlo.
create or replace function public.poner_supermercado(p_product_id uuid, p_supermercado text)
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
  perform privado.guardar_supermercado(v_h, p_product_id, p_supermercado);
end;
$$;

-- aprobar_producto: además de precio, admite supermercado en p_cambios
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
  if p_cambios ? 'supermercado' then
    perform privado.guardar_supermercado(v_h, p_product_id, p_cambios->>'supermercado');
  end if;

  return to_jsonb(v_prod) || jsonb_build_object(
    'foto_anterior', case when v_foto is distinct from v_foto_orig then v_foto_orig end
  );
end;
$$;

revoke execute on all functions in schema privado from public, anon, authenticated;
revoke execute on function public.poner_supermercado(uuid, text) from public, anon;
grant execute on function public.poner_supermercado(uuid, text) to authenticated;

commit;
