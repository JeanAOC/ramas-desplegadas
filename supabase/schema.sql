-- Registro de Ramas · esquema de Supabase
-- Ejecutar completo en: Supabase → SQL Editor → New query → Run

-- ───────────── Tipos ─────────────
create type rol_usuario as enum ('lector', 'editor', 'administrador');

create type estado_rama as enum (
  'creada',
  'en_qa1',
  'en_qa2',
  'lista_produccion',
  'en_produccion',
  'archivada'
);

create type ambiente as enum ('qa1', 'qa2', 'produccion');
create type estado_despliegue as enum ('planificado', 'realizado', 'cancelado');
create type origen_rama as enum ('excel', 'gitlab', 'manual');

-- ───────────── Perfiles (uno por usuario que inicia sesión) ─────────────
create table public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  nombre text not null,
  rol rol_usuario not null default 'lector',
  creado_en timestamptz not null default now()
);

-- Al registrarse alguien nuevo queda como LECTOR; un administrador lo sube de rol.
create function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, email, nombre)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1))
  );
  return new;
end $$;

create trigger al_crear_usuario
after insert on auth.users
for each row execute function public.crear_perfil();

-- Rol del usuario actual (security definer evita recursión en RLS)
create function public.rol_actual() returns rol_usuario
language sql stable security definer set search_path = public as $$
  select rol from public.perfiles where id = auth.uid()
$$;

-- ───────────── Proyectos (repos de GitLab) ─────────────
create table public.proyectos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,           -- como se muestra: "Expedientes_Rama"
  gitlab_path text not null unique,      -- ruta en GitLab: "bridgetech-co/expedientes_rama"
  vigilado boolean not null default true -- si la sincronización lo consulta
);

-- ───────────── Ramas ─────────────
create table public.ramas (
  id uuid primary key default gen_random_uuid(),
  proyecto_id uuid not null references proyectos(id) on delete restrict,
  nombre text not null,
  motivo text,                           -- el "porqué" se creó (lo que GitLab no sabe)
  solicitante text,                      -- texto, para conservar lo del Excel
  solicitante_id uuid references perfiles(id),
  fecha_creacion date,
  url text,
  estado estado_rama not null default 'creada',
  origen origen_rama not null default 'manual',
  -- lo que dice GitLab en la última sincronización
  existe_en_gitlab boolean,
  mergeada_a_produccion boolean,
  ultima_sincronizacion timestamptz,
  creado_por uuid references perfiles(id),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (proyecto_id, nombre)           -- identidad = proyecto + nombre
);
create index on ramas (estado);
create index on ramas (proyecto_id);

create table public.ramas_encargados (
  rama_id uuid not null references ramas(id) on delete cascade,
  perfil_id uuid references perfiles(id),
  nombre text not null,                  -- nombre normalizado (sirve aunque no tenga cuenta)
  primary key (rama_id, nombre)
);

create table public.historial_estados (
  id bigint generated always as identity primary key,
  rama_id uuid not null references ramas(id) on delete cascade,
  estado_anterior estado_rama,
  estado_nuevo estado_rama not null,
  por uuid references perfiles(id),
  nota text,
  fecha timestamptz not null default now()
);

-- ───────────── Despliegues planificados ─────────────
create table public.despliegues (
  id uuid primary key default gen_random_uuid(),
  ambiente ambiente not null,
  fecha date not null,
  estado estado_despliegue not null default 'planificado',
  notas text,
  creado_por uuid references perfiles(id),
  creado_en timestamptz not null default now()
);

create table public.despliegue_ramas (
  despliegue_id uuid not null references despliegues(id) on delete cascade,
  rama_id uuid not null references ramas(id) on delete cascade,
  primary key (despliegue_id, rama_id)
);

-- Mantener actualizado_en
create function public.tocar_actualizado() returns trigger
language plpgsql as $$ begin new.actualizado_en = now(); return new; end $$;
create trigger ramas_actualizado before update on public.ramas
for each row execute function public.tocar_actualizado();

-- ───────────── Seguridad por fila (RLS) ─────────────
alter table perfiles enable row level security;
alter table proyectos enable row level security;
alter table ramas enable row level security;
alter table ramas_encargados enable row level security;
alter table historial_estados enable row level security;
alter table despliegues enable row level security;
alter table despliegue_ramas enable row level security;

-- Cualquier usuario con sesión puede LEER todo
create policy leer_perfiles on perfiles for select to authenticated using (true);
create policy leer_proyectos on proyectos for select to authenticated using (true);
create policy leer_ramas on ramas for select to authenticated using (true);
create policy leer_encargados on ramas_encargados for select to authenticated using (true);
create policy leer_historial on historial_estados for select to authenticated using (true);
create policy leer_despliegues on despliegues for select to authenticated using (true);
create policy leer_despliegue_ramas on despliegue_ramas for select to authenticated using (true);

