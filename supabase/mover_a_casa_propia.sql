-- =====================================================================
-- Mover a un MIEMBRO de una casa a SU PROPIA CASA (como owner)
-- =====================================================================
-- Para cuando alguien entró con una invitación normal ("Invitar") en vez de
-- "Invitar a crear su propia casa". Se ejecuta a mano en el SQL Editor.
--
-- Qué hace (todo o nada):
--   1. Lo saca de la casa actual y le crea una casa propia (alta_hogar).
--   2. Se lleva a su lista lo que él añadió (pendientes y cogidos).
--   3. Se lleva los productos provisionales que creó él (si ninguno de la
--      casa anterior los tiene en la lista).
--   4. Borra sus sugerencias pendientes en la casa anterior.
--
-- USO: cambia el email de la línea marcada con  <<<  y ejecuta todo.

begin;

do $$
declare
  v_email      text := 'EMAIL_DEL_MIEMBRO@ejemplo.com'; -- <<< pon aquí su email
  v_nombre_casa text := null;                          -- opcional: 'Casa de los ...'
  v_uid        uuid;
  v_nombre     text;
  v_rol        text;
  v_antigua    uuid;
  v_nueva      uuid;
  v_items      int;
  v_prov       int;
begin
  select u.id, m.nombre, m.rol, m.household_id
    into v_uid, v_nombre, v_rol, v_antigua
    from auth.users u
    join public.members m on m.user_id = u.id
   where lower(u.email) = lower(btrim(v_email));

  if v_uid is null then
    raise exception 'No hay ningún miembro con el email %', v_email;
  end if;
  if v_rol <> 'miembro' then
    raise exception '% es owner de su casa: no hace falta moverlo', v_nombre;
  end if;

  -- Los triggers de autoría impiden cambiar la casa de una fila (bien hecho
  -- para la app); aquí, como administrador, se desactivan solo durante el cambio
  alter table public.list_items  disable trigger list_items_autoria;
  alter table public.products    disable trigger products_autoria;

  delete from public.members where user_id = v_uid;
  v_nueva := public.alta_hogar(v_uid, v_nombre, coalesce(v_nombre_casa, ''));

  -- Productos provisionales que creó él y que nadie más de la casa anterior usa
  update public.products p
     set household_id = v_nueva
   where p.estado = 'provisional'
     and p.household_id = v_antigua
     and p.creado_por = v_uid
     and not exists (
       select 1 from public.list_items i
        where i.product_id = p.id and i.household_id = v_antigua and i.anadido_por is distinct from v_uid
     );
  get diagnostics v_prov = row_count;

  -- Lo que añadió él pasa a su lista. Si un producto provisional se queda en
  -- la casa anterior (lo usa alguien de allí), su ítem no se puede llevar.
  update public.list_items i
     set household_id = v_nueva
   where i.household_id = v_antigua
     and i.anadido_por = v_uid
     and exists (
       select 1 from public.products p
        where p.id = i.product_id and (p.estado = 'aprobado' or p.household_id = v_nueva)
     );
  get diagnostics v_items = row_count;

  delete from public.sugerencias where sugerido_por = v_uid and household_id = v_antigua and estado = 'pendiente';

  alter table public.list_items  enable trigger list_items_autoria;
  alter table public.products    enable trigger products_autoria;

  raise notice 'Hecho: % tiene ahora su propia casa. Se ha llevado % producto(s) de la lista y % producto(s) nuevos.',
    v_nombre, v_items, v_prov;
end;
$$;

commit;
