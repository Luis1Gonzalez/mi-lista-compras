-- =====================================================================
-- 03 · Permisos de tabla/columna y políticas RLS
-- =====================================================================
-- Supabase concede por defecto ALL sobre las tablas a anon y authenticated.
-- Lo quitamos todo y damos solo lo necesario, columna a columna.
-- Ojo en el cliente: con permisos por columna, en invitaciones no vale
-- select('*'); hay que listar las columnas.

revoke all on all tables in schema public from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;

-- households: solo lectura de su hogar (las escrituras van por RPC/trigger)
grant select on public.households to authenticated;

-- members: lectura del hogar; cada uno puede cambiar su propio nombre
grant select on public.members to authenticated;
grant update (nombre) on public.members to authenticated;

-- categories: lectura para todos; escritura del owner (lo filtra RLS)
grant select on public.categories to authenticated;
grant insert (nombre, orden), update (nombre, orden), delete on public.categories to authenticated;

-- products
grant select on public.products to authenticated;
grant insert (id, nombre, category_id, unidad, precio, foto_path, estado),
      update (nombre, category_id, unidad, precio, foto_path, estado),
      delete
   on public.products to authenticated;

-- list_items: el alta va por RPC (agregar_item / crear_producto_provisional)
grant select on public.list_items to authenticated;
grant update (cantidad, nota, cogido), delete on public.list_items to authenticated;

-- sugerencias
grant select on public.sugerencias to authenticated;
grant insert (id, product_id, tipo, precio_sugerido, foto_path), delete on public.sugerencias to authenticated;

-- invitaciones: el owner las ve, pero nunca el hash
grant select (id, household_id, creada_por, created_at, expira_at, usada_at, usada_por, revocada)
   on public.invitaciones to authenticated;

-- ---------------------------------------------------------------------
-- Políticas. Las llamadas van envueltas en (select ...) para que Postgres
-- las evalúe una vez por consulta y no por fila (Performance Advisor).
-- ---------------------------------------------------------------------

-- households
create policy households_select on public.households
  for select to authenticated
  using (id = (select public.mi_household()));

-- members
create policy members_select on public.members
  for select to authenticated
  using (household_id = (select public.mi_household()));

create policy members_update_propio on public.members
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- categories
create policy categories_select on public.categories
  for select to authenticated
  using (household_id = (select public.mi_household()));

create policy categories_insert_owner on public.categories
  for insert to authenticated
  with check (household_id = (select public.mi_household()) and (select public.es_owner()));

create policy categories_update_owner on public.categories
  for update to authenticated
  using (household_id = (select public.mi_household()) and (select public.es_owner()))
  with check (household_id = (select public.mi_household()) and (select public.es_owner()));

create policy categories_delete_owner on public.categories
  for delete to authenticated
  using (household_id = (select public.mi_household()) and (select public.es_owner()));

-- products (los miembros crean provisionales solo vía RPC)
create policy products_select on public.products
  for select to authenticated
  using (household_id = (select public.mi_household()));

create policy products_insert_owner on public.products
  for insert to authenticated
  with check (household_id = (select public.mi_household()) and (select public.es_owner()));

create policy products_update_owner on public.products
  for update to authenticated
  using (household_id = (select public.mi_household()) and (select public.es_owner()))
  with check (household_id = (select public.mi_household()) and (select public.es_owner()));

create policy products_delete_owner on public.products
  for delete to authenticated
  using (household_id = (select public.mi_household()) and (select public.es_owner()));

-- list_items
create policy list_items_select on public.list_items
  for select to authenticated
  using (household_id = (select public.mi_household()));

create policy list_items_update on public.list_items
  for update to authenticated
  using (household_id = (select public.mi_household()))
  with check (household_id = (select public.mi_household()));

create policy list_items_delete on public.list_items
  for delete to authenticated
  using (household_id = (select public.mi_household()));

-- sugerencias
create policy sugerencias_select on public.sugerencias
  for select to authenticated
  using (
    household_id = (select public.mi_household())
    and ((select public.es_owner()) or sugerido_por = (select auth.uid()))
  );

create policy sugerencias_insert on public.sugerencias
  for insert to authenticated
  with check (
    household_id = (select public.mi_household())
    and sugerido_por = (select auth.uid())
  );

create policy sugerencias_delete_owner on public.sugerencias
  for delete to authenticated
  using (household_id = (select public.mi_household()) and (select public.es_owner()));

-- invitaciones
create policy invitaciones_select_owner on public.invitaciones
  for select to authenticated
  using (household_id = (select public.mi_household()) and (select public.es_owner()));
