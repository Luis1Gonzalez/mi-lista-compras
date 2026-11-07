-- =====================================================================
-- 01 · Extensiones, esquema privado y tablas
-- =====================================================================

create extension if not exists unaccent with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- Esquema NO expuesto por la API: funciones internas y de triggers.
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

-- unaccent() no es IMMUTABLE y Postgres no la deja usar en columnas generadas.
-- Este envoltorio fija el diccionario y sí puede declararse IMMUTABLE.
create or replace function public.normalizar(texto text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, texto))
$$;

-- ---------------------------------------------------------------------
-- households
-- ---------------------------------------------------------------------
create table public.households (
  id                   uuid primary key default gen_random_uuid(),
  nombre               text not null check (char_length(btrim(nombre)) between 1 and 60),
  compra_iniciada_at   timestamptz,
  compra_iniciada_por  uuid,
  created_at           timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- members
-- ---------------------------------------------------------------------
create table public.members (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  household_id  uuid not null references public.households (id) on delete cascade,
  nombre        text not null check (char_length(btrim(nombre)) between 1 and 40),
  color         text not null check (color in ('rosa', 'menta', 'lavanda', 'amarillo', 'celeste')),
  rol           text not null check (rol in ('owner', 'miembro')),
  created_at    timestamptz not null default now(),
  unique (household_id, color)
);

-- ---------------------------------------------------------------------
-- categories
-- ---------------------------------------------------------------------
create table public.categories (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households (id) on delete cascade,
  nombre        text not null check (char_length(btrim(nombre)) between 1 and 30),
  orden         int  not null default 0,
  unique (household_id, nombre),
  unique (household_id, id)          -- destino de FKs compuestas (evita mezclar hogares)
);

-- ---------------------------------------------------------------------
-- products
-- ---------------------------------------------------------------------
create table public.products (
  id                  uuid primary key default gen_random_uuid(),
  household_id        uuid not null references public.households (id) on delete cascade,
  nombre              text not null check (char_length(btrim(nombre)) between 1 and 60),
  nombre_normalizado  text generated always as (public.normalizar(btrim(nombre))) stored,
  category_id         uuid not null,
  unidad              text not null check (unidad in ('ud', 'kg', 'g', 'l', 'ml', 'caja', 'paquete', 'docena')),
  precio              numeric(10, 2) check (precio >= 0),
  foto_path           text check (
                        foto_path is null
                        or (char_length(foto_path) <= 300 and split_part(foto_path, '/', 1) = household_id::text)
                      ),
  estado              text not null default 'provisional' check (estado in ('aprobado', 'provisional')),
  creado_por          uuid,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (household_id, nombre_normalizado),
  unique (household_id, id),
  foreign key (household_id, category_id) references public.categories (household_id, id)
);

create index products_category_idx on public.products (household_id, category_id);

-- ---------------------------------------------------------------------
-- list_items
-- ---------------------------------------------------------------------
create table public.list_items (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households (id) on delete cascade,
  product_id    uuid not null,
  cantidad      numeric(10, 3) not null check (cantidad > 0),
  nota          text check (nota is null or char_length(nota) <= 100),
  anadido_por   uuid,
  cogido        boolean not null default false,
  cogido_por    uuid,
  cogido_at     timestamptz,
  created_at    timestamptz not null default now(),
  foreign key (household_id, product_id) references public.products (household_id, id) on delete cascade
);

-- Solo un pendiente por producto (los cogidos no cuentan).
create unique index list_items_un_pendiente_por_producto
  on public.list_items (product_id) where cogido = false;

create index list_items_household_product_idx on public.list_items (household_id, product_id);

-- ---------------------------------------------------------------------
-- sugerencias
-- ---------------------------------------------------------------------
create table public.sugerencias (
  id               uuid primary key default gen_random_uuid(),
  household_id     uuid not null references public.households (id) on delete cascade,
  product_id       uuid not null,
  tipo             text not null check (tipo in ('foto', 'precio')),
  precio_sugerido  numeric(10, 2) check (precio_sugerido >= 0),
  foto_path        text check (
                     foto_path is null
                     or (
                       char_length(foto_path) <= 300
                       and split_part(foto_path, '/', 1) = household_id::text
                       and split_part(foto_path, '/', 2) = 'sugerencias'
                     )
                   ),
  sugerido_por     uuid,
  estado           text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  created_at       timestamptz not null default now(),
  check (
    (tipo = 'precio' and precio_sugerido is not null and foto_path is null)
    or (tipo = 'foto' and foto_path is not null and precio_sugerido is null)
  ),
  foreign key (household_id, product_id) references public.products (household_id, id) on delete cascade
);

create index sugerencias_household_product_idx on public.sugerencias (household_id, product_id);

-- ---------------------------------------------------------------------
-- invitaciones
-- ---------------------------------------------------------------------
create table public.invitaciones (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households (id) on delete cascade,
  token_hash    text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  creada_por    uuid,
  created_at    timestamptz not null default now(),
  expira_at     timestamptz not null,
  usada_at      timestamptz,
  usada_por     uuid,
  revocada      boolean not null default false
);

create index invitaciones_household_idx on public.invitaciones (household_id);

-- ---------------------------------------------------------------------
-- RLS activado y cerrado por defecto en todas las tablas
-- (sin políticas = nadie salvo service_role/postgres puede tocar nada).
-- ---------------------------------------------------------------------
alter table public.households   enable row level security;
alter table public.members      enable row level security;
alter table public.categories   enable row level security;
alter table public.products     enable row level security;
alter table public.list_items   enable row level security;
alter table public.sugerencias  enable row level security;
alter table public.invitaciones enable row level security;
