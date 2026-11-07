-- =====================================================================
-- 04 · Funciones RPC
-- =====================================================================
-- Todas: security definer + search_path = '' + validan hogar y rol.
-- Los parámetros p_*_id opcionales sirven para que el cliente genere los
-- ids sin conexión y los reintentos sean idempotentes (fase 9).

-- ---------------------------------------------------------------------
-- Internas
-- ---------------------------------------------------------------------

-- Ítem en JSON con lo que necesita la UI (incluido quién lo añadió).
create or replace function privado.item_json(p_item_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id',                 i.id,
    'product_id',         i.product_id,
    'producto_nombre',    p.nombre,
    'unidad',             p.unidad,
    'cantidad',           i.cantidad,
    'nota',               i.nota,
    'cogido',             i.cogido,
    'anadido_por',        i.anadido_por,
    'anadido_por_nombre', m.nombre
  )
  from public.list_items i
  join public.products p on p.id = i.product_id
  left join public.members m on m.user_id = i.anadido_por
  where i.id = p_item_id
$$;

-- Lógica de cierre de compra para un hogar (la usan el botón y el cron).
create or replace function privado.finalizar_compra_hogar(p_household uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.list_items
   where household_id = p_household and cogido;

  delete from public.products p
   where p.household_id = p_household
     and p.estado = 'provisional'
     and not exists (select 1 from public.list_items i where i.product_id = p.id);

  update public.households
     set compra_iniciada_at = null,
         compra_iniciada_por = null
   where id = p_household;
end;
$$;

-- Llamada por pg_cron cada 15 min.
create or replace function privado.finalizar_compras_caducadas()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h uuid;
begin
  for v_h in
    select id from public.households
     where compra_iniciada_at < now() - interval '12 hours'
  loop
    perform privado.finalizar_compra_hogar(v_h);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- ping (keepalive): la única que puede ejecutar anon
-- ---------------------------------------------------------------------
create or replace function public.ping()
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select 1
$$;

-- ---------------------------------------------------------------------
-- agregar_item
-- Devuelve { estado, item } con estado:
--   'creado' | 'duplicado' (ya había pendiente y p_sumar = false)
--   'sumado' | 'ya_existia' (reintento con el mismo p_item_id)
-- ---------------------------------------------------------------------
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

  if not exists (select 1 from public.products where id = p_product_id and household_id = v_h) then
    raise exception 'Producto no encontrado' using errcode = 'P0002';
  end if;

  if p_item_id is not null
     and exists (select 1 from public.list_items where id = p_item_id and household_id = v_h) then
    return jsonb_build_object('estado', 'ya_existia', 'item', privado.item_json(p_item_id));
  end if;

  insert into public.list_items (id, product_id, cantidad, nota)
  values (coalesce(p_item_id, gen_random_uuid()), p_product_id, p_cantidad, v_nota)
  on conflict (product_id) where cogido = false do nothing
  returning id into v_id;

  if v_id is not null then
    return jsonb_build_object('estado', 'creado', 'item', privado.item_json(v_id));
  end if;

  -- Ya hay un pendiente de ese producto
  select id into v_id
    from public.list_items
   where product_id = p_product_id and cogido = false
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

-- ---------------------------------------------------------------------
-- crear_producto_provisional
-- Crea producto provisional + su ítem en una transacción.
-- Si ya existe un producto con ese nombre (sin tildes/mayúsculas) devuelve
-- { estado: 'producto_existe', product } para que la UI lo ofrezca.
-- ---------------------------------------------------------------------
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
  if p_product_id is not null
     and exists (select 1 from public.products where id = p_product_id and household_id = v_h) then
    return public.agregar_item(p_product_id, p_cantidad, p_nota, true, p_item_id);
  end if;

  select id, nombre, estado into v_prod
    from public.products
   where household_id = v_h and nombre_normalizado = public.normalizar(v_nombre);

  if found then
    return jsonb_build_object(
      'estado', 'producto_existe',
      'product', jsonb_build_object('id', v_prod.id, 'nombre', v_prod.nombre, 'estado', v_prod.estado)
    );
  end if;

  if not exists (select 1 from public.categories where id = p_category_id and household_id = v_h) then
    raise exception 'Categoría no válida' using errcode = '22023';
  end if;

  if p_foto_path is not null and not privado.ruta_en(p_foto_path, v_h, 'provisional') then
    raise exception 'Ruta de foto no válida' using errcode = '22023';
  end if;

  begin
    insert into public.products (id, nombre, category_id, unidad, precio, foto_path, estado)
    values (coalesce(p_product_id, gen_random_uuid()), v_nombre, p_category_id, p_unidad, p_precio, p_foto_path, 'provisional')
    returning id into v_pid;
  exception when unique_violation then
    -- Otro miembro lo creó a la vez
    select id, nombre, estado into v_prod
      from public.products
     where household_id = v_h and nombre_normalizado = public.normalizar(v_nombre);
    return jsonb_build_object(
      'estado', 'producto_existe',
      'product', jsonb_build_object('id', v_prod.id, 'nombre', v_prod.nombre, 'estado', v_prod.estado)
    );
  end;

  return public.agregar_item(v_pid, p_cantidad, p_nota, false, p_item_id);
end;
$$;

-- ---------------------------------------------------------------------
-- marcar_cogido
-- El trigger de list_items rellena cogido_por/at e inicia la compra.
-- Estados: 'ok' | 'sin_cambios' | 'no_existe' | 'fusionado'
-- 'fusionado': al desmarcar ya había otro pendiente del mismo producto,
-- así que se suma a ese y se borra este (respeta el índice único).
-- ---------------------------------------------------------------------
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

  -- Puede haberse borrado al finalizar la compra mientras estábamos sin conexión
  if not found then
    return jsonb_build_object('estado', 'no_existe');
  end if;

  if v_item.cogido = p_cogido then
    return jsonb_build_object('estado', 'sin_cambios', 'item', privado.item_json(p_item_id));
  end if;

  if not p_cogido then
    select id into v_pend
      from public.list_items
     where product_id = v_item.product_id and cogido = false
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

-- ---------------------------------------------------------------------
-- finalizar_compra (cualquier miembro)
-- ---------------------------------------------------------------------
create or replace function public.finalizar_compra()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform privado.finalizar_compra_hogar(privado.requiere_miembro());
end;
$$;

-- ---------------------------------------------------------------------
-- aprobar_producto (owner)
-- p_cambios admite: nombre, category_id, unidad, precio, foto_path.
-- Devuelve el producto y 'foto_anterior' por si hay que borrarla de Storage.
-- ---------------------------------------------------------------------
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
  v_foto :=case when p_cambios ? 'foto_path' then p_cambios->>'foto_path' else v_prod.foto_path end;

  if v_foto is distinct from v_prod.foto_path and v_foto is not null
     and not (privado.ruta_en(v_foto, v_h, 'catalogo') or privado.ruta_en(v_foto, v_h, 'provisional')) then
    raise exception 'Ruta de foto no válida' using errcode = '22023';
  end if;

  if p_cambios ? 'category_id'
     and not exists (select 1 from public.categories where id = (p_cambios->>'category_id')::uuid and household_id = v_h) then
    raise exception 'Categoría no válida' using errcode = '22023';
  end if;

  update public.products
     set nombre      = coalesce(nullif(btrim(p_cambios->>'nombre'), ''), nombre),
         category_id = coalesce((p_cambios->>'category_id')::uuid, category_id),
         unidad      = coalesce(p_cambios->>'unidad', unidad),
         precio      = case when p_cambios ? 'precio' then (p_cambios->>'precio')::numeric else precio end,
         foto_path   = v_foto,
         estado      = 'aprobado'
   where id = p_product_id
   returning * into v_prod;

  return to_jsonb(v_prod) || jsonb_build_object(
    'foto_anterior',
    case when v_foto is distinct from v_foto_orig then v_foto_orig end
  );
end;
$$;

-- ---------------------------------------------------------------------
-- descartar_provisional (owner). Borra el producto (y sus ítems en cascada).
-- Devuelve foto_path para que el cliente la borre de Storage.
-- ---------------------------------------------------------------------
create or replace function public.descartar_provisional(p_product_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h    uuid := privado.requiere_owner();
  v_foto text;
begin
  delete from public.products
   where id = p_product_id and household_id = v_h and estado = 'provisional'
   returning foto_path into v_foto;

  if not found then
    raise exception 'Producto provisional no encontrado' using errcode = 'P0002';
  end if;

  return jsonb_build_object('foto_path', v_foto);
end;
$$;

-- ---------------------------------------------------------------------
-- aprobar_sugerencia (owner)
-- Para fotos, el cliente copia antes la imagen a catalogo/ y pasa la ruta
-- nueva en p_foto_path. Devuelve las rutas a borrar de Storage.
-- ---------------------------------------------------------------------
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

  if v_sug.tipo = 'precio' then
    update public.products set precio = v_sug.precio_sugerido where id = v_sug.product_id;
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
    -- si se copió a catalogo/, la de sugerencias/ ya sobra
    'foto_sugerencia', case when v_nueva is distinct from v_sug.foto_path then v_sug.foto_path end
  );
end;
$$;

-- ---------------------------------------------------------------------
-- rechazar_sugerencia (owner)
-- ---------------------------------------------------------------------
create or replace function public.rechazar_sugerencia(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h    uuid := privado.requiere_owner();
  v_foto text;
begin
  update public.sugerencias
     set estado = 'rechazada'
   where id = p_id and household_id = v_h and estado = 'pendiente'
   returning foto_path into v_foto;

  if not found then
    raise exception 'Sugerencia no encontrada' using errcode = 'P0002';
  end if;

  return jsonb_build_object('foto_path', v_foto);
end;
$$;

-- ---------------------------------------------------------------------
-- crear_invitacion (owner)
-- Token de 32 bytes aleatorios en hex. Solo se guarda sha256(token) en hex;
-- el token en claro se devuelve aquí y nunca más.
-- ---------------------------------------------------------------------
create or replace function public.crear_invitacion()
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
  -- 5 colores = 5 miembros como máximo
  if (select count(*) from public.members where household_id = v_h) >= 5 then
    raise exception 'El hogar ya está completo (máximo 5 miembros)' using errcode = '22023';
  end if;

  insert into public.invitaciones (household_id, token_hash, creada_por, expira_at)
  values (v_h, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), auth.uid(), now() + interval '48 hours')
  returning id, expira_at into v_id, v_exp;

  return jsonb_build_object('id', v_id, 'token', v_token, 'expira_at', v_exp);
end;
$$;

-- ---------------------------------------------------------------------
-- revocar_invitacion (owner)
-- ---------------------------------------------------------------------
create or replace function public.revocar_invitacion(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h uuid := privado.requiere_owner();
begin
  update public.invitaciones
     set revocada = true
   where id = p_id and household_id = v_h and usada_at is null;

  if not found then
    raise exception 'Invitación no encontrada o ya usada' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- expulsar_miembro (owner)
-- Borra el usuario de auth: en cascada caen sus sesiones, refresh tokens y
-- su fila en members. Su access token (máx. 1 h) deja de servir al instante
-- porque mi_household() pasa a devolver null.
-- ---------------------------------------------------------------------
create or replace function public.expulsar_miembro(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h uuid := privado.requiere_owner();
begin
  if p_user_id = auth.uid() then
    raise exception 'No puedes expulsarte a ti mismo' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.members
     where user_id = p_user_id and household_id = v_h and rol = 'miembro'
  ) then
    raise exception 'Miembro no encontrado' using errcode = 'P0002';
  end if;

  delete from auth.sessions where user_id = p_user_id;
  delete from auth.users where id = p_user_id;
end;
$$;

-- ---------------------------------------------------------------------
-- reordenar_categorias (owner). Recibe TODAS las categorías en el orden nuevo.
-- ---------------------------------------------------------------------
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
     or cardinality(p_ids) <> (select count(*) from public.categories where household_id = v_h)
     or cardinality(p_ids) <> (select count(distinct x) from unnest(p_ids) x)
     or exists (
       select 1 from unnest(p_ids) x
        where not exists (select 1 from public.categories c where c.id = x and c.household_id = v_h)
     ) then
    raise exception 'Lista de categorías no válida' using errcode = '22023';
  end if;

  update public.categories c
     set orden = x.ord
    from unnest(p_ids) with ordinality as x(id, ord)
   where c.id = x.id and c.household_id = v_h;
end;
$$;

-- ---------------------------------------------------------------------
-- alta_miembro: SOLO service_role (la llama la Edge Function).
-- Asigna el siguiente color libre bloqueando el hogar para evitar carreras.
-- ---------------------------------------------------------------------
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
    from (values (1, 'rosa'), (2, 'menta'), (3, 'lavanda'), (4, 'amarillo'), (5, 'celeste')) as c(orden, nombre)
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

-- =====================================================================
-- Permisos de ejecución
-- Supabase concede EXECUTE a anon/authenticated por defecto: lo quitamos
-- todo y damos solo lo necesario.
-- =====================================================================
revoke execute on all functions in schema public  from public, anon, authenticated;
revoke execute on all functions in schema privado from public, anon, authenticated;
alter default privileges for role postgres in schema public  revoke execute on functions from public, anon, authenticated;
alter default privileges for role postgres in schema privado revoke execute on functions from public, anon, authenticated;

grant execute on function public.ping() to anon, authenticated;

-- usados por las políticas RLS y por las columnas generadas
grant execute on function public.mi_household()  to authenticated;
grant execute on function public.es_owner()      to authenticated;
grant execute on function public.normalizar(text) to authenticated;

grant execute on function public.agregar_item(uuid, numeric, text, boolean, uuid) to authenticated;
grant execute on function public.crear_producto_provisional(text, uuid, text, numeric, numeric, text, text, uuid, uuid) to authenticated;
grant execute on function public.marcar_cogido(uuid, boolean) to authenticated;
grant execute on function public.finalizar_compra() to authenticated;
grant execute on function public.aprobar_producto(uuid, jsonb) to authenticated;
grant execute on function public.descartar_provisional(uuid) to authenticated;
grant execute on function public.aprobar_sugerencia(uuid, text) to authenticated;
grant execute on function public.rechazar_sugerencia(uuid) to authenticated;
grant execute on function public.crear_invitacion() to authenticated;
grant execute on function public.revocar_invitacion(uuid) to authenticated;
grant execute on function public.expulsar_miembro(uuid) to authenticated;
grant execute on function public.reordenar_categorias(uuid[]) to authenticated;

-- solo la Edge Function
grant execute on function public.alta_miembro(uuid, uuid, text) to service_role;
