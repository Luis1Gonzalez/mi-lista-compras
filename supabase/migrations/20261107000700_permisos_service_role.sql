-- =====================================================================
-- 07 · Permisos de service_role para la Edge Function aceptar-invitacion
-- =====================================================================
-- Los proyectos nuevos de Supabase ya no conceden permisos automáticos a
-- service_role sobre las tablas de public. Damos solo lo que usa la función:
--   · leer la invitación al reclamarla (filtros + returning id, household_id)
--   · marcar usada_at / usada_por y liberarla si el alta falla
-- (alta_miembro ya tiene su grant de execute en la migración 04).

grant select (id, household_id, token_hash, usada_at, usada_por, revocada, expira_at)
   on public.invitaciones to service_role;

grant update (usada_at, usada_por)
   on public.invitaciones to service_role;