-- Perfiles: solo el administrador cambia roles
create policy admin_perfiles on perfiles for update to authenticated
  using (rol_actual() = 'administrador') with check (rol_actual() = 'administrador');

-- Proyectos: solo administrador
create policy admin_proyectos on proyectos for all to authenticated
  using (rol_actual() = 'administrador') with check (rol_actual() = 'administrador');

-- Ramas: editor registra; edita las suyas (creadas por él o donde es encargado); admin edita todas
create policy editor_inserta_ramas on ramas for insert to authenticated
  with check (rol_actual() in ('editor', 'administrador'));

create policy editor_edita_sus_ramas on ramas for update to authenticated
  using (
    rol_actual() = 'administrador'
    or (rol_actual() = 'editor' and (
      creado_por = auth.uid()
      or exists (select 1 from ramas_encargados e where e.rama_id = ramas.id and e.perfil_id = auth.uid())
    ))
  );

create policy admin_borra_ramas on ramas for delete to authenticated
  using (rol_actual() = 'administrador');

-- Encargados e historial: sigue a quien puede tocar la rama
create policy editor_encargados on ramas_encargados for all to authenticated
  using (rol_actual() in ('editor', 'administrador'))
  with check (rol_actual() in ('editor', 'administrador'));

create policy editor_historial on historial_estados for insert to authenticated
  with check (rol_actual() in ('editor', 'administrador'));

-- Despliegues: solo administrador planifica
create policy admin_despliegues on despliegues for all to authenticated
  using (rol_actual() = 'administrador') with check (rol_actual() = 'administrador');
create policy admin_despliegue_ramas on despliegue_ramas for all to authenticated
  using (rol_actual() = 'administrador') with check (rol_actual() = 'administrador');

-- ───────────── Proyectos iniciales (los del Excel) ─────────────
insert into proyectos (nombre, gitlab_path) values
  ('Expedientes_Rama',   'bridgetech-co/expedientes_rama'),
  ('servicios_backend',  'bridgetech-co/servicios_backend'),
  ('sgde_admin_backend', 'bridgetech-co/sgde_admin_backend'),
  ('admin_module_sgde',  'bridgetech-co/admin_module_sgde'),
  ('consultas-externas', 'bridgetech-co/consultas-externas'),
  ('servicios_cron',     'bridgetech-co/servicios_cron');

-- ───────────── Permisos base ─────────────
-- Los proyectos nuevos de Supabase ya no dan acceso automático a las tablas nuevas.
-- RLS sigue decidiendo qué filas puede ver o tocar cada rol; esto solo abre la puerta.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.rol_actual() to authenticated;

-- El importador del Excel y otros scripts de servidor usan la clave secreta (rol service_role).
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ───────────── Mi perfil: cada persona edita solo su propio nombre ─────────────
-- Cualquiera puede actualizar SU fila de perfiles...
create policy editar_mi_perfil on perfiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ...pero este disparador impide que quien no es administrador cambie su rol, su correo o su id:
-- solo puede cambiar el nombre. (El correo viene de Microsoft y el rol lo da un administrador.)
-- No actúa cuando no hay sesión (SQL Editor o scripts con la clave secreta), para no estorbar
-- los cambios hechos a mano.
create function public.proteger_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and public.rol_actual() is distinct from 'administrador' then
    new.id := old.id;
    new.email := old.email;
    new.rol := old.rol;
    new.creado_en := old.creado_en;
  end if;
  return new;
end $$;

create trigger perfiles_proteger before update on public.perfiles
for each row execute function public.proteger_perfil();

-- ───────────── Casos (tickets) y planes de trabajo ─────────────
-- Cada rama puede ligarse al número de caso del ticket que la originó (p. ej. de JudIT)
-- y marcar si ya tiene un plan de trabajo elaborado. Es seguro volver a ejecutarlo.
alter table public.ramas add column if not exists numero_caso text;
alter table public.ramas add column if not exists tiene_plan boolean not null default false;
create index if not exists ramas_numero_caso_idx on public.ramas (numero_caso);

-- ───────────── Último commit de cada rama ─────────────
-- La lista de Ramas se ordena por la fecha y hora del último commit. La sincronización con GitLab la
-- mantiene al día; mientras tanto se usa la fecha que ya tenía la rama. Es seguro volver a ejecutarlo.
alter table public.ramas add column if not exists ultimo_commit timestamptz;
update public.ramas set ultimo_commit = fecha_creacion::timestamptz
  where ultimo_commit is null and fecha_creacion is not null;
