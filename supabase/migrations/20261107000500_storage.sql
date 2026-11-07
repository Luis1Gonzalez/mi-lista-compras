-- =====================================================================
-- 05 · Storage: bucket privado "productos" y políticas por hogar
-- =====================================================================
-- Rutas:
--   {household_id}/catalogo/{product_id}/{uuid}.webp   → solo owner escribe
--   {household_id}/provisional/{uuid}.webp             → cualquier miembro
--   {household_id}/sugerencias/{uuid}.webp             → cualquier miembro

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('productos', 'productos', false, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Leer: cualquier miembro, solo su hogar (las URLs firmadas también pasan por aquí)
create policy productos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'productos'
    and (storage.foldername(name))[1] = (select public.mi_household()::text)
  );

-- Subir: catalogo/ solo owner; provisional/ y sugerencias/ cualquier miembro
create policy productos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'productos'
    and (storage.foldername(name))[1] = (select public.mi_household()::text)
    and (
      ((storage.foldername(name))[2] = 'catalogo' and (select public.es_owner()))
      or (storage.foldername(name))[2] in ('provisional', 'sugerencias')
    )
  );

-- Modificar/mover: solo owner
create policy productos_update_owner on storage.objects
  for update to authenticated
  using (
    bucket_id = 'productos'
    and (storage.foldername(name))[1] = (select public.mi_household()::text)
    and (select public.es_owner())
  )
  with check (
    bucket_id = 'productos'
    and (storage.foldername(name))[1] = (select public.mi_household()::text)
    and (select public.es_owner())
  );

-- Borrar: owner cualquier cosa del hogar; un miembro solo lo que subió él
-- en provisional/ o sugerencias/ (p. ej. si falla el alta tras subir la foto)
create policy productos_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'productos'
    and (storage.foldername(name))[1] = (select public.mi_household()::text)
    and (
      (select public.es_owner())
      or (
        owner_id = (select auth.uid()::text)
        and (storage.foldername(name))[2] in ('provisional', 'sugerencias')
      )
    )
  );
