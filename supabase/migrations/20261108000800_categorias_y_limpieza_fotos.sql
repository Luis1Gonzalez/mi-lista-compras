-- =====================================================================
-- 08 · Borrar categorías sin dejar productos huérfanos + limpieza de fotos
-- =====================================================================

-- ---------------------------------------------------------------------
-- borrar_categoria (owner)
-- Mueve sus productos a p_destino y borra la categoría, en una transacción.
-- p_destino solo es obligatorio si la categoría tiene productos.
-- Devuelve { movidos }.
-- ---------------------------------------------------------------------
create or replace function public.borrar_categoria(p_id uuid, p_destino uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h       uuid := privado.requiere_owner();
  v_movidos int;
begin
  perform 1 from public.categories where id = p_id and household_id = v_h for update;
  if not found then
    raise exception 'Categoría no encontrada' using errcode = 'P0002';
  end if;

  if (select count(*) from public.categories where household_id = v_h) <= 1 then
    raise exception 'Tiene que quedar al menos una categoría' using errcode = '22023';
  end if;

  if exists (select 1 from public.products where category_id = p_id) then
    if p_destino is null or p_destino = p_id
       or not exists (select 1 from public.categories where id = p_destino and household_id = v_h) then
      raise exception 'Elige otra categoría para sus productos' using errcode = '22023';
    end if;
  end if;

  update public.products set category_id = p_destino where category_id = p_id;
  get diagnostics v_movidos = row_count;

  delete from public.categories where id = p_id;

  return jsonb_build_object('movidos', v_movidos);
end;
$$;

-- ---------------------------------------------------------------------
-- Fotos huérfanas (owner)
-- Supabase no deja borrar archivos desde SQL, así que la BD solo dice cuáles
-- sobran y la app del owner los borra con la API de Storage.
-- Huérfana = en la carpeta del hogar, sin producto ni sugerencia pendiente
-- que la use, y con más de 1 día (para no tocar subidas en curso).
-- Cubre, p. ej., las fotos de provisionales que borra finalizar_compra.
-- ---------------------------------------------------------------------
create or replace function public.fotos_huerfanas()
returns setof text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_h uuid := privado.requiere_owner();
begin
  return query
    select o.name
      from storage.objects o
     where o.bucket_id = 'productos'
       and split_part(o.name, '/', 1) = v_h::text
       and o.created_at < now() - interval '1 day'
       and not exists (select 1 from public.products p where p.foto_path = o.name)
       and not exists (
         select 1 from public.sugerencias s where s.foto_path = o.name and s.estado = 'pendiente'
       )
     limit 1000;
end;
$$;

-- Cuánto ocupan las fotos del hogar (para mostrarlo en Ajustes)
create or replace function public.uso_fotos()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_h uuid := privado.requiere_owner();
begin
  return (
    select jsonb_build_object(
      'fotos', count(*),
      'bytes', coalesce(sum((o.metadata ->> 'size')::bigint), 0)
    )
      from storage.objects o
     where o.bucket_id = 'productos'
       and split_part(o.name, '/', 1) = v_h::text
  );
end;
$$;

revoke execute on function public.borrar_categoria(uuid, uuid) from public, anon;
revoke execute on function public.fotos_huerfanas() from public, anon;
revoke execute on function public.uso_fotos() from public, anon;
grant execute on function public.borrar_categoria(uuid, uuid) to authenticated;
grant execute on function public.fotos_huerfanas() to authenticated;
grant execute on function public.uso_fotos() to authenticated;
