-- =====================================================================
-- 06 · Realtime y pg_cron
-- =====================================================================

-- Realtime: los eventos respetan RLS (cada uno solo recibe los de su hogar).
-- En los DELETE solo llega la clave primaria, que es justo lo que necesita
-- el cliente para quitar el elemento de la caché.
alter publication supabase_realtime add table
  public.list_items,
  public.products,
  public.sugerencias,
  public.households;

-- pg_cron: cada 15 min cierra las compras con más de 12 h.
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'finalizar-compras-caducadas',
  '*/15 * * * *',
  $$ select privado.finalizar_compras_caducadas(); $$
);
