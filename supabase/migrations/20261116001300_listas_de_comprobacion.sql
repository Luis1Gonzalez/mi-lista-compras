-- =====================================================================
-- 13 · Listas de comprobación de una casa (p. ej. "Parrilla")
-- =====================================================================
-- Listas reutilizables de cosas que llevar: los elementos se quedan, se
-- marcan al prepararlo todo y se desmarcan para la próxima vez.
-- Son de UNA casa (RLS por hogar). Las listas en sí solo se crean aquí, en
-- SQL: hoy solo la casa del admin de plataforma tiene la suya ("Parrilla").
-- Los elementos los gestiona cualquier miembro de esa casa.

begin;

create table public.checklists (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  nombre       text not null check (char_length(btrim(nombre)) between 1 and 30),
  created_at   timestamptz not null default now(),
  unique (household_id, nombre)
);

create table public.checklist_items (
  id           uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.checklists (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  texto        text not null check (char_length(btrim(texto)) between 1 and 60),
  marcado      boolean not null default false,
  created_at   timestamptz not null default now()
);

create index checklist_items_checklist_idx on public.checklist_items (checklist_id);
create index checklist_items_household_idx on public.checklist_items (household_id);
-- Sin repetidos en la misma lista (sin distinguir mayúsculas ni tildes)
create unique index checklist_items_texto_uq
  on public.checklist_items (checklist_id, public.normalizar(btrim(texto)));

-- Casa y fecha nunca vienen del cliente; la lista tiene que ser de su casa
create or replace function privado.tg_checklist_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    if auth.uid() is not null then
      new.household_id := public.mi_household();
    end if;
    if not exists (
      select 1 from public.checklists c where c.id = new.checklist_id and c.household_id = new.household_id
    ) then
      raise exception 'Lista no encontrada' using errcode = 'P0002';
    end if;
  else
    new.household_id := old.household_id;
    new.checklist_id := old.checklist_id;
    new.created_at   := old.created_at;
  end if;
  return new;
end;
$$;

create trigger checklist_items_autoria
  before insert or update on public.checklist_items
  for each row execute function privado.tg_checklist_items();

alter table public.checklists enable row level security;
alter table public.checklist_items enable row level security;

revoke all on public.checklists from anon, authenticated;
revoke all on public.checklist_items from anon, authenticated;
grant select on public.checklists to authenticated;
grant select, delete on public.checklist_items to authenticated;
grant insert (id, checklist_id, texto, marcado), update (texto, marcado) on public.checklist_items to authenticated;

create policy checklists_select on public.checklists
  for select to authenticated
  using (household_id = (select public.mi_household()));

create policy checklist_items_select on public.checklist_items
  for select to authenticated
  using (household_id = (select public.mi_household()));
create policy checklist_items_insert on public.checklist_items
  for insert to authenticated
  with check (household_id = (select public.mi_household()));
create policy checklist_items_update on public.checklist_items
  for update to authenticated
  using (household_id = (select public.mi_household()))
  with check (household_id = (select public.mi_household()));
create policy checklist_items_delete on public.checklist_items
  for delete to authenticated
  using (household_id = (select public.mi_household()));

revoke execute on all functions in schema privado from public, anon, authenticated;

alter publication supabase_realtime add table public.checklists, public.checklist_items;

-- "Parrilla" para la casa del admin de plataforma, con lo típico para empezar
do $$
declare
  v_h  uuid;
  v_id uuid;
begin
  select m.household_id into v_h
    from public.plataforma_admins a
    join public.members m on m.user_id = a.user_id
   order by a.created_at
   limit 1;

  if v_h is null then
    raise notice 'No hay admin de plataforma con casa: no se crea la lista Parrilla';
    return;
  end if;

  insert into public.checklists (household_id, nombre) values (v_h, 'Parrilla')
  on conflict (household_id, nombre) do nothing
  returning id into v_id;

  if v_id is not null then
    insert into public.checklist_items (checklist_id, household_id, texto)
    select v_id, v_h, t
      from unnest(array[
        'Parrillera', 'Carbón', 'Fósforos o mechero', 'Pastillas de encendido', 'Pinzas',
        'Cuchillo y tabla', 'Sal gruesa', 'Papel de cocina', 'Bolsas de basura'
      ]) as t;
  end if;
end;
$$;

commit;