create index if not exists ramas_ultimo_commit_idx on public.ramas (ultimo_commit desc nulls last);

-- Una rama nueva (registrada desde la app) arranca con su fecha de creación, para que no se vaya al final.
create or replace function public.rama_ultimo_commit_inicial() returns trigger
language plpgsql as $$
begin
  if new.ultimo_commit is null then
    new.ultimo_commit := coalesce(new.fecha_creacion::timestamptz, now());
  end if;
  return new;
end $$;
drop trigger if exists ramas_ultimo_commit on public.ramas;
create trigger ramas_ultimo_commit before insert on public.ramas
  for each row execute function public.rama_ultimo_commit_inicial();

-- ───────────── Documentos de despliegue (Word) ─────────────
-- Cada proyecto pertenece a un documento ("SGDE" o "SGDE ADMIN") y es FrontEnd o BackEnd.
-- Es seguro volver a ejecutar todo este bloque.
alter table public.proyectos add column if not exists documento text;
alter table public.proyectos add column if not exists tipo_repo text;

update public.proyectos set documento = 'SGDE',       tipo_repo = 'FrontEnd' where nombre = 'Expedientes_Rama';
update public.proyectos set documento = 'SGDE',       tipo_repo = 'BackEnd'  where nombre = 'servicios_backend';
update public.proyectos set documento = 'SGDE ADMIN', tipo_repo = 'FrontEnd' where nombre = 'admin_module_sgde';
update public.proyectos set documento = 'SGDE ADMIN', tipo_repo = 'BackEnd'  where nombre = 'sgde_admin_backend';

-- Textos fijos de cada documento (responsable, líder, forma de instalación…). Se llenan desde la
-- pantalla «Configurar documentos»: aquí no se escribe ningún nombre ni correo.
create table if not exists public.documento_config (
  documento text primary key,
  responsable text not null default '',
  correo text not null default '',
  lider text not null default '',
  responsable_carga text not null default '',
  instalacion_frontend text not null default '',
  instalacion_backend text not null default '',
  requisitos text not null default 'No aplica',
  observaciones text not null default 'No aplica',
  actualizado_en timestamptz not null default now()
);
insert into public.documento_config (documento) values ('SGDE'), ('SGDE ADMIN') on conflict do nothing;

-- Imágenes fijas (logo, banner del pie y firmas). Se suben desde la app y NO pasan por GitHub.
create table if not exists public.documento_imagenes (
  clave text primary key,   -- logo | banner | firma_responsable_carga | firma_lider
  tipo text not null,       -- image/png o image/jpeg
  base64 text not null,
  actualizado_en timestamptz not null default now()
);

alter table public.documento_config enable row level security;
alter table public.documento_imagenes enable row level security;

drop policy if exists admin_documento_config on public.documento_config;
create policy admin_documento_config on public.documento_config for all to authenticated
  using (rol_actual() = 'administrador') with check (rol_actual() = 'administrador');

drop policy if exists admin_documento_imagenes on public.documento_imagenes;
create policy admin_documento_imagenes on public.documento_imagenes for all to authenticated
  using (rol_actual() = 'administrador') with check (rol_actual() = 'administrador');

grant select, insert, update, delete on public.documento_config, public.documento_imagenes to authenticated;
grant all on public.documento_config, public.documento_imagenes to service_role;

-- ───────────── Capturas de los documentos de despliegue ─────────────
-- Las capturas que se suben al generar un documento se guardan por fecha, para no tener que subirlas
-- otra vez cuando el despliegue se marca como realizado y se agrega el artefacto. Al terminar, la app
-- pregunta si se borran, para que la base no se llene. Se reducen a ~1600 px antes de subirse.
create table if not exists public.despliegue_capturas (
  id bigint generated always as identity primary key,
  fecha date not null,
  documento text not null,                                          -- SGDE o SGDE ADMIN
  proyecto_id uuid references public.proyectos(id) on delete cascade, -- vacío = variables de entorno del documento
  clave text not null,                                              -- aprobados | a_desplegar | desplegado | artefacto | variables
  tipo text not null,                                               -- image/png o image/jpeg
  base64 text not null,
  creado_en timestamptz not null default now()
);
create index if not exists despliegue_capturas_idx on public.despliegue_capturas (fecha, documento);

alter table public.despliegue_capturas enable row level security;
drop policy if exists admin_despliegue_capturas on public.despliegue_capturas;
create policy admin_despliegue_capturas on public.despliegue_capturas for all to authenticated
  using (rol_actual() = 'administrador') with check (rol_actual() = 'administrador');

grant select, insert, update, delete on public.despliegue_capturas to authenticated;
grant all on public.despliegue_capturas to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
