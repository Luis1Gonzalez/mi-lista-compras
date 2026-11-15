-- =====================================================================
-- 12 · Crear un producto desde la lista exige supermercado
-- =====================================================================
-- crear_producto_provisional recibe p_supermercado (obligatorio) y lo guarda
-- como supermercado de esa casa. Se borra la versión anterior para que la API
-- no tenga dos funciones con el mismo nombre.

begin;

drop function if exists public.crear_producto_provisional(text, uuid, text, numeric, numeric, text, text, uuid, uuid);

create or replace function public.crear_producto_provisional(
  p_nombre       text,
  p_category_id  uuid,
  p_unidad       text,
  p_supermercado text,
  p_precio       numeric default null,
  p_cantidad     numeric default 1,
  p_nota         text    default null,
  p_foto_path    text    default null,
  p_product_id   uuid    default null,
  p_item_id      uuid    default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h      uuid := privado.requiere_miembro();
  v_nombre text := btrim(p_nombre);
  v_super  text := nullif(btrim(p_supermercado), '');
  v_prod   record;
  v_pid    uuid;
begin
  -- Reintento: el producto ya se creó en una llamada anterior
  if p_product_id is not null and privado.producto_visible(p_product_id, v_h) then
    return public.agregar_item(p_product_id, p_cantidad, p_nota, true, p_item_id);
  end if;

  if v_super is null then
    raise exception 'Elige el supermercado donde se compra' using errcode = '22023';
  end if;
  if char_length(v_super) > 40 then
    raise exception 'El supermercado puede tener como mucho 40 caracteres' using errcode = '22023';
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

  perform privado.guardar_supermercado(v_h, v_pid, v_super);
  if p_precio is not null then
    perform privado.guardar_precio(v_h, v_pid, round(p_precio, 2));
  end if;

  return public.agregar_item(v_pid, p_cantidad, p_nota, false, p_item_id);
end;
$$;

revoke execute on function public.crear_producto_provisional(text, uuid, text, text, numeric, numeric, text, text, uuid, uuid) from public, anon;
grant execute on function public.crear_producto_provisional(text, uuid, text, text, numeric, numeric, text, text, uuid, uuid) to authenticated;

commit;
