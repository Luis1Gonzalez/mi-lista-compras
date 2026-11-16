-- =====================================================================
-- 14 · Listas de comprobación: solo el owner de la casa quita elementos
-- =====================================================================
-- Los miembros siguen pudiendo añadir y marcar; quitar es solo del owner.

begin;

drop policy if exists checklist_items_delete on public.checklist_items;

create policy checklist_items_delete on public.checklist_items
  for delete to authenticated
  using (household_id = (select public.mi_household()) and (select public.es_owner()));

commit;
